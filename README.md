# CineBook Backend

Express + SQLite / Turso (`@libsql/client`) REST API for CineBook movie ticket booking.

## Stack

- Node.js (`>=22.16` / `24` LTS), Express 5, JWT (`jsonwebtoken`), `bcryptjs`, CORS
- Local database: `node:sqlite` (`./data/cinebook.sqlite`)
- Production database: Turso (`@libsql/client`)

## Local Setup

```sh
npm ci
npm run setup
npm start
```

The API listens on `http://localhost:5001` (health check: `GET /api/health`).

Generate a fresh `JWT_SECRET` (at least 32 characters):

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Environment Variables

| Variable | Purpose |
|---|---|
| `PORT` | Listening port (default `5001`; assigned automatically on Render). |
| `NODE_ENV` | Set to `production` in deployed environments. |
| `DB_PATH` | Local SQLite file path (default `./data/cinebook.sqlite`, ignored when `TURSO_DATABASE_URL` is set). |
| `TURSO_DATABASE_URL` | Hosted Turso database URL (required when `NODE_ENV=production`). |
| `TURSO_AUTH_TOKEN` | Turso database auth token (required when `NODE_ENV=production`). |
| `JWT_SECRET` | Private signing secret (minimum 32 characters). |
| `FRONTEND_ORIGINS` | Comma-separated allowed browser origins (e.g. `https://your-app.vercel.app`). |
| `ADMIN_EMAIL` | Initial production administrator email (required when `NODE_ENV=production`). |
| `ADMIN_PASSWORD` | Initial production administrator password (minimum 16 characters). |

## Render Free + Turso Free Deployment

1. Create a free database on **Turso** and copy its `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
2. On **Render**, create a **Web Service** (Free plan) connected to `cinebook-backend`:
   - **Build Command:** `npm ci --omit=dev`
   - **Start Command:** `node database/bootstrap.js && npm start`
   - **Health Check Path:** `/api/health`
3. Set environment variables: `NODE_VERSION=24`, `NODE_ENV=production`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `FRONTEND_ORIGINS`.

## Tests

```sh
npm test
```
