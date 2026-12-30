# Billing & Payment API (Module 7)

Owner: Member 4. Package `com.fitora.billing`. Frontend: `frontend/src/features/billing`
(mocks in `mocks.ts` follow this document; change both in the same PR).

All paths are under `/api/v1`. Tenant comes from the JWT (`tid`); the current branch
from `X-Branch-Id`. A record of another tenant is always **404**.

## Conventions

| Topic    | Rule                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| IDs      | UUID                                                                                                                                                   |
| Money    | JSON number with 2 decimals, LKR. Backend `BigDecimal NUMERIC(12,2)`, `HALF_UP`. (Examples below are Prettier-formatted, so `2500.0` means `2500.00`.) |
| Dates    | Business dates `YYYY-MM-DD` (Asia/Colombo); instants ISO-8601 UTC (`paidAt`, `createdAt`).                                                             |
| Paging   | `page` (zero-based), `size` (default 20), `sort`; response `PageResponse<T>`.                                                                          |
| Errors   | RFC 7807 ProblemDetail with `code` and `fieldErrors[]`. 400 validation, 404 not found, 409 conflict, 422 business rule.                                |
| Numbers  | `INV-2026-000001`, `RCPT-2026-000001` from `SequenceService` (per tenant, per year).                                                                   |
| PDF URLs | `pdfUrl` / `receiptPdfUrl` are paths **relative to `/api/v1`**; fetch them with the bearer token (they are tenant-checked like any other request).     |

### Invoice maths

Per line, rounded to 2 decimals `HALF_UP` at each step:

```
lineSubtotal   = quantity × unitPrice
discountAmount = discountType = AMOUNT  → discountValue                       (0 ≤ value ≤ lineSubtotal)
                 discountType = PERCENT → lineSubtotal × discountValue / 100  (0 ≤ value ≤ 100)
taxable        = lineSubtotal − discountAmount
lineTax        = taxable × taxRate / 100        (tax is on the discounted amount)
lineTotal      = taxable + lineTax
```

`discountType` is `AMOUNT` or `PERCENT` per line, the same model as the shared
pricing calculator (M4-2). Callers with their own limits (e.g. a membership plan's
`maxDiscountPercent`) check them before creating the invoice; billing only checks the
ranges above. A line without a discount sends `discountType: "AMOUNT", discountValue: 0`.

Invoice: `subtotal = Σ lineSubtotal`, `discountTotal = Σ discountAmount`, `taxTotal = Σ lineTax`,
`total = subtotal − discountTotal + taxTotal`, `balanceDue = total − amountPaid`.

Status: `ISSUED` (nothing paid), `PARTIALLY_PAID` (0 < amountPaid < total), `PAID` (balanceDue = 0).
`overdue` is true when `balanceDue > 0` and `dueDate` is before today (Asia/Colombo).

### Roles

| Endpoint group                                 | Roles                        |
| ---------------------------------------------- | ---------------------------- |
| Invoices (read, create service invoice)        | OWNER, RECEPTIONIST, FINANCE |
| Payments (read, record)                        | OWNER, RECEPTIONIST, FINANCE |
| Report: daily collection                       | OWNER, RECEPTIONIST, FINANCE |
| Reports: revenue, outstanding, payment methods | OWNER, FINANCE               |
| `/me/invoices`                                 | MEMBER                       |

Other roles get **403**. The backend checks the roles on every endpoint (`@PreAuthorize`).

**Branch scope.** A `RECEPTIONIST` lists the invoices (`GET /invoices`) of their assigned
branches only (the `branchIds` of their access token). A member's invoices and balance
(`/members/{memberId}/…`), and invoice detail, still cover every branch. OWNER and FINANCE see
every branch.

## Types

```ts
type InvoiceStatus = "ISSUED" | "PARTIALLY_PAID" | "PAID";
type InvoiceSource = "MEMBERSHIP" | "PT" | "CLASS" | "SERVICE";
type PaymentMethod = "CASH" | "CARD" | "BANK_TRANSFER" | "ONLINE";
type DiscountType = "AMOUNT" | "PERCENT";

interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

interface InvoiceSummary {
  id: UUID;
  number: string;
  status: InvoiceStatus;
  source: InvoiceSource;
  member: MemberRef;
  branchId: UUID;
  branchName: string;
  issueDate: string;
  dueDate: string;
  total: number;
  amountPaid: number;
  balanceDue: number;
  overdue: boolean;
}

interface InvoiceItem {
  id: UUID;
  description: string;
  quantity: number;
  unitPrice: number;
  discountType: DiscountType;
  discountValue: number; // LKR amount or percent
  discountAmount: number; // resolved LKR amount
  taxRate: number; // percent, e.g. 15
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

interface InvoicePaymentRef {
  paymentId: UUID;
  number: string;
  method: PaymentMethod;
  paidAt: string;
  amount: number; // amount allocated to THIS invoice
}

interface Invoice extends InvoiceSummary {
  items: InvoiceItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  notes: string | null;
  payments: InvoicePaymentRef[];
  pdfUrl: string; // "/invoices/{id}/pdf"
  createdAt: string;
}

interface PaymentAllocation {
  invoiceId: UUID;
  invoiceNumber: string;
  amount: number;
}

interface Payment {
  id: UUID;
  number: string;
  member: MemberRef;
  branchId: UUID;
  branchName: string;
  method: PaymentMethod;
  reference: string | null;
  amount: number;
  paidAt: string;
  allocations: PaymentAllocation[];
  receiptPdfUrl: string; // "/payments/{id}/receipt.pdf"
}

interface MemberBalance {
  memberId: UUID;
  outstanding: number;
  overdueAmount: number;
  openInvoiceCount: number;
  oldestDueDate: string | null;
}
```

## Invoices

### `GET /invoices`

Query: `search` (invoice number or member name/number), `status`, `source`, `memberId`,
`from`, `to` (issue date, inclusive), `branchId`, `page`, `size`, `sort` (default `issueDate,desc`).

Without `branchId` the list covers every branch of the tenant, or for a `RECEPTIONIST` every
branch assigned to them (none assigned → an empty page). A `branchId` that is not one of the
tenant's branches → 404 `BRANCH_NOT_FOUND`. A receptionist's `branchId` that is a branch of the
tenant but not one of theirs → `403 FORBIDDEN`.

`200` → `PageResponse<InvoiceSummary>`

```json
{
  "content": [
    {
      "id": "…",
      "number": "INV-2026-000004",
      "status": "PARTIALLY_PAID",
      "source": "MEMBERSHIP",
      "member": {
        "id": "…",
        "memberNumber": "MEM-000012",
        "fullName": "Nimal Perera"
      },
      "branchId": "…",
      "branchName": "Colombo",
      "issueDate": "2026-10-01",
      "dueDate": "2026-10-15",
      "total": 15000.0,
      "amountPaid": 5000.0,
      "balanceDue": 10000.0,
      "overdue": true
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1
}
```

### `GET /invoices/{id}`

`200` → `Invoice`. `404 INVOICE_NOT_FOUND` (also for another tenant's invoice).

```json
{
  "id": "…",
  "number": "INV-2026-000007",
  "status": "ISSUED",
  "source": "SERVICE",
  "member": {
    "id": "…",
    "memberNumber": "MEM-000003",
    "fullName": "Kasun Silva"
  },
  "branchId": "…",
  "branchName": "Colombo",
  "issueDate": "2026-10-18",
  "dueDate": "2026-11-01",
  "items": [
    {
      "id": "…",
      "description": "Locker rental (Oct)",
      "quantity": 1,
      "unitPrice": 2500.0,
      "discountType": "PERCENT",
      "discountValue": 10,
      "discountAmount": 250.0,
      "taxRate": 15,
      "lineSubtotal": 2500.0,
      "lineTax": 337.5,
      "lineTotal": 2587.5
    }
  ],
  "subtotal": 2500.0,
  "discountTotal": 250.0,
  "taxTotal": 337.5,
  "total": 2587.5,
  "amountPaid": 0.0,
  "balanceDue": 2587.5,
  "overdue": false,
  "notes": null,
  "payments": [],
  "pdfUrl": "/invoices/…/pdf",
  "createdAt": "2026-10-18T04:30:00Z"
}
```

### `GET /invoices/{id}/pdf`

`200 application/pdf` (`Content-Disposition: attachment; filename="INV-2026-000007.pdf"`). `404 INVOICE_NOT_FOUND`.

### `GET /members/{memberId}/invoices`

Query: `open=true` (only `ISSUED` and `PARTIALLY_PAID`), `page`, `size`.
Sorted by `dueDate,asc` (oldest first, the order payments are allocated in).
`200` → `PageResponse<InvoiceSummary>`. `404 MEMBER_NOT_FOUND`.

### `GET /members/{memberId}/balance`

`200` → `MemberBalance`. `404 MEMBER_NOT_FOUND`.

```json
{
  "memberId": "…",
  "outstanding": 12587.5,
  "overdueAmount": 10000.0,
  "openInvoiceCount": 2,
  "oldestDueDate": "2026-10-15"
}
```

### `POST /invoices` — service invoice

For ad-hoc services (locker, towel, merchandise…); membership, PT and class invoices are
created by their modules through the billing API. Branch = `X-Branch-Id`.

```json
{
  "memberId": "…",
  "issueDate": "2026-10-18",
  "dueDate": "2026-11-01",
  "notes": "Paid at desk",
  "lines": [
    {
      "description": "Locker rental (Oct)",
      "quantity": 1,
      "unitPrice": 2500.0,
      "discountType": "PERCENT",
      "discountValue": 10,
      "taxRate": 15
    },
    {
      "description": "Towel",
      "quantity": 2,
      "unitPrice": 300.0,
      "discountType": "AMOUNT",
      "discountValue": 0,
      "taxRate": 0
    }
  ]
}
```

Validation (`400 VALIDATION_FAILED`, `fieldErrors` use paths such as `lines[0].discountValue`):

| Field                    | Rule                                                                |
| ------------------------ | ------------------------------------------------------------------- |
| `memberId`               | required                                                            |
| `issueDate`, `dueDate`   | required; `dueDate ≥ issueDate`                                     |
| `lines`                  | 1–50 lines                                                          |
| `lines[i].description`   | required, ≤ 200 chars                                               |
| `lines[i].quantity`      | integer ≥ 1                                                         |
| `lines[i].unitPrice`     | > 0, 2 decimals                                                     |
| `lines[i].discountType`  | required, `AMOUNT` or `PERCENT`                                     |
| `lines[i].discountValue` | ≥ 0, 2 decimals; `AMOUNT`: ≤ quantity × unitPrice; `PERCENT`: ≤ 100 |
| `lines[i].taxRate`       | 0–100, 2 decimals                                                   |
| `notes`                  | ≤ 500 chars                                                         |

`201` → `Invoice` (`source: "SERVICE"`). `404 MEMBER_NOT_FOUND`. Missing or foreign `X-Branch-Id` → `400 BRANCH_REQUIRED`.
No new invoices for an archived member → `422 MEMBER_ARCHIVED`, or for a member whose data was
erased → `422 MEMBER_ERASED` (the member module's codes). Their existing invoices can still be
paid. Checked in this order: fields (400), branch (400), member (404, then 422).
Audited: `INVOICE_CREATED`.

## Payments

### `POST /payments`

Header **`Idempotency-Key: <uuid>`** (required). The client creates one key per payment
attempt (one per opening of the record-payment dialog) and reuses it on every retry.

```json
{
  "memberId": "…",
  "method": "CARD",
  "amount": 7500.0,
  "reference": "AUTH 448812",
  "allocations": [
    { "invoiceId": "…", "amount": 5000.0 },
    { "invoiceId": "…", "amount": 2500.0 }
  ]
}
```

| Rule                                                                                  | Error                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Missing `Idempotency-Key`, or not a UUID                                              | `400 IDEMPOTENCY_KEY_REQUIRED`                   |
| `amount > 0`, 2 decimals                                                              | `400 VALIDATION_FAILED` (`amount`)               |
| `method` one of the 4 methods                                                         | `400 VALIDATION_FAILED` (`method`)               |
| `reference` required for CARD, BANK_TRANSFER, ONLINE (≤ 100 chars); optional for CASH | `400 VALIDATION_FAILED` (`reference`)            |
| `allocations` 1–50, each `amount > 0` (2 decimals), each invoice at most once         | `400 VALIDATION_FAILED` (`allocations[i].…`)     |
| Σ allocations = `amount`                                                              | `422 ALLOCATION_MISMATCH`                        |
| Every invoice belongs to `memberId`                                                   | `422 INVOICE_MEMBER_MISMATCH`                    |
| Invoice already `PAID`                                                                | `422 INVOICE_ALREADY_PAID`                       |
| Allocation > invoice `balanceDue`                                                     | `422 PAYMENT_EXCEEDS_BALANCE`                    |
| Unknown member / invoice                                                              | `404 MEMBER_NOT_FOUND` / `404 INVOICE_NOT_FOUND` |
| Missing or foreign `X-Branch-Id` (the payment is taken at the current branch)         | `400 BRANCH_REQUIRED`                            |

Checked in this order:
1. the key
2. a stored use of the key (replay or `409`, below)
3. all field errors at once
4. the branch
5. Σ allocations (`ALLOCATION_MISMATCH`)
6. the member
7. each allocation in request order: invoice found, same member, not paid, within `balanceDue`

The 422s about an invoice also carry `invoiceId`, and `PAYMENT_EXCEEDS_BALANCE` carries
`balanceDue`. An archived or erased member's existing invoices can be paid.

`201` → `Payment`. Invoices' `amountPaid`, `balanceDue` and `status` are updated in the same transaction.
Audited: `PAYMENT_RECORDED`.

**Simultaneous payments.** Payments of the same invoice take turns: the invoice row is locked
until the payment commits. The next payment then sees the new balance, so an invoice is never paid
more than its total. The second of two full payments gets `INVOICE_ALREADY_PAID`.

**Idempotency.** Keys are stored per tenant for 24 h, only once a payment succeeds
(a request that fails with 4xx/5xx does not use up the key, so the client can fix and retry with it).

- Same key, same body → the stored response is returned again (`201`, same `Payment`,
  header `Idempotent-Replayed: true`). Nothing is applied twice, even when the invoice is paid by
  now.
- Same key, different body → `409 IDEMPOTENCY_KEY_CONFLICT`.
- "Same body" means the same payment: `7500` and `7500.00` are equal, and spaces around
  `reference` don't count.
- Two requests with one key at the same moment record one payment. The second waits for the first
  and is then replayed, or gets `409` if its body differs.

### `GET /payments`

Query: `search` (receipt number, member name/number, reference), `method`, `memberId`,
`from`, `to` (business date of `paidAt` in Asia/Colombo), `branchId`, `page`, `size`,
`sort` (default `paidAt,desc`; also `number`, `amount`). `200` → `PageResponse<Payment>`.
A `branchId` that is not one of the tenant's branches → 404 `BRANCH_NOT_FOUND`. Every branch
for every allowed role, receptionists included.

### `GET /payments/{id}`

`200` → `Payment`. `404 PAYMENT_NOT_FOUND`.

```json
{
  "id": "…",
  "number": "RCPT-2026-000003",
  "member": {
    "id": "…",
    "memberNumber": "MEM-000012",
    "fullName": "Nimal Perera"
  },
  "branchId": "…",
  "branchName": "Colombo",
  "method": "CASH",
  "reference": null,
  "amount": 5000.0,
  "paidAt": "2026-10-05T05:12:00Z",
  "allocations": [
    { "invoiceId": "…", "invoiceNumber": "INV-2026-000004", "amount": 5000.0 }
  ],
  "receiptPdfUrl": "/payments/…/receipt.pdf"
}
```

### `GET /payments/{id}/receipt.pdf`

`200 application/pdf` (`filename="RCPT-2026-000003.pdf"`). `404 PAYMENT_NOT_FOUND`.

## Member self-service

`memberId` comes from `CurrentUser`; only the member's own invoices are visible.

| Endpoint                     | Response                                                      |
| ---------------------------- | ------------------------------------------------------------- |
| `GET /me/invoices?page&size` | `PageResponse<InvoiceSummary>` (sorted `issueDate,desc`)      |
| `GET /me/invoices/{id}`      | `Invoice`; another member's invoice → `404 INVOICE_NOT_FOUND` |
| `GET /me/invoices/{id}/pdf`  | `application/pdf`                                             |

## Reports

All under `/billing/reports`. `branchId` is optional (omitted = every branch of the tenant;
foreign branch → `404 BRANCH_NOT_FOUND`). Dates are business dates (Asia/Colombo).

### `GET /billing/reports/daily-collection?date&branchId`

`date` defaults to today. Every method appears in `byMethod`, with zeros when unused.

```json
{
  "date": "2026-10-19",
  "branchId": "…",
  "branchName": "Colombo",
  "byMethod": [
    { "method": "CASH", "count": 3, "amount": 14500.0 },
    { "method": "CARD", "count": 1, "amount": 7500.0 },
    { "method": "BANK_TRANSFER", "count": 0, "amount": 0.0 },
    { "method": "ONLINE", "count": 1, "amount": 3000.0 }
  ],
  "paymentCount": 5,
  "grandTotal": 25000.0,
  "payments": [/* Payment[], paidAt asc */]
}
```

### `GET /billing/reports/revenue?from&to&groupBy&branchId`

`from`, `to` required (≤ 366 days, else `400 VALIDATION_FAILED`); `groupBy` `DAY` (default) or `MONTH`.
`invoiced` = Σ invoice totals by issue date; `collected` = Σ payments by paid date.
Every period in the range is present (zeros included). `period` is `YYYY-MM-DD` or `YYYY-MM`.

```json
{
  "from": "2026-10-01",
  "to": "2026-10-31",
  "groupBy": "DAY",
  "points": [
    { "period": "2026-10-01", "invoiced": 30000.0, "collected": 12000.0 }
  ],
  "totals": { "invoiced": 30000.0, "collected": 12000.0 }
}
```

### `GET /billing/reports/outstanding?asOf&branchId&page&size`

`asOf` defaults to today. Each open invoice's `balanceDue` goes into one bucket by
`daysPastDue = asOf − dueDate` (in days):

| Bucket       | `daysPastDue` | Meaning                                                                          |
| ------------ | ------------- | -------------------------------------------------------------------------------- |
| `notYetDue`  | < 0           | Due date is after `asOf`. Owed but not late; shown apart from the aging buckets. |
| `days0to30`  | 0–30          | Due today up to 30 days late (M4-3 bucket 0–30).                                 |
| `days31to60` | 31–60         |                                                                                  |
| `days61to90` | 61–90         |                                                                                  |
| `days90plus` | > 90          |                                                                                  |

`total` is the sum of all five, i.e. everything owed. Rows are one per member with a
balance, sorted by `total` desc.

```json
{
  "asOf": "2026-10-19",
  "buckets": {
    "notYetDue": 2587.5,
    "days0to30": 10000.0,
    "days31to60": 0.0,
    "days61to90": 4500.0,
    "days90plus": 0.0,
    "total": 17087.5
  },
  "rows": {
    "content": [
      {
        "member": {
          "id": "…",
          "memberNumber": "MEM-000012",
          "fullName": "Nimal Perera"
        },
        "openInvoiceCount": 1,
        "oldestDueDate": "2026-10-15",
        "buckets": {
          "notYetDue": 0.0,
          "days0to30": 10000.0,
          "days31to60": 0.0,
          "days61to90": 0.0,
          "days90plus": 0.0,
          "total": 10000.0
        }
      }
    ],
    "page": 0,
    "size": 20,
    "totalElements": 1,
    "totalPages": 1
  }
}
```

### `GET /billing/reports/outstanding.csv?asOf&branchId`

`200 text/csv` (`filename="outstanding-2026-10-19.csv"`), all rows, header:
`member_number,member_name,open_invoices,oldest_due_date,not_yet_due,days_0_30,days_31_60,days_61_90,days_90_plus,total`.

### `GET /billing/reports/payment-methods?from&to&branchId`

`from`, `to` required. `share` is the ratio of `amount` to `total` (0–1, 4 decimals). Every method present.

```json
{
  "from": "2026-10-01",
  "to": "2026-10-31",
  "methods": [
    { "method": "CASH", "count": 12, "amount": 54000.0, "share": 0.6 },
    { "method": "CARD", "count": 4, "amount": 27000.0, "share": 0.3 },
    { "method": "BANK_TRANSFER", "count": 1, "amount": 9000.0, "share": 0.1 },
    { "method": "ONLINE", "count": 0, "amount": 0.0, "share": 0 }
  ],
  "total": 90000.0
}
```

## Module API (`BillingApi`)

For modules that sell things (membership, PT, classes). Package `com.fitora.billing.api`; never
call billing's HTTP endpoints from the backend. Everything works on the current tenant. There is
no role check inside: the calling endpoint has its own.

| Method                                     | Does                                                                                                                                                                                                 |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CreatedInvoice createInvoice(NewInvoice)` | Issues an invoice **in the caller's transaction** (a rollback removes it and gives its number back). Same rules and [maths](#invoice-maths) as `POST /invoices`; any `source`, with your `sourceId`. |
| `MemberBalance balance(UUID memberId)`     | As `GET /members/{memberId}/balance`.                                                                                                                                                                |
| `Optional<InvoiceInfo> findInvoice(UUID)`  | `id`, `number`, `status`, `total`, `amountPaid`, `balanceDue`; empty for an unknown or another tenant's id. E.g. a membership's `balanceDue`.                                                         |

`NewInvoice(memberId, branchId, source, sourceId, issueDate, dueDate, notes, lines)`;
`NewInvoiceLine(description, quantity, unitPrice, discountType, discountValue, taxRate)`, with
`unitPrice` as `Money` and the rest as in the [`POST /invoices` table](#post-invoices--service-invoice).

Errors are `com.fitora.common.api.ApiException`:
- `400 VALIDATION_FAILED`, with every problem in `fieldErrors` (`source`, `lines[0].discountValue`, …).
- `400 BRANCH_REQUIRED`, when `branchId` is missing or not a branch of the tenant.
- `404 MEMBER_NOT_FOUND`.
- `422 MEMBER_ARCHIVED` / `422 MEMBER_ERASED`: an archived or erased member gets no new invoice.

## Backend notes and known differences

Where the backend (M4-2) does not or cannot match this document exactly:

1. **Foreign `X-Branch-Id` → `403 FORBIDDEN`, not `400 BRANCH_REQUIRED`.** This applies with a
   real access token to a branch the user may not act in: another gym's, unassigned, or malformed.
   Auth's filter answers `403` before billing runs (see the 2026-12-24 Requests row in
   `contracts.md`). Billing answers `400 BRANCH_REQUIRED` when the header is missing, or is not a
   branch of the gym.
2. **`pdfUrl` and `receiptPdfUrl` are returned, but the PDFs are not served yet.** Fetching them
   gives `404`.
3. **`sort` accepts the record's own fields only.** Invoices: `issueDate` (default, desc),
   `dueDate`, `number`, `total` and `status`. Payments: `paidAt` (default, desc), `number` and
   `amount`. Each takes `,asc`/`,desc`. Members are stored as ids, so lists can't sort by member
   name. Anything else → `400 VALIDATION_FAILED` (`sort`). `size` is 1–100.
4. **`search` by member name or number goes through the member module**, which leaves archived
   and erased members out and returns at most 50 members. Their invoices are still found by
   invoice number, `memberId` or the member's own invoice list.
5. **The year in `INV-…`/`RCPT-…` is the year the number is taken** (`SequenceService`), not the
   year of `issueDate`.
6. **Choices where this document says nothing:**
   - `from` after `to` gives an empty list.
   - A malformed `{id}` / `{memberId}` in a path is the record's `404` code.
   - An `Idempotency-Key` that is not a UUID is `IDEMPOTENCY_KEY_REQUIRED`.
   - Repeating an invoice in `allocations` is a `400`.
   - A replayed payment is rebuilt from the stored records. It is the same `Payment` as the first
     response while payments can't be changed (no refunds or reversals yet).
   - `GET /payments` is not narrowed to a receptionist's branches. Only `GET /invoices` is.

## Consumed from other modules

| What                                                                                               | From                | Status                                                                          |
| -------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------- |
| `GET /members?search&size` → `PageResponse<MemberRef>` (member picker on the service invoice form) | Module 4 (Member 2) | Requested in `docs/contracts.md`; stubbed in `billing/mocks.ts` until it lands. |
| `MemberApi.getSummary` (member refs, `MEMBER_NOT_FOUND`) and `searchForPicker` (search)            | Module 4 (Member 2) | Used by the backend. A batch lookup and archived members in search are requested in `docs/contracts.md`. |
| `BranchApi.isBranchOfCurrentTenant`, `findBranches` (`X-Branch-Id`, `branchId`, branch names)      | Module 1 (Member 1) | Used by the backend.                                                            |
| `SequenceService` (`INV-`, `RCPT-` numbers)                                                        | Common (Member 5)   | Used by the backend.                                                            |
| `AuditService` (`INVOICE_CREATED`, `PAYMENT_RECORDED`)                                             | Common (Member 5)   | Missing; `TODO(F6)` in billing until it lands. Requested in `docs/contracts.md`. |
