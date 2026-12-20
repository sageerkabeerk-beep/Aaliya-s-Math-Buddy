# Deploying Aaliya's Math Buddy with Appwrite & Vercel

This guide walks you through connecting your Appwrite backend and deploying the app to Vercel.

## 1. Create an Appwrite Project
1. Sign in at [cloud.appwrite.io](https://cloud.appwrite.io) (or your self-hosted Appwrite Console).
2. Create a new project (e.g., **Aaliya's Math Buddy**).
3. Copy your **API Endpoint** (usually `https://cloud.appwrite.io/v1`) and **Project ID** from **Settings**.
4. Go to **Overview → Integrations → API Keys** and create a server API key with these current (non-deprecated) scopes:
   - **Databases / TablesDB**: `databases.read`, `databases.write`, `tables.read`, `tables.write`, `columns.read`, `columns.write`, `indexes.read`, `indexes.write`, `rows.read`, `rows.write`
   - **Storage**: `buckets.read`, `buckets.write`, `files.read`, `files.write`
   - **Users**: `users.read`
5. Go to **Overview → Add Platform → Web App** and register:
   - `localhost` (for local testing)
   - Your Vercel domain (e.g., `your-app.vercel.app` and any custom domain)

## 2. Provision Database, Collections & Storage Automatically
1. Copy `.env.example` to `.env` and fill in your values:
   - `VITE_APPWRITE_ENDPOINT`
   - `VITE_APPWRITE_PROJECT_ID`
   - `APPWRITE_ENDPOINT`
   - `APPWRITE_PROJECT_ID`
   - `APPWRITE_DATABASE_ID` (default: `math_buddy_db`)
   - `APPWRITE_STORAGE_BUCKET_ID` (default: `textbooks`)
   - `APPWRITE_SERVER_API_KEY`
   - `GEMINI_API_KEY`
   - `SUPER_ADMIN_EMAIL` (optional — grants Super Admin to that email on first sign-in)
2. Run the automated setup script once:
   ```bash
   npm run setup:appwrite
   ```
   This idempotently creates the database, all 16 tables with columns & indexes, and the `textbooks` storage bucket (PDF/PNG/JPEG/WebP, **50 MB** max).
   - For **direct 50 MB uploads on Vercel Free** (which bypasses Vercel's 4.5 MB serverless body limit), open **Storage → `textbooks` → Settings** in Appwrite Console, confirm **Maximum File Size** is `50 MB`, and add **Create** permission for your admin user (never grant public `Any` write access).
3. On the first API request after connecting, all 14 chapters of *Mathematics Made Easy – Class 5*, default AI teacher config, and initial diagnostic questions seed automatically.

## 3. Enable Auth Providers in Appwrite
1. Open **Auth → Settings** in Appwrite Console.
2. Ensure **Email/Password** is enabled (active by default).
3. *(Optional)* For **Continue with Google**:
   - Open **Auth → Settings → OAuth2 Providers → Google**.
   - Paste your Google OAuth Client ID and Client Secret, and add the Appwrite callback URL to Google Cloud Console.

## 4. Deploy to Vercel (Services Mode)
1. Push this repository to GitHub (or GitLab / Bitbucket).
2. In [vercel.com](https://vercel.com), click **Add New → Project** and import your repository.
3. `vercel.json` is configured for Vercel Services mode with two public services:
   - **`app`** (`framework: "vite"`, `buildCommand: "vite build"`, `outputDirectory: "dist"`) routed at `/(.*)`
   - **`api`** (`framework: "express"`, `entrypoint: "api/index.ts"`, `maxDuration: 30`) routed at `/api/(.*)`
   - `.vercelignore` excludes the unused `rust-backend/` crate from Vercel uploads.
   - To test both services together locally, run `npx vercel dev`.
4. Add the environment variables from `.env.example` inside **Vercel → Project Settings → Environment Variables** (Production & Preview):
   - `VITE_APPWRITE_ENDPOINT`
   - `VITE_APPWRITE_PROJECT_ID`
   - `APPWRITE_ENDPOINT`
   - `APPWRITE_PROJECT_ID`
   - `APPWRITE_DATABASE_ID`
   - `APPWRITE_STORAGE_BUCKET_ID`
   - `APPWRITE_SERVER_API_KEY` *(server-only)*
   - `GEMINI_API_KEY` *(server-only)*
   - `SUPER_ADMIN_EMAIL` *(optional)*
5. Click **Deploy**.
6. Once deployed, copy your production `.vercel.app` URL and make sure it is registered under **Appwrite → Add Platform → Web App** (required for CORS, OAuth redirects, and 50 MB direct uploads).

## Security Notes
- `APPWRITE_SERVER_API_KEY` and `GEMINI_API_KEY` are only used on the server (`api/index.ts` / `src/server/*`) and never bundled into the browser.
- Browser sessions obtain short-lived Appwrite JWTs stored only in memory (never `localStorage` or `sessionStorage`) and sent as `Authorization: Bearer <jwt>`.
- Every protected route verifies the JWT against Appwrite (`account.get()`) and checks the user's role in the `users` collection server-side.

## Troubleshooting
- **503 "Appwrite backend is not configured"**: Confirm `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, and `APPWRITE_SERVER_API_KEY` are set in Vercel Project Settings, then redeploy.
- **CORS error on Sign In**: Add your exact Vercel hostname (without `https://`) under **Appwrite → Add Platform → Web App**.
- **Google OAuth redirects to `?authError=oauth`**: Verify Google OAuth is enabled in Appwrite Console and the redirect URI matches Google Cloud Console.
- **File uploads fail**: Confirm `APPWRITE_STORAGE_BUCKET_ID` exists and your server API key has `files.write` scope.
