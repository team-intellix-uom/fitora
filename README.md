# Fitora

Fitora (formerly GymFlow ERP) is a multi-tenant gym management SaaS built for
W3Inventor by Team INTELLIX. One deployment serves many gyms (tenants), each with
one or more branches. It covers tenants and branches, CRM, auth and access,
member records, memberships, trainers and PT, billing, classes, attendance, and a
member portal with notifications.

| Folder      | What                       |
| ----------- | -------------------------- |
| `backend/`  | Spring Boot 3 (Java 21, Maven) modular monolith API |
| `frontend/` | React web app (staff app, platform console, member portal) |
| `docs/`     | Module contracts (`contracts.md`), architecture decisions, member logs |

## Prerequisites

| Tool    | Version |
| ------- | ------- |
| Java    | 21 (JDK) |
| Node.js | 20+ (with npm 10+) |
| Docker  | Docker Desktop / Engine with Compose (PostgreSQL 16 + Mailpit) |

## Git workflow

```
main  <-  dev  <-  feature/m<N>-<topic>
```

- `main` is the release branch; `dev` is the integration branch.
- Branch from `dev` as `feature/m<N>-<topic>`, where `<N>` is your member number
  (e.g. `feature/m4-billing-invoices`).
- Open pull requests into `dev`. `dev` is merged into `main` for releases.
- Commit messages follow Conventional Commits with a scope, e.g.
  `feat(billing): record payment`.

## Team

Team INTELLIX. Leader: Member 4.

| Member   | Modules                                   | Also owns |
| -------- | ----------------------------------------- | --------- |
| Member 1 | 1 Tenant & Branch, 2 CRM                  | Reporting backend (metrics contract, DashboardService), Platform dashboard |
| Member 2 | 3 Auth & Access, 4 Member Records         | `/me/profile`, Owner dashboard |
| Member 3 | 5 Membership, 6 Trainer & PT              | Design system, CI, `/me/membership`, `/me/pt`, Trainer dashboard |
| Member 4 | 7 Billing, 8 Classes                      | Frontend architecture, `/me/invoices`, `/me/classes`, Finance dashboard |
| Member 5 | 9 Attendance, 10 Portal & Notifications   | Shared backend utilities, reporting UI framework, notification infrastructure, `/me/attendance`, `/me/dashboard`, Reception dashboard |

## Backend

Spring Boot 3.5 (Java 21, Maven) modular monolith: one package per module,
`com.fitora.<module>`. Modules talk only through `api` packages and events
([docs/contracts.md](docs/contracts.md)). Flyway migrations live in
`backend/src/main/resources/db/migration/`.

```bash
docker compose up -d            # PostgreSQL 16 (localhost:5432, db/user/password: fitora) + Mailpit
cd backend
./mvnw spring-boot:run          # API at http://localhost:8080, health: GET /api/v1/health
./mvnw verify                   # build + tests (Testcontainers tests need Docker; skipped without it)
```

| Variable      | Default                                   | Purpose |
| ------------- | ----------------------------------------- | ------- |
| `DB_URL`      | `jdbc:postgresql://localhost:5432/fitora` | JDBC URL |
| `DB_USERNAME` | `fitora`                                  | Database user |
| `DB_PASSWORD` | `fitora`                                  | Database password |
| `PORT`        | `8080`                                    | HTTP port |

Mailpit catches outgoing email: SMTP `localhost:1025`, inbox at http://localhost:8025.

## Frontend

React 18 + TypeScript + Vite, Tailwind, React Router, TanStack Query.
Architecture and conventions: [docs/decisions/002-frontend-architecture.md](docs/decisions/002-frontend-architecture.md).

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
