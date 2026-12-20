use actix_cors::Cors;
use actix_web::{http::header, middleware::Logger, web, App, HttpResponse, HttpServer};
use sqlx::postgres::PgPoolOptions;
use std::env;

mod auth;
mod handlers;
mod models;

#[derive(Clone)]
pub struct AppState {
    pub db: sqlx::PgPool,
    pub jwt_secret: String,
    pub gemini_api_key: String,
    pub http: reqwest::Client,
}

async fn health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "service": "aaliyas-math-buddy-rust-api"
    }))
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();

    let host = env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
    let port: u16 = env::var("PORT")
        .unwrap_or_else(|_| "8080".to_string())
        .parse()
        .expect("PORT must be a valid integer");

    let sql_host = env::var("SQL_HOST").expect("SQL_HOST must be set");
    let sql_user = env::var("SQL_USER").expect("SQL_USER must be set");
    let sql_password = env::var("SQL_PASSWORD").expect("SQL_PASSWORD must be set");
    let sql_db_name = env::var("SQL_DB_NAME").expect("SQL_DB_NAME must be set");
    let sql_port: u16 = env::var("SQL_PORT")
        .unwrap_or_else(|_| "5432".to_string())
        .parse()
        .expect("SQL_PORT must be a valid integer");

    let mut connect_opts = sqlx::postgres::PgConnectOptions::new()
        .host(&sql_host)
        .port(sql_port)
        .username(&sql_user)
        .password(&sql_password)
        .database(&sql_db_name);

    if sql_host.starts_with('/') {
        connect_opts = connect_opts.ssl_mode(sqlx::postgres::PgSslMode::Disable);
    }

    let pool = PgPoolOptions::new()
        .max_connections(20)
        .acquire_timeout(std::time::Duration::from_secs(10))
        .connect_lazy_with(connect_opts);

    let jwt_secret = env::var("JWT_SECRET").expect("JWT_SECRET must be set (min 32 bytes)");
    let gemini_api_key = env::var("GEMINI_API_KEY").unwrap_or_default();
    let allowed_origin =
        env::var("ALLOWED_ORIGIN").unwrap_or_else(|_| "http://localhost:3000".to_string());

    let state = AppState {
        db: pool,
        jwt_secret,
        gemini_api_key,
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(45))
            .build()
            .expect("Failed to initialize HTTP client"),
    };

    tracing::info!("Starting Rust Actix-web backend on {}:{}", host, port);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&allowed_origin)
            .allowed_methods(vec!["GET", "POST", "PATCH", "DELETE", "OPTIONS"])
            .allowed_headers(vec![header::AUTHORIZATION, header::CONTENT_TYPE])
            .max_age(3600);

        App::new()
            .wrap(Logger::default())
            .wrap(cors)
            .app_data(web::Data::new(state.clone()))
            .app_data(web::JsonConfig::default().limit(4 * 1024 * 1024))
            .route("/api/health", web::get().to(health))
            .service(
                web::scope("/api")
                    .route("/chapters", web::get().to(handlers::list_chapters))
                    .route("/chapters/{id}", web::get().to(handlers::get_chapter))
                    .route("/progress", web::get().to(handlers::get_student_progress))
                    .route("/progress/step", web::post().to(handlers::update_lesson_step))
                    .route("/tutor/chat", web::post().to(handlers::tutor_chat))
                    .route("/quizzes/submit", web::post().to(handlers::submit_quiz))
                    .route("/admin/users/{id}/role", web::patch().to(handlers::update_user_role))
                    .route("/admin/settings", web::patch().to(handlers::update_settings)),
            )
    })
    .bind((host, port))?
    .run()
    .await
}
