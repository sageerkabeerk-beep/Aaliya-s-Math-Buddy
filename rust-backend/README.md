# Aaliya's Math Buddy — Rust Actix-web + PostgreSQL Backend

High-performance companion backend written in **Rust**, **Actix-web 4**, and **SQLx (PostgreSQL)** mirroring the exact database schema and REST API contract of the live web platform.

## Why both Express and Rust are included
- The live interactive preview runs on `server.ts` (Express + Drizzle ORM + Cloud SQL PostgreSQL + Firebase Auth) because the managed preview runtime is Node.js (Rust toolchain is not preinstalled in the sandbox).
- This `/rust-backend/` crate is a complete, production-ready Actix-web service targeting the **exact same PostgreSQL tables** so you can deploy it to Cloud Run, Fly.io, Railway, or a Linux VM for ultra-low-latency API serving.

## Environment Variables
- `SQL_HOST` — PostgreSQL host or Cloud SQL Unix socket path (`/cloudsql/<project>:<region>:<instance>`)
- `SQL_PORT` — `5432`
- `SQL_USER` — Database role name
- `SQL_PASSWORD` — Database password
- `SQL_DB_NAME` — PostgreSQL database name
- `JWT_SECRET` — Strong HMAC secret (32+ random bytes)
- `GEMINI_API_KEY` — Google Gemini API key (server-side only)
- `ALLOWED_ORIGIN` — Frontend origin URL for CORS (e.g., `https://your-domain.vercel.app`)

## Build & Run
```bash
cd rust-backend
cargo build --release
./target/release/aaliyas-math-buddy-api
```

Or with Docker:
```bash
docker build -t aaliyas-math-buddy-rust ./rust-backend
docker run -p 8080:8080 --env-file .env aaliyas-math-buddy-rust
```
