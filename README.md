# Kiriya Auth

A full-stack lavender glassmorphism authentication web application featuring a GSAP-animated chibi anime mascot, protected dashboard and profile views, real backend validation and session cookies, and live Firebase Authentication + Firestore persistence.

## Running Locally

```bash
npm install
npm run dev
```

The server runs on `http://localhost:3000` (Express backend + Vite frontend middleware).

To create a production build:

```bash
npm run build
npm start
```

## Live Authentication & Database (Firebase)

Because the Cloud SQL Developer Edition quota was exhausted on the host project, the live runtime uses **Firebase Authentication** and **Cloud Firestore** (configured automatically in `firebase-applet-config.json`):

- **Google Sign-In** is enabled via `signInWithPopup`.
- **Email/Password Sign-Up, Sign-In & Password Reset**: If not yet enabled in your Firebase project, open the **Firebase Console** -> **Authentication** -> **Sign-in method** -> enable **Email/Password** and save.
- **Security Rules**: Hardened owner-only rules are deployed from `firestore.rules` (see `firebase-blueprint.json` and `security_spec.md`).

## Backend API Endpoints

- `POST /api/auth/register` — Zod validation, rate limiting, and `HttpOnly; Secure; SameSite=None; Partitioned` cookie minting after Firebase user creation (passwords are never stored on the server).
- `POST /api/auth/login` — Verifies Firebase ID token via `firebase-admin/auth` and issues a signed `HttpOnly` session cookie.
- `POST /api/auth/logout` — Clears the session cookie.
- `POST /api/auth/forgot-password` — Rate-limited email validation with neutral response.
- `GET /api/auth/session` — Validates the Bearer ID token or signed session cookie.
- `GET /api/profile` — Protected session identity endpoint.
- `PATCH /api/profile` — Protected Zod validation endpoint paired with atomic Firestore profile + username writes.

## Optional External Supabase / PostgreSQL Migration

If you later deploy externally with Supabase and Vercel, a complete PostgreSQL schema with foreign keys, unique username constraint, Row Level Security policies, and `on_auth_user_created` trigger is included in `supabase/schema.sql`. Copy `.env.example` to `.env` and fill in your Supabase project URL, publishable key, and server-side service role key.
