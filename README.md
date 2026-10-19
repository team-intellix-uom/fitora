# Fitora

Multi-tenant gym management SaaS.

| Folder      | What                       |
| ----------- | -------------------------- |
| `backend/`  | API server                 |
| `frontend/` | React web app (staff app, platform console, member portal) |
| `docs/`     | Contracts and architecture decision records |

## Frontend

React 18 + TypeScript + Vite, Tailwind, React Router, TanStack Query.
Architecture and conventions: [docs/decisions/002-frontend-architecture.md](docs/decisions/002-frontend-architecture.md).

### Requirements

- Node.js 20+ (developed on Node 24) and npm 10+

### Setup

```bash
cd frontend
npm install
cp .env.example .env.local     # then edit as needed
```

| Variable         | Default                 | Purpose |
| ---------------- | ----------------------- | ------- |
| `VITE_API_URL`   | `http://localhost:8080` | Backend origin. In dev, `/api` is proxied here. |
| `VITE_MOCK_AUTH` | `false`                 | **Dev only.** `true` replaces the login form with a role picker so you can try each layout without the backend. |

### Commands

| Command              | What it does |
| -------------------- | ------------ |
| `npm run dev`        | Dev server at http://localhost:5173 |
| `npm run build`      | Lint (fails on feature-boundary violations), type-check, production build to `dist/` |
| `npm run preview`    | Serve the production build locally |
| `npm run lint`       | ESLint (zero warnings allowed) |
| `npm run lint:fix`   | ESLint with auto-fix |
| `npm run format`     | Prettier |
| `npm run typecheck`  | TypeScript, no emit |
| `npm test`           | Run all tests once (Vitest) |
| `npm run test:watch` | Tests in watch mode |

### Try every layout without a backend

```bash
# frontend/.env.local
VITE_MOCK_AUTH=true
```

Run `npm run dev`, open http://localhost:5173 and pick a role on the login page:

| Role         | Lands on          | Layout         |
| ------------ | ----------------- | -------------- |
| Super admin  | `/platform`       | Platform console |
| Owner        | `/app/dashboard`  | Staff app (full menu) |
| Receptionist | `/app/reception`  | Staff app |
| Finance      | `/app/finance`    | Staff app |
| Trainer      | `/app/trainer`    | Staff app |
| Member       | `/portal`         | Member portal (bottom tabs on mobile) |

The staff layout shows a dev banner with the backend health check (`GET /api/v1/health`),
and `/dev/components` previews every UI primitive.
