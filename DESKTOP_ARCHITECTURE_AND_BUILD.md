# Aaliya's Math Buddy — Desktop Application Architecture & Windows Build Guide

## 1. Architecture Assessment
- **Existing Verified Runtime (Live Web & Preview)**:
  - Frontend: React 19 + Vite + Tailwind CSS + Three.js 3D Classroom (`src/components/Classroom3D.tsx`, `ClassroomView.tsx`, `QuestionModePanel.tsx`, `VisualDemoPanel.tsx`, `ScratchpadCanvas.tsx`, `ReportsView.tsx`, `PracticeView.tsx`, `AdminConsoleView.tsx`).
  - Backend: Express + Appwrite (`TablesDB`, `Storage`, `Auth`) + Server-side Gemini Interactions API (`gemini-3.5-flash-lite` text/vision, `gemini-3.8-flash-tts` low-latency SSE PCM streaming).
  - Companion Rust Server: `rust-backend/` (`actix-web` + `sqlx` PostgreSQL).
- **Important Environment Notice**:
  - This cloud workspace runs on a Linux sandbox (`no-rust`, no Windows WebView2/NSIS linker). Therefore, the compiled Windows `.exe` / `.msi` installer **has not been built in this Linux container** and must be built on Windows 10/11 (or Windows CI runner) using the complete `src-tauri/` scaffolding included in this repository.

## 2. Existing & Newly Added Feature Inventory
- **Curriculum & AI Tutor**: 17 Class 5 Math chapters aligned to *Revised Mathematics Made Easy – Class 5*, chapter start prompt (`Continue from where I left off` vs `Start from beginning`), streaming responses, photo homework upload, Malayalam toggle & voiceover.
- **Chat Management**: **New Chat** (select any chapter to re-study from Step 1), **Archive** (save/preview/restore/delete chat snapshots in Appwrite `learning_history`), **Clear Chat** (inline confirmation).
- **Smart Raise Hand, Voice Interruption & Question Mode**:
  - Always-visible floating **Raise Hand · Ask Teacher** button (`Ctrl+Shift+H` shortcut).
  - Immediate speech pause + exact `PausedLessonSnapshot` saving (step, topic, paused explanation sentence chunk, remaining text, blackboard, unfinished question).
  - Teacher acknowledges (`"Yes, <Name>! I am listening. What would you like to ask?"`) and opens **Dedicated Question Mode** with animated 16-bar voice waveform, mic/speaker selector, echo-safe optional hands-free interruption, manual text fallback, repeat explanation, end question, and exact **Resume Lesson**.
  - Doubt resolution analytics (`questionsAsked`, `doubtsResolved`, `repeatedConcepts`, `understoodConcepts`) surfaced in Parent/Student `ReportsView`.
- **Desktop Capabilities**: Fullscreen classroom mode (`Ctrl+Shift+L`), optional draggable **Floating Meera** companion (`Ctrl+Shift+M`), Low-Performance Graphics toggle, configurable shortcuts, and `src/lib/desktop-bridge.ts` IPC integration.

## 3. Identified Gaps / Environment Constraints
- Compiling `.msi` / `.nsis` installers and native WebView2 transparent windows requires a **Windows 10/11 host with Rust (`rustup`), MSVC Build Tools, WebView2 Runtime, and Tauri CLI**.
- Native SQLite file I/O (`src-tauri/migrations/001_desktop_init.sql`) runs via `tauri-plugin-sql` inside the compiled Tauri desktop binary; in browser preview, local preferences and crash-recovery snapshots persist via `localStorage` synced with Express/Appwrite.

## 4. Migration Plan & Stages
1. **Stage 1 (Completed)**: Web + Express/Appwrite classroom upgraded with desktop single-view layout, fullscreen, audio device selectors, Archive/Clear/New Chat, Smart Raise Hand, and Question Mode.
2. **Stage 2 (Scaffolded in `src-tauri/`)**: Tauri 2 configuration (`tauri.conf.json`), dual windows (`main` + transparent always-on-top `floating-meera`), system tray, global shortcuts, least-privilege capabilities, and SQLite schema migration (`001_desktop_init.sql`).
3. **Stage 3 (Run on Windows Host)**: Install Rust + WebView2 + `@tauri-apps/cli`, place a `src-tauri/icons/icon.ico`, and build the signed NSIS/MSI installer.

## 5. Required Dependencies for Windows Desktop Packaging
- Windows 10/11 (x64) with Microsoft Visual Studio C++ Build Tools & WebView2 Runtime
- Rust toolchain (`rustup` stable-x86_64-pc-windows-msvc)
- Node.js 20+ (`npm install`)
- Tauri CLI (`npm i -D @tauri-apps/cli@^2` or `cargo install tauri-cli@^2`)

## 6. Build & Installer Instructions (Windows)
```powershell
# 1. Install frontend dependencies
npm install

# 2. Install Tauri 2 CLI (if not installed globally)
cargo install tauri-cli --version "^2"

# 3. Generate application icon from a 1024x1024 PNG
cargo tauri icon public/favicon.png

# 4. Run Desktop App in Development
cargo tauri dev

# 5. Build Windows NSIS (.exe) and MSI (.msi) Installers
cargo tauri build
```
Built installers will be output under:
`src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`.
