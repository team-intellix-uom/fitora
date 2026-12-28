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
| Node.js | 24 (with npm 10+), same as CI |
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
# API at http://localhost:8080, health: GET /api/v1/health. Profile dev adds demo gyms and accounts
# (docs/api/auth.md#dev-accounts); without it JWT_SECRET must be set.
./mvnw spring-boot:run "-Dspring-boot.run.profiles=dev"
./mvnw verify                   # build + tests (Testcontainers tests need Docker; skipped without it)
```

| Variable      | Default                                   | Purpose |
| ------------- | ----------------------------------------- | ------- |
| `DB_URL`      | `jdbc:postgresql://localhost:5432/fitora` | JDBC URL |
| `DB_USERNAME` | `fitora`                                  | Database user |
| `DB_PASSWORD` | `fitora`                                  | Database password |
| `PORT`        | `8080`                                    | HTTP port |
| `JWT_SECRET`  | none (random with profile `dev`)          | Signs access tokens; at least 32 bytes, required outside `dev` |
| `FRONTEND_URL` | `http://localhost:5173`                  | Browser origin allowed by CORS |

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
| `npm run test:e2e`   | Playwright end-to-end tests in `e2e/` (starts the dev server itself) |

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

## Checks and CI

Every pull request into `dev` or `main` runs `.github/workflows/ci.yml` with two jobs.
Both must pass before merging.

| Job        | Runs |
| ---------- | ---- |
| `backend`  | `./mvnw -B verify` on Temurin JDK 21: unit tests, Testcontainers tests (PostgreSQL 16), ArchUnit rules, JaCoCo coverage report, Checkstyle report |
| `frontend` | Node 24: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` |

What `verify` checks besides your tests:

- **ArchUnit** (`backend/src/test/java/com/fitora/ArchitectureTest.java`):
  - A module may use another module only through its `api` package or events, never its
    `repository` or `service`.
  - Every `@Entity` extends `com.fitora.common.domain.TenantScopedEntity`, except the platform
    entities listed in `PLATFORM_ENTITIES` in that test. Add new platform tables there.
- **Checkstyle** (Google style): warnings only, never fails the build. Report at
  `backend/target/checkstyle-result.xml`.
- **JaCoCo**: coverage report at `backend/target/site/jacoco/index.html`, no threshold.

In CI, both reports are uploaded as the `backend-reports` artifact of the run.

### Run all checks locally

Start Docker first: without it the Testcontainers tests are skipped, so a local pass can
still fail in CI. Playwright needs a browser once: `npx playwright install chromium` in
`frontend/`.

**Windows (PowerShell)**

```powershell
# Backend: tests, ArchUnit, Checkstyle, JaCoCo
cd backend
.\mvnw.cmd -B verify
cd ..

# Frontend: same steps as CI
cd frontend
npm ci
npm run lint; if ($?) { npm run typecheck }; if ($?) { npm test }; if ($?) { npm run build }

# End-to-end smoke test (not in CI yet)
npm run test:e2e
cd ..
```

**macOS / Linux**

```bash
# Backend: tests, ArchUnit, Checkstyle, JaCoCo
(cd backend && ./mvnw -B verify)

# Frontend: same steps as CI
(cd frontend && npm ci && npm run lint && npm run typecheck && npm test && npm run build)

# End-to-end smoke test (not in CI yet)
(cd frontend && npm run test:e2e)
```

If `./mvnw` says "Permission denied", run `chmod +x backend/mvnw` once.
