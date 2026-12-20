use actix_web::{web, HttpResponse};
use serde_json::json;
use sqlx::Row;

use crate::auth::{is_super_admin, AuthUser};
use crate::models::{
    GlobalSettingsInput, ProgressStepInput, QuizSubmitInput, RoleUpdateInput, StudentProgressRow,
    TextbookChapter, TutorChatInput,
};
use crate::AppState;

pub async fn list_chapters(state: web::Data<AppState>) -> HttpResponse {
    match sqlx::query_as::<_, TextbookChapter>(
        "SELECT id, chapter_number, title, start_page, end_page, summary, visual_mode, \
         malayalam_summary, learning_objectives, key_definitions, formulas, worked_examples \
         FROM textbook_chapters ORDER BY chapter_number ASC",
    )
    .fetch_all(&state.db)
    .await
    {
        Ok(chapters) => HttpResponse::Ok().json(json!({ "chapters": chapters })),
        Err(e) => {
            tracing::error!("DB error listing chapters: {e}");
            HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }))
        }
    }
}

pub async fn get_chapter(
    state: web::Data<AppState>,
    path: web::Path<i32>,
) -> HttpResponse {
    let chapter_id = path.into_inner();
    match sqlx::query_as::<_, TextbookChapter>(
        "SELECT id, chapter_number, title, start_page, end_page, summary, visual_mode, \
         malayalam_summary, learning_objectives, key_definitions, formulas, worked_examples \
         FROM textbook_chapters WHERE id = $1",
    )
    .bind(chapter_id)
    .fetch_optional(&state.db)
    .await
    {
        Ok(Some(ch)) => HttpResponse::Ok().json(json!({ "chapter": ch })),
        Ok(None) => HttpResponse::NotFound().json(json!({ "error": "Chapter not found" })),
        Err(e) => {
            tracing::error!("DB error fetching chapter: {e}");
            HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }))
        }
    }
}

pub async fn get_student_progress(
    state: web::Data<AppState>,
    auth: AuthUser,
) -> HttpResponse {
    let rows = sqlx::query_as::<_, StudentProgressRow>(
        "SELECT sp.id, sp.student_id, sp.chapter_id, sp.status, sp.current_step, \
         sp.completion_pct, sp.accuracy_pct, sp.correct_count, sp.incorrect_count, \
         sp.time_spent_minutes, sp.adaptive_level \
         FROM student_progress sp \
         INNER JOIN student_profiles p ON p.id = sp.student_id \
         WHERE p.user_id = $1",
    )
    .bind(auth.0.sub)
    .fetch_all(&state.db)
    .await;

    match rows {
        Ok(progress) => HttpResponse::Ok().json(json!({ "progress": progress })),
        Err(e) => {
            tracing::error!("DB error fetching progress: {e}");
            HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }))
        }
    }
}

pub async fn update_lesson_step(
    state: web::Data<AppState>,
    auth: AuthUser,
    body: web::Json<ProgressStepInput>,
) -> HttpResponse {
    let step = body.step_index.clamp(1, 10);
    let completion = (step * 10).min(100);
    let status = if completion >= 100 { "completed" } else { "in_progress" };
    let minutes = body.duration_minutes.clamp(0, 120);

    let student_row = sqlx::query("SELECT id FROM student_profiles WHERE user_id = $1 LIMIT 1")
        .bind(auth.0.sub)
        .fetch_optional(&state.db)
        .await;

    let student_id: i32 = match student_row {
        Ok(Some(r)) => r.get("id"),
        Ok(None) => return HttpResponse::NotFound().json(json!({ "error": "Student profile not found" })),
        Err(e) => {
            tracing::error!("DB error resolving student profile: {e}");
            return HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }));
        }
    };

    let result = sqlx::query_as::<_, StudentProgressRow>(
        "INSERT INTO student_progress (student_id, chapter_id, status, current_step, completion_pct, time_spent_minutes) \
         VALUES ($1, $2, $3, $4, $5, $6) \
         ON CONFLICT (student_id, chapter_id) DO UPDATE SET \
           current_step = GREATEST(student_progress.current_step, EXCLUDED.current_step), \
           completion_pct = GREATEST(student_progress.completion_pct, EXCLUDED.completion_pct), \
           status = CASE WHEN GREATEST(student_progress.completion_pct, EXCLUDED.completion_pct) >= 100 THEN 'completed' ELSE 'in_progress' END, \
           time_spent_minutes = student_progress.time_spent_minutes + EXCLUDED.time_spent_minutes, \
           last_accessed_at = NOW() \
         RETURNING id, student_id, chapter_id, status, current_step, completion_pct, accuracy_pct, correct_count, incorrect_count, time_spent_minutes, adaptive_level",
    )
    .bind(student_id)
    .bind(body.chapter_id)
    .bind(status)
    .bind(step)
    .bind(completion)
    .bind(minutes)
    .fetch_one(&state.db)
    .await;

    match result {
        Ok(progress) => HttpResponse::Ok().json(json!({ "progress": progress })),
        Err(e) => {
            tracing::error!("DB error saving progress: {e}");
            HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }))
        }
    }
}

pub async fn tutor_chat(
    state: web::Data<AppState>,
    _auth: AuthUser,
    body: web::Json<TutorChatInput>,
) -> HttpResponse {
    if state.gemini_api_key.is_empty() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({ "error": "GEMINI_API_KEY is not configured on the server." }));
    }

    let payload = json!({
        "model": "gemini-helium",
        "store": false,
        "system_instruction": "You are Meera Teacher, a patient Grade 5 math teacher for Aaliya (The Oxford School, Trivandrum). English-first (92%), brief Malayalam only when requested. Teach step by step.",
        "input": format!("Chapter ID: {} | Step: {}/10 | Malayalam requested: {} | Student: {}",
            body.chapter_id, body.lesson_step, body.request_malayalam, body.message)
    });

    match state
        .http
        .post("https://generativelanguage.googleapis.com/v1beta/interactions")
        .header("x-goog-api-key", &state.gemini_api_key)
        .json(&payload)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => {
            let data: serde_json::Value = resp.json().await.unwrap_or_else(|_| json!({}));
            HttpResponse::Ok().json(data)
        }
        Ok(resp) => HttpResponse::BadGateway().json(json!({
            "error": format!("Upstream AI service returned status {}", resp.status())
        })),
        Err(e) => {
            tracing::error!("Gemini request error: {e}");
            HttpResponse::BadGateway().json(json!({ "error": "Unable to reach Gemini API" }))
        }
    }
}

pub async fn submit_quiz(
    state: web::Data<AppState>,
    auth: AuthUser,
    body: web::Json<QuizSubmitInput>,
) -> HttpResponse {
    if body.answers.is_empty() || body.answers.len() > 50 {
        return HttpResponse::BadRequest().json(json!({ "error": "Provide between 1 and 50 answers." }));
    }

    let ids: Vec<i32> = body.answers.iter().map(|a| a.question_id).collect();
    let db_rows = match sqlx::query("SELECT id, correct_answer FROM quiz_questions WHERE id = ANY($1)")
        .bind(&ids)
        .fetch_all(&state.db)
        .await
    {
        Ok(rows) => rows,
        Err(e) => {
            tracing::error!("DB error grading quiz: {e}");
            return HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }));
        }
    };

    let mut correct_map = std::collections::HashMap::new();
    for r in db_rows {
        let id: i32 = r.get("id");
        let ans: String = r.get("correct_answer");
        correct_map.insert(id, ans.trim().to_lowercase());
    }

    let mut correct = 0i32;
    let total = body.answers.len() as i32;
    for a in &body.answers {
        if let Some(expected) = correct_map.get(&a.question_id) {
            if a.selected_answer.trim().to_lowercase() == *expected {
                correct += 1;
            }
        }
    }
    let score_pct = ((correct as f64 / total as f64) * 100.0).round() as i32;

    let student_id: Option<i32> = sqlx::query_scalar("SELECT id FROM student_profiles WHERE user_id = $1 LIMIT 1")
        .bind(auth.0.sub)
        .fetch_optional(&state.db)
        .await
        .ok()
        .flatten();

    if let Some(sid) = student_id {
        let _ = sqlx::query(
            "INSERT INTO quiz_results (student_id, chapter_id, assessment_type, total_questions, correct_answers, score_pct, duration_seconds) \
             VALUES ($1, $2, $3, $4, $5, $6, $7)",
        )
        .bind(sid)
        .bind(body.chapter_id)
        .bind(&body.assessment_type)
        .bind(total)
        .bind(correct)
        .bind(score_pct)
        .bind(body.duration_seconds)
        .execute(&state.db)
        .await;
    }

    HttpResponse::Ok().json(json!({
        "totalQuestions": total,
        "correctAnswers": correct,
        "scorePct": score_pct
    }))
}

pub async fn update_user_role(
    state: web::Data<AppState>,
    auth: AuthUser,
    path: web::Path<i32>,
    body: web::Json<RoleUpdateInput>,
) -> HttpResponse {
    if !is_super_admin(&auth.0.role) {
        return HttpResponse::Forbidden().json(json!({ "error": "Super Admin role required." }));
    }
    let target_id = path.into_inner();
    let role = match body.role.as_deref() {
        Some("super_admin") | Some("admin") | Some("parent") | Some("user") => body.role.as_deref(),
        None => None,
        Some(_) => return HttpResponse::BadRequest().json(json!({ "error": "Invalid role value." })),
    };
    let status = match body.status.as_deref() {
        Some("active") | Some("suspended") => body.status.as_deref(),
        None => None,
        Some(_) => return HttpResponse::BadRequest().json(json!({ "error": "Invalid status value." })),
    };

    let res = sqlx::query(
        "UPDATE users SET role = COALESCE($1, role), status = COALESCE($2, status) WHERE id = $3",
    )
    .bind(role)
    .bind(status)
    .bind(target_id)
    .execute(&state.db)
    .await;

    match res {
        Ok(r) if r.rows_affected() > 0 => HttpResponse::Ok().json(json!({ "ok": true })),
        Ok(_) => HttpResponse::NotFound().json(json!({ "error": "User not found" })),
        Err(e) => {
            tracing::error!("DB error updating role: {e}");
            HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }))
        }
    }
}

pub async fn update_settings(
    state: web::Data<AppState>,
    auth: AuthUser,
    body: web::Json<GlobalSettingsInput>,
) -> HttpResponse {
    if !is_super_admin(&auth.0.role) {
        return HttpResponse::Forbidden().json(json!({ "error": "Super Admin role required." }));
    }
    match sqlx::query(
        "UPDATE application_settings SET app_name = $1, school_name = $2, default_language = $3, \
         monitoring_global_enabled = $4, notifications_enabled = $5, maintenance_mode = $6, \
         updated_at = NOW() WHERE setting_key = 'global'",
    )
    .bind(&body.app_name)
    .bind(&body.school_name)
    .bind(&body.default_language)
    .bind(body.monitoring_global_enabled)
    .bind(body.notifications_enabled)
    .bind(body.maintenance_mode)
    .execute(&state.db)
    .await
    {
        Ok(_) => HttpResponse::Ok().json(json!({ "ok": true })),
        Err(e) => {
            tracing::error!("DB error updating settings: {e}");
            HttpResponse::InternalServerError().json(json!({ "error": "Database query failed" }))
        }
    }
}
