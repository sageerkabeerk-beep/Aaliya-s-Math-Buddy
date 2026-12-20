use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Serialize, FromRow)]
pub struct TextbookChapter {
    pub id: i32,
    pub chapter_number: i32,
    pub title: String,
    pub start_page: i32,
    pub end_page: i32,
    pub summary: String,
    pub visual_mode: String,
    pub malayalam_summary: String,
    pub learning_objectives: serde_json::Value,
    pub key_definitions: serde_json::Value,
    pub formulas: serde_json::Value,
    pub worked_examples: serde_json::Value,
}

#[derive(Debug, Serialize, FromRow)]
pub struct StudentProgressRow {
    pub id: i32,
    pub student_id: i32,
    pub chapter_id: i32,
    pub status: String,
    pub current_step: i32,
    pub completion_pct: i32,
    pub accuracy_pct: i32,
    pub correct_count: i32,
    pub incorrect_count: i32,
    pub time_spent_minutes: i32,
    pub adaptive_level: i32,
}

#[derive(Debug, Deserialize)]
pub struct ProgressStepInput {
    pub chapter_id: i32,
    pub step_index: i32,
    #[serde(default)]
    pub duration_minutes: i32,
}

#[derive(Debug, Deserialize)]
pub struct TutorChatInput {
    pub chapter_id: i32,
    pub message: String,
    #[serde(default)]
    pub request_malayalam: bool,
    #[serde(default = "default_step")]
    pub lesson_step: i32,
}

fn default_step() -> i32 {
    1
}

#[derive(Debug, Deserialize)]
pub struct QuizAnswerItem {
    pub question_id: i32,
    pub selected_answer: String,
}

#[derive(Debug, Deserialize)]
pub struct QuizSubmitInput {
    pub chapter_id: Option<i32>,
    pub assessment_type: String,
    #[serde(default)]
    pub duration_seconds: i32,
    pub answers: Vec<QuizAnswerItem>,
}

#[derive(Debug, Deserialize)]
pub struct RoleUpdateInput {
    pub role: Option<String>,
    pub status: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct GlobalSettingsInput {
    pub app_name: String,
    pub school_name: String,
    pub default_language: String,
    pub monitoring_global_enabled: bool,
    pub notifications_enabled: bool,
    pub maintenance_mode: bool,
}
