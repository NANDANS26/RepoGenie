# Local Production Runtime

RepoGenie supports a unified **single-command local runtime** in which the Node.js/Express backend serves both `/api/v1/*` API endpoints and the built React production SPA (`dist/`).

---

## 1. Architecture

Configured in [server/src/app.ts](file:///d:/repogenie/server/src/app.ts):
1. All API routes are mounted under `/api/v1/*`.
2. If `dist/` exists at the repository root, Express serves static bundle assets via `express.static(distPath)`.
3. Any non-API `GET` request falls back to `dist/index.html` to support client-side React Router navigation (`/workspace`, `/architecture`, `/evidence`, `/qa`, `/reports`, `/settings`).
4. Unknown `/api/*` requests explicitly return structured `404` JSON (`{ success: false, code: 'NOT_FOUND' }`) rather than HTML.

---

## 2. Running in Production Mode

```powershell
# Build TypeScript + Vite SPA bundle and start unified server on 127.0.0.1:3001
npm run prod
```

Or step-by-step:

```powershell
npm run build
npm run start
```

Open **`http://127.0.0.1:3001`** (or `http://localhost:3001`).

---

## 3. Running in Development Mode (Hot Module Reload)

```powershell
# Terminal 1: Backend API (Port 3001 with watch mode)
npm run server:dev

# Terminal 2: Vite Dev Server (Port 3000 proxying /api -> 127.0.0.1:3001)
npm run dev
```

Open **`http://localhost:3000`**.
