# CineBook Backend

Express + SQLite REST API for CineBook movie ticket booking.

## Stack

- Node.js (>=22.16 / 24 LTS with `node:sqlite`), Express 5, JWT (`jsonwebtoken`), `bcrypt` / `bcryptjs`, CORS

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
| `DB_PATH` | SQLite file path (default `./data/cinebook.sqlite`; `/var/data/cinebook.sqlite` on Render). |
| `JWT_SECRET` | Private signing secret (minimum 32 characters). |
| `FRONTEND_ORIGINS` | Comma-separated allowed browser origins (e.g. `https://your-app.vercel.app`). |
| `ADMIN_EMAIL` | Initial production administrator email (required when `NODE_ENV=production`). |
| `ADMIN_PASSWORD` | Initial production administrator password (minimum 16 characters). |

## Render Deployment

1. Create a **Web Service** connected to `cinebook-backend` (or use `render.yaml`).
2. Use a single instance with a persistent disk mounted at `/var/data` (requires a paid plan such as Starter) so SQLite data persists across restarts and redeploys.
3. Build command: `npm ci --omit=dev`
4. Start command: `node database/bootstrap.js && npm start`
5. Health check path: `/api/health`
6. Set `NODE_VERSION=24`, `NODE_ENV=production`, `DB_PATH=/var/data/cinebook.sqlite`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `FRONTEND_ORIGINS`.

## Tests

```sh
npm test
```
