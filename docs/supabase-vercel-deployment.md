# Deployment Guide — Kiriya Auth

## Active Runtime (AI Studio)
The running application in this workspace uses:
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS + GSAP + Three.js (interactive 3D GLB character & live Skin Editor)
- **Backend API**: Express (`server.ts`) with CSRF checks, rate limiting, Zod validation, and signed HttpOnly cookies
- **Auth & Database**: Firebase Authentication + Cloud Firestore (`firebase-applet-config.json`, `firestore.rules`)

### Live Backend Endpoints
| Method | Route | Protection |
| --- | --- | --- |
| `POST` | `/api/auth/register` | CSRF + Rate limit + Zod |
| `POST` | `/api/auth/login` | CSRF + Rate limit + Firebase Admin `verifyIdToken` + HttpOnly cookie |
| `POST` | `/api/auth/logout` | CSRF + clears session cookie |
| `POST` | `/api/auth/forgot-password` | CSRF + Rate limit + neutral response |
| `POST` | `/api/auth/reset-password` | CSRF + Rate limit + clears session cookie |
| `GET` | `/api/auth/session` / `/api/auth/me` | Verified Bearer token or signed HttpOnly cookie |
| `PATCH` | `/api/profile` / `/api/user/profile` | CSRF + Rate limit + session + Zod |
| `GET` | `/api/character-model` | Zero-404 `.glb` auto-discovery |

---

## Optional External Deployment (Supabase + Vercel)
A standalone Next.js App Router scaffold lives in `/nextjs-app/`, and the PostgreSQL migration lives in `/supabase/migrations/001_profiles_and_rls.sql`.

### 1. Supabase Setup
1. Create a Supabase project in the Supabase Dashboard.
2. Open **SQL Editor** and execute `supabase/migrations/001_profiles_and_rls.sql`.
3. Under **Authentication → Providers → Email**, enable **Confirm email**.
4. Under **Authentication → URL Configuration**, add your Vercel domain to **Site URL** and **Redirect URLs** (`/verify-email` and `/reset-password`).

### 2. Environment Variables (Vercel)
Copy values into Vercel Project Settings (never commit real secrets):
```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY # server-only!
```

### 3. Deploy to Vercel via GitHub
1. Push this repository to GitHub.
2. Import the repository in Vercel and set **Root Directory** to `nextjs-app`.
3. Add the environment variables above and deploy.
4. Confirm RLS in Supabase SQL Editor by attempting to update `role` or read another user's row as an authenticated regular user (both are denied).
