# Member 4

## Responsibilities

## Work log

### 2026-12-29 — M4-2 (d): payments, and two invoice rules

Branch `feature/m4-billing-backend`.

- **Rule: no new invoices for archived members.**
  - `POST /invoices` and `BillingApi.createInvoice` answer `422 MEMBER_ARCHIVED`, or
    `422 MEMBER_ERASED` for erased members. Both are the member module's codes, and contracts.md
    says to treat erased like archived.
  - Payments on their existing invoices still go through.
- **Rule: a receptionist's invoice list covers only their branches.**
  - `GET /invoices` keeps to the token's `branchIds`. Another branch of the gym as `branchId` →
    `403 FORBIDDEN`, as CRM answers.
  - A member's invoices and balance, and invoice detail, still cover every branch. OWNER and
    FINANCE are unchanged.
  - The tests sign real access tokens with auth's `JwtService`, because the dev caller chain
    assigns no branches.
- **Payments:**
  - `POST /payments`: allocation over several invoices, partial payments, receipts
    `RCPT-<year>-<n>`.
  - `GET /payments`: filters on Colombo business dates, search, sort by `paidAt`, `number` or
    `amount`.
  - `GET /payments/{id}`: the receipt.
  - Every error code of docs/api/billing.md, all field errors at once, in the documented order.
- **No overpayment:**
  - The invoices are locked (`SELECT … FOR UPDATE`, in id order) before their balance is checked,
    so simultaneous payments take turns. The second sees the new balance and gets
    `INVOICE_ALREADY_PAID` or `PAYMENT_EXCEEDS_BALANCE`.
  - The `amount_paid <= total` CHECK is the safety net.
- **Idempotency-Key:**
  - A used key is looked up first: the same request is replayed (`201`,
    `Idempotent-Replayed: true`) even once the invoice is paid, and a different one gets `409`.
  - Otherwise the key is claimed in the payment's transaction with `INSERT … ON CONFLICT DO
    NOTHING`, which waits for a concurrent claim of the same key. A failed payment rolls its claim
    back.
  - Keys last 24 h. "Same request" ignores number formatting and spaces around the reference.
- **Refactor:** member and branch lookups (`BillingLookups`) and the caller's id and scope
  (`BillingCaller`) are shared by invoices and payments. `GET /payments` loads a page's allocations
  in one query (`@BatchSize`), and allocations are listed by invoice number.
- **Tests** (Testcontainers): 54 new or changed.
  - `PaymentTests` (17), `PaymentIdempotencyTests` (7), `PaymentConcurrencyTests` (5; stable over
    3 repeated runs), `PaymentQueryTests` (6), `PaymentTenantIsolationTests` (4).
  - `InvoiceBranchScopeTests` (7), plus the rule cases in `InvoiceCreateTests` and
    `BillingApiTests`.
  - Concurrency: two full payments of one invoice → one 201 and one 422; two payments that
    together overpay → one 422 that shows the remaining balance; one key sent twice at once → one
    payment.
- **Contract notes:** docs/api/billing.md, "Backend notes" items 1–6.
- **Frontend mock changes these rules need** (not made, billing mocks are frontend scope):
  - Archived members on `POST /invoices`.
  - The receptionist scope on `GET /invoices`.
  - Payments: the check order, a UUID key, key expiry, the reference trim in the fingerprint,
    duplicate allocations, field `code`s.

### 2026-12-29 — M4-2 (c): invoice endpoints and the BillingApi bean

Branch `feature/m4-billing-backend`, packages `com.fitora.billing.service` and
`com.fitora.billing.web`.

- **Endpoints** (OWNER, RECEPTIONIST, FINANCE via `@PreAuthorize`; others 403):
  - `GET /invoices`: filters, search, paging and sort.
  - `GET /invoices/{id}`: lines and payments.
  - `POST /invoices`: a service invoice at the `X-Branch-Id` branch.
  - `GET /members/{memberId}/invoices`: `open`, oldest due first.
  - `GET /members/{memberId}/balance`.
- **Error codes:** `VALIDATION_FAILED`, `BRANCH_REQUIRED`, `BRANCH_NOT_FOUND`,
  `INVOICE_NOT_FOUND` and `MEMBER_NOT_FOUND`, as in docs/api/billing.md. A malformed path id gets
  the record's own 404 code.
- **`BillingApi` bean** (`InvoiceService`) for Member 3:
  - `createInvoice` runs in the caller's transaction, so a rolled-back sale leaves no invoice and
    its number is reused.
  - `balance` gives a member's balance.
  - New `findInvoice` → `InvoiceInfo` gives a membership's `balanceDue`, which
    docs/api/memberships.md reads back.
- **Validation:** one validator (`InvoiceRules`) serves both `POST /invoices` and `BillingApi`, and
  reports every field problem at once with the doc's paths (`lines[0].discountValue`). The request
  takes numbers as `BigDecimal`, so quantity `1.5` and price `0.005` are refused instead of being
  rounded or truncated. A total too large for `NUMERIC(12,2)` is a `400`, not a database error.
- **Decisions:**
  - Members and branches are looked up for display: `MemberApi.getSummary` once per member on a
    page, and `BranchApi.findBranches` once per page.
  - `X-Branch-Id` must be a branch of the gym. Whether the caller may act in it is auth's filter's
    job, as in the member module.
  - Item `discountValue`/`taxRate` are kept at scale 2, so a created invoice reads the same as a
    reloaded one.
- **Contract differences:** listed in docs/api/billing.md#backend-notes-and-known-differences.
  - A foreign `X-Branch-Id` gets 403 from auth.
  - PDFs are not served yet.
  - Sorting is by invoice fields only.
  - Search misses archived members.
  - The number's year is the creation year.
  - A few doc gaps were decided rather than invented as errors.
- **Requests added** in docs/contracts.md:
  - `AuditService` is missing (Member 5).
  - A batch member lookup and archived members in search (Member 2).
  - FYI for Member 3: `InvoiceApi` = `BillingApi`, and the source is `PT`, not `PT_PACKAGE`.
- **Tests** (Testcontainers, `BillingApiTestBase`): 40 new.
  - `InvoiceCreateTests`: doc example, numbering, all field errors at once, edges, branch and
    member checks and their order, roles.
  - `InvoiceQueryTests`: detail, overdue on the Colombo date, filters, search, paging and sort,
    invalid parameters, one lookup per member, member invoices, balance, roles.
  - `InvoiceTenantIsolationTests`.
  - `BillingApiTests`: a membership sale, a rollback, validation, `findInvoice` per gym, balance.

### 2026-12-29 — M4-2 (b): billing tables, entities and repositories

Branch `feature/m4-billing-backend`. Migration `V202612291200__billing_init.sql`, packages
`com.fitora.billing.domain` and `com.fitora.billing.repository`.

- **Tables** (all with `tenant_id`, money `NUMERIC(12,2)`, members and branches as ids only):
  `billing_invoice`, `billing_invoice_item`, `billing_payment`, `billing_payment_allocation`,
  `billing_idempotency_key`. No sequence table: numbers come from common's `SequenceService`
  (`tenant_sequences`).
- **Constraints:**
  - Invoice and receipt numbers and idempotency keys are `UNIQUE` per tenant.
  - Amounts are non-negative; payments and allocations are positive.
  - `amount_paid <= total` (an invoice can't be overpaid), and the status agrees with the amounts
    (a 0.00 invoice is `PAID`).
  - Each line's maths is rechecked in SQL with `round(…, 2)`, the same HALF_UP as
    `PricingCalculator`.
  - Composite foreign keys `(tenant_id, …)` keep lines and allocations in their invoice's tenant.
  - A non-cash payment needs a reference.
  - The idempotency row's payment FK is `DEFERRABLE INITIALLY DEFERRED`, because the key is claimed
    before the payment is written in the same transaction.
- **Entities:** `Invoice` (works out its amounts with `PricingCalculator`; `applyPayment`,
  `balanceDue`, `isOverdue`), `InvoiceItem`, `Payment` (`allocate`, `allocatedTotal`),
  `PaymentAllocation`. All extend `TenantScopedEntity`. Ids are assigned by the application, so
  `Invoice` and `Payment` implement `Persistable` and add no version column.
- **Repositories:**
  - `InvoiceRepository`: `findByIdAndTenantId` with lines; `findForUpdate` (`PESSIMISTIC_WRITE`,
    ordered by id, so concurrent payments queue up and can't deadlock); the `balance` aggregate.
  - `PaymentRepository`: `findByIdAndTenantId` with allocations; `findByInvoice` for an invoice's
    payments.
  - `IdempotencyKeyStore`: JDBC, `INSERT … ON CONFLICT DO NOTHING`, 24 h retention.
- **Simultaneous numbers:** `SequenceService.next` locks the tenant's counter row in the caller's
  transaction. A second invoice or payment at the same moment waits, then takes the next number,
  and a rolled-back transaction gives its number back. `UNIQUE (tenant_id, number)` is the safety
  net.
- **Tests** (`BillingSchemaTests`, Testcontainers):
  - The doc invoice round-trips, and only in its tenant.
  - A fully discounted invoice is `PAID`.
  - A partial payment shows on the invoice; the balance aggregate is correct.
  - Each key constraint rejects a bad row.
  - Idempotency keys are claimed once per tenant, reusable after 24 h, and leave nothing when the
    payment is missing.
  - A locked invoice makes a second locker wait and then see the new balance.
  - Two invoices created at the same moment get `…000001` and `…000002`.

### 2026-12-29 — M4-2 (a): billing API and pricing calculator

Branch `feature/m4-billing-backend`, package `com.fitora.billing.api`.

- **`BillingApi`** for the modules that sell things (membership, PT, classes):
  `createInvoice(NewInvoice)` → `CreatedInvoice` (id, number, total) and `balance(memberId)` →
  `MemberBalance`. Interface only; the bean comes with the invoice service in (c).
- **Records and enums:** `NewInvoice`, `NewInvoiceLine`, `CreatedInvoice`, `MemberBalance`,
  `InvoiceSource`, `InvoiceStatus`, `PaymentMethod`, `DiscountType`. Amounts use common's `Money`
  (scale 2, `HALF_UP`); percentages and discount values are `BigDecimal`.
- **`PricingCalculator`** (`PriceLine` → `LineAmounts`, list → `InvoiceTotals`): the maths of
  docs/api/billing.md#invoice-maths, step for step as the frontend's `billing/lib/money.ts`
  (subtotal, then the AMOUNT or PERCENT discount, then tax on the discounted amount, each rounded to
  2 decimals `HALF_UP`; invoice totals are sums of the rounded lines). Input outside the ranges throws
  `IllegalArgumentException`; requests are validated with field errors before it is called.
- **Decision:** the HTTP request/response shapes go in `billing.web.dto` (as in the member module);
  `api` holds only what other modules call.
- **Tests:** `PricingCalculatorTest` repeats every case of `money.test.ts` (doc example 2587.50,
  7.5% of 99.99 → 7.50, 0.10 × 5% → 0.01, tax 0.015 → 0.02, four-line totals 3187.74 with tax
  337.54) plus the range edges and errors.

### 2026-10-28 — M4-1 (e)–(g): payments, reports, member Billing tab

Branch `feature/m4-billing-ui-2`, all in `frontend/src/features/billing` (plus `recharts` in
`frontend/package.json`). Finishes M4-1 on top of (a)–(d).

- **(e) Payments.** Payments list `/app/billing/payments` (search; method, member, date range,
  branch filters in the URL; paging, skeleton, empty and error states) and receipt page
  `/app/billing/payments/:id` (receipt number, date, member, method, reference, amount,
  allocations linking to each invoice, "Download receipt PDF" as a blob through the API client).
  `?download=receipt` (the record-payment toast's link) downloads once after load, then the
  param is removed. Invoice detail now links each receipt. Invoice and payment filters share
  `lib/listFilters.ts`.
- **(f) Reports** under `/app/billing/reports`: outstanding balances (aging 0–30/31–60/61–90/90+
  plus not yet due, paged member rows, CSV export), daily collection (date + branch, totals per
  method, print), revenue (day/month, invoiced vs collected) and payment methods, with Recharts
  bar charts. Daily collection is open to OWNER/RECEPTIONIST/FINANCE; the others to
  OWNER/FINANCE (`access.ts`, per docs/api/billing.md#roles).
- **(g) Member profile Billing tab** (registered from billing's `index.ts`, order 40): balance,
  the member's invoices (paged), Record payment, and New invoice, which opens the service invoice
  form with the member pre-selected (`?memberId=`, looked up via `GET /members/{id}`).
- **Decisions.** Billing's temporary `DataTable`/`NativeSelect` stay until Member 3's shared ones
  merge (`TODO(billing): swap after F8 merges`). Chart colours come from `styles/tokens.ts`:
  brand orange for one series, brand orange + info blue for two (passes the dataviz palette
  validator); every chart has a table of the same numbers. The Billing tab is OWNER-only for now
  because Member 2's profile test pins the receptionist's tab list; Request added in
  `docs/contracts.md`.
- **Tests.** Filters update the `/payments` query; receipt shows allocations; `?download=receipt`
  triggers exactly one download; report totals match the mock responses; the profile tab renders
  balance and invoices. Async queries use the global 10 s timeout in
  `src/test/setup.ts` because lazy routes were timing out under a full parallel `npm test` on
  Windows.

## Decisions

## Problems

## Evidence
