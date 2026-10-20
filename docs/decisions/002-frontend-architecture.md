# Frontend architecture

## Context

Fitora is a multi-tenant gym management SaaS. Five developers build features in
parallel on one React app. The main risks are inconsistent patterns and features
reaching into each other's internals, so the foundation puts clear, lint-enforced
boundaries ahead of visuals.

## Stack

| Concern         | Choice                                                       |
| --------------- | ------------------------------------------------------------ |
| Build / runtime | Vite 5, React 18, TypeScript (strict, `noUncheckedIndexedAccess`) |
| Styling         | Tailwind CSS 3 + design tokens (`src/styles/tokens.ts`)      |
| Routing         | React Router 6 data router (`createBrowserRouter`), lazy routes |
| Server state    | TanStack Query 5                                             |
| HTTP            | Axios (one instance)                                         |
| Forms           | React Hook Form + Zod (`@hookform/resolvers`)                |
| Icons / classes | lucide-react, `cn()` = clsx + tailwind-merge                 |
| Tests           | Vitest, Testing Library, jsdom, MSW                          |
| Quality         | ESLint 9 flat config (typescript-eslint type-checked, react-hooks, jsx-a11y, import) + Prettier |

## Structure

```
src/
├── main.tsx                 entry: mounts <App/>, imports globals.css
├── app/                     the app SHELL — composes features, owns nothing domain-specific
│   ├── App.tsx              <AppProviders> + <RouterProvider>
│   ├── features.ts          FEATURE REGISTRY — the only place features are wired in
│   ├── providers/           AppProviders (ErrorBoundary → QueryClient → Auth → Branch → Toaster)
│   ├── router/              router.tsx, routes.ts (path constants), ProtectedRoute, RoleRedirect, RouteError
│   ├── layouts/             AuthLayout, StaffLayout, PlatformLayout, MemberPortalLayout (+ shared AppShell)
│   └── dev/                 /dev/components gallery (dev builds only)
├── components/
│   ├── ui/                  design-system primitives — import from '@/components/ui'
│   └── common/              app-agnostic building blocks (PageHeader, NotFound, Forbidden, …)
├── features/<module>/       one folder per backend module
│   ├── pages/               route-level components (default export, lazy loaded)
│   ├── components/          feature-private components
│   ├── api.ts               request functions + TanStack Query hooks
│   ├── types.ts             DTO / domain types
│   ├── meta.ts              module number, name, owner
│   ├── mocks.ts             MSW handlers for this feature (dev mock API + tests)
│   ├── routes.tsx           exported route + nav definitions
│   └── index.ts             PUBLIC API — the only file others may import
├── lib/                     framework-level shared code (no UI, no features)
│   ├── api/                 client.ts, errors.ts, types.ts, health.ts
│   ├── auth/                AuthContext, tokenStore, roles, mock auth
│   ├── branch/              BranchContext, branchStore
│   ├── query/               queryClient, queryKeys (qk)
│   ├── router/              FeatureModule contract (routes/nav/meta types)
│   ├── toast/               framework-agnostic toast store
│   ├── utils/               cn, format (LKR), date (Asia/Colombo)
│   └── hooks/               useDebounce, useMediaQuery
├── mocks/                   browser mock API: registry, db helpers, worker (dev only)
├── styles/                  tokens.ts (ALL colour values), globals.css
├── assets/                  logos (placeholders)
└── test/                    setup, render helpers, MSW test server, lint-boundary test
```

### Dependency direction

```
app  ──►  features  ──►  components  ──►  lib
 └───────────┴──────────────┴────────────►  lib
```

- `lib` and `components` never import `features` or `app`. This is lint-enforced.
- Features import `@/lib/*`, `@/components/*`, other features' **index only**,
  and from `app` **only** `@/app/router/routes`, the path constants. This is lint-enforced.
- Only `app/` composes features.

## Feature boundaries (enforced)

Two ESLint rules in `eslint.config.js` cover this. `npm run build` runs lint
first through `prebuild`, so **a violation fails the build**.

1. `no-restricted-imports` blocks `@/features/*/*` deep alias imports
   everywhere. Inside its own folder, a feature uses relative imports.
2. `import/no-restricted-paths` handles relative imports. Zones are **generated from
   the folders in `src/features`**, so any import from feature A into feature B
   other than `B/index.ts` is an error. This catches `../members/api` too.

`src/test/eslint-boundaries.test.ts` runs the real ESLint config against
fixture code, so the rules can't silently regress.

```ts
import { MemberPicker } from '@/features/members';        // ✅ public API
import { MemberPicker } from '@/features/members/components/MemberPicker'; // ❌ lint error
import { getMember } from '../members/api';               // ❌ lint error
```

### Composition, not cross-editing

- Each feature's `index.ts` exports a `FeatureModule`
  (`defineFeature({ meta, routes, nav })`).
- `app/features.ts` lists all features. The router and every navigation menu are
  **derived** from that list: routes are grouped by shell (`auth`, `staff`, `platform`,
  `portal`), and menus are sorted by `NavItem.order`.
- Extension points let features add to each other's UI without editing each
  other's files. The first one is `registerMemberProfileTab()` in
  `features/members/profileTabs.ts`; use the same pattern for future slots.

## State rules

| Kind of state                     | Where it lives                             |
| --------------------------------- | ------------------------------------------ |
| Server data (anything from the API) | **TanStack Query**. Never copied into Context/useState. |
| Session (user, roles)             | `AuthContext` (`useAuth()`)                |
| Tenant scope (selected branch)    | `BranchContext` (`useBranch()`)            |
| Form state + validation           | **React Hook Form + Zod**                  |
| Local UI (open/closed, tabs, …)   | `useState` / `useReducer` in the component |
| URL-worthy UI (filters, paging)   | search params (`useSearchParams`)          |

There's **no Redux, Zustand or similar**. If you feel you need global client
state, raise it as an ADR first.

## API conventions

- **One client:** `lib/api/client.ts`.
  - baseURL: `/api/v1` in dev, through the Vite proxy to `VITE_API_URL`; `${VITE_API_URL}/api/v1` in production. 15 s timeout.
  - The request interceptor adds `Authorization: Bearer <token>` (from the in-memory `tokenStore`) and `X-Branch-Id`.
  - On a 401, the client makes **one** `POST /auth/refresh` call. Concurrent 401s wait for that same refresh and then retry. If the refresh fails, the client clears the token and logs the user out.
- **Errors:** every rejection is an `ApiError` (`status`, `code`, `title`, `detail`,
  `fieldErrors[]`), parsed from RFC 7807 ProblemDetail.
  - In forms, call `applyFieldErrors(form, error)`. It maps server field errors onto RHF fields and returns `false` if the error has none.
  - Anywhere else, use `getErrorMessage(error)`.
- **Global error toast:** any failing query or mutation shows a toast, unless the
  error carries field errors or you pass `meta: { silent: true }`.
- **Query defaults:** `staleTime` 30 s, one retry (never for 4xx), no refetch on window focus.
- **Query keys:** always come from `qk` (`lib/query/queryKeys.ts`), e.g.
  `qk.members.list(params)` or `qk.members.detail(id)`. Invalidate with `qk.members.all`.
- **Feature `api.ts` pattern:**

```ts
// features/members/api.ts
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import type { PageParams, PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';
import type { Member, CreateMemberRequest } from './types';

// 1. plain request functions (no React)
export async function listMembers(params: PageParams) {
  const { data } = await apiClient.get<PageResponse<Member>>('/members', { params });
  return data;
}
export async function createMember(body: CreateMemberRequest) {
  const { data } = await apiClient.post<Member>('/members', body);
  return data;
}

// 2. hooks
export function useMembersQuery(params: PageParams) {
  return useQuery({ queryKey: qk.members.list(params), queryFn: () => listMembers(params) });
}
export function useCreateMemberMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createMember,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.members.all }),
  });
}
```

- **Forms:**

```tsx
const form = useForm<Values>({ resolver: zodResolver(schema) });
const create = useCreateMemberMutation();
const onSubmit = form.handleSubmit((values) =>
  create.mutate(values, { onSuccess: () => toast.success('Member added') }),
);
// field errors from the server: in the mutation's onError → applyFieldErrors(form, err)
<FormField label="Email" error={form.formState.errors.email?.message} required>
  <Input type="email" {...form.register('email')} />
</FormField>
```

## Auth and roles

- Roles are `SUPER_ADMIN | OWNER | RECEPTIONIST | TRAINER | FINANCE | MEMBER`.
  `ROLE_HOME` decides where `/` sends each role.
- The access token lives **in memory only**, never in Web Storage. A reload restores the session
  through the refresh cookie.
- `ProtectedRoute({ roles })` behaves as follows:
  - while the session is loading, it shows `FullPageLoader`;
  - if nobody is signed in, it redirects to `/login?returnTo=…` (`returnTo` is validated to be same-origin);
  - if the role is wrong, it renders `Forbidden`.

  Each shell is guarded (staff, platform, portal), and individual routes can narrow
  further with `roles`.
- **Mock auth (dev only):** set `VITE_MOCK_AUTH=true` and the login page shows a
  role picker instead. Only the role is kept in `sessionStorage`. Mock auth is
  compiled out of production builds (`import.meta.env.DEV`).
- **Every `// CONTRACT:` comment** marks a request path or shape to align with
  `docs/contracts.md` when the backend lands.

## Mock API (MSW)

Features can be built against realistic API responses before the backend exists.
[MSW](https://mswjs.io) intercepts requests to `/api/v1/**` in the browser (a
service worker in `public/mockServiceWorker.js`) and in tests (`msw/node`), using
**the same handlers** in both places.

### How it works

| File | Role |
| ---- | ---- |
| `src/features/<module>/mocks.ts` | The feature's handlers: `export const handlers: HttpHandler[]`. Re-exported from `index.ts` as `mockHandlers`. |
| `src/mocks/registry.ts` | Discovers every `src/features/*/index.ts` (`import.meta.glob`) and collects `mockHandlers`, plus the core handlers. New features are picked up automatically. |
| `src/mocks/handlers.ts` | Core handlers that belong to no feature (`GET /health`). |
| `src/mocks/db.ts` | Shared mock database and helpers (below). |
| `src/mocks/browser.ts` | Starts the worker. `main.tsx` awaits it before rendering. |
| `src/test/msw/server.ts` | Test server = test-only handlers first, then the registry. |

- The worker starts **only** when `import.meta.env.DEV && VITE_USE_MOCKS === 'true'`.
  The check is inlined in `main.tsx`, so production builds don't even contain the mock chunk.
- Requests with no handler are passed through (`onUnhandledRequest: 'bypass'`) to the
  Vite proxy and the real backend, so mocked and real endpoints can be mixed.
- While mocks are on, a **Mock data** badge is shown in the top bar of every layout.
- `db.ts` provides:
  - two demo tenants: **Atlas Fitness** (branches Colombo, Nugegoda; the tenant of
    every mock-auth user) and **Pulse Studio** (branch Kandy), with fixed IDs
    (`ATLAS_TENANT_ID`, `ATLAS_COLOMBO_BRANCH_ID`, …);
  - `currentTenantId()` / `setMockTenant()`, `branchesOf()`, and `branchFromRequest(request)`,
    which validates `X-Branch-Id` against the current tenant;
  - `paginate(items, request)`, which returns a `PageResponse` (`content, page, size,
    totalElements, totalPages`; zero-based `page`, default `size` 20);
  - `problem({ status, code, message, fieldErrors })`, which returns an RFC 7807 ProblemDetail
    that `toApiError` parses, with shortcuts `notFound()`, `validationError(fieldErrors)` and
    `businessRule(code, message)`;
  - `onMockDbReset(fn)` / `resetMockDb()`. Tests reset the data after each test.

### Adding mocks for a feature

```ts
// src/features/members/mocks.ts
import { http, HttpResponse, type HttpHandler } from 'msw';
import { apiUrl, currentTenantId, notFound, onMockDbReset, paginate } from '@/mocks/db';
import type { Member } from './types';

const seed = (): Member[] => [/* rows for both demo tenants */];
let members = seed();
onMockDbReset(() => { members = seed(); });

const mine = () => members.filter((m) => m.tenantId === currentTenantId());

export const handlers: HttpHandler[] = [
  http.get(apiUrl('/members'), ({ request }) => HttpResponse.json(paginate(mine(), request))),
  http.get(apiUrl('/members/:id'), ({ params }) => {
    const member = mine().find((m) => m.id === params.id);
    return member ? HttpResponse.json(member) : notFound('MEMBER_NOT_FOUND');
  }),
];
```

**Rule: mocks must follow `docs/api/<module>.md`.** Paths, query parameters,
response shapes, status codes and error `code`s must match that document. If the
contract changes, update the doc and the mocks in the same PR. A mock that drifts
from the contract hides integration bugs. Scope data by tenant (and branch where the
real endpoint does) so isolation behaviour, such as a 404 for another tenant's record,
looks real.

In tests, the registry handlers are active by default. Override one with
`server.use(http.get(apiUrl('/…'), …))`, and switch tenants with `setMockTenant()`.

### Switching between mock and real backend

```bash
# frontend/.env.local
VITE_USE_MOCKS=true    # mock API in the browser (dev server only)
VITE_USE_MOCKS=false   # real backend via the Vite proxy (VITE_API_URL)
```

Restart `npm run dev` after changing it. `VITE_MOCK_AUTH` is a separate switch (the
role-picker login) and is often combined with `VITE_USE_MOCKS=true`. Tests always run
with both switches off (`vitest.config.ts`), whatever your `.env.local` says.

## Design tokens and UI

- Every colour value lives in `src/styles/tokens.ts`. Those values are **placeholders**
  until the Figma export (P0-4) arrives; change them there and nowhere else.
  - Token names: `carbon-*`, `brand-primary`, `brand-subtle`, `page`, `surface`, `border`, `muted`, `success|warning|danger|info` (+ `-subtle`).
  - Fonts: `font-sans` (Inter), `font-display` (Poppins).
- The primitives in `@/components/ui` are Button, Input, Label, FormField, Badge, Card,
  Spinner, Skeleton, EmptyState, Toast (`toast.*` / `useToast`), Modal and ConfirmDialog.
  Variants are built with the small `variants()` helper, which works like cva.
- You can browse all of them at **`/dev/components`** (dev only).
- Accessibility baseline:
  - skip link, landmarks (`header`, `nav[aria-label]`, `main#main-content`) and visible focus rings;
  - Badge always has text;
  - Modal traps focus and restores it on close;
  - FormField wires up `aria-describedby` and `aria-invalid`.

## How to add a new feature: checklist

1. **Create the folder** `src/features/<name>/` with `pages/`, `components/`,
   `api.ts`, `types.ts`, `meta.ts`, `routes.tsx`, `mocks.ts` and `index.ts`
   (with `export { handlers as mockHandlers } from './mocks'`). Copying an
   existing feature such as `crm` is the quickest start.
2. **`meta.ts`:** set the module number, name and owner.
3. **Paths:** add your URLs to `ROUTES` in `src/app/router/routes.ts`.
4. **Query keys:** add `<name>: createModuleKeys('<name>')` to `qk` in
   `src/lib/query/queryKeys.ts`.
5. **Pages:** in `pages/XPage.tsx`, default-export a component that starts with
   `<PageHeader title=… />`.
6. **`routes.tsx`:** export `routes` (by shell, with `page: () => import('./pages/XPage')` and an
   optional `roles`) and `nav` (label, path, icon, roles, order). Keep the nav `roles`
   equal to the route `roles`.
7. **`index.ts`:** `export const <name>Feature = defineFeature({ meta, routes, nav })`,
   plus anything other features may use (components, hooks, types).
8. **Register it:** add one import and one array entry in `src/app/features.ts`.
9. **API:** write the request functions and hooks in `api.ts` following the pattern above.
   Use `apiClient` and `qk` only. Never call `axios` directly.
10. **Need to show something inside another feature's screen?** Use that feature's
    extension point, e.g. `registerMemberProfileTab()`. If none exists, ask its owner
    to add one; don't import their internals.
11. **Tests:** colocate `*.test.ts(x)`. Use `renderWithProviders` or `renderApp` from
    `@/test/render` and mock HTTP with MSW (`server.use(http.get(apiUrl('/…'), …))`).
12. **Before pushing:** `npm run lint && npm run typecheck && npm test && npm run build`.

## Consequences

- Features stay independently replaceable, and merge conflicts are confined to
  `app/features.ts`, `routes.ts` and `queryKeys.ts`, which are append-only lists.
- Type-aware linting makes `npm run lint` slower (seconds, not ms). We accept that
  for the safety rules (`no-floating-promises`, `no-misused-promises`).
- Module numbers, names and owners in each `meta.ts` match `docs/contracts.md`
  (Reporting is shared, `module: null`). The route role matrix is still marked
  `TODO(contracts)` until the backend authorisation rules exist.
