-- Module 7, Billing: invoices, their lines, payments, how payments are split over invoices, and
-- the Idempotency-Key of each recorded payment (docs/api/billing.md). Every table carries
-- tenant_id, and every query filters by it. Branches and members belong to other modules:
-- branch_id and member_id are checked through BranchApi / MemberApi, not with foreign keys, and no
-- names or numbers are copied. Ids are assigned by the application.
--
-- Money is NUMERIC(12,2) (LKR), rounded HALF_UP by the application. Invoice and receipt numbers
-- come from SequenceService (tenant_sequences); UNIQUE (tenant_id, number) is the safety net.

CREATE TABLE billing_invoice (
    id              UUID PRIMARY KEY,
    tenant_id       UUID           NOT NULL,
    -- INV-2026-000001
    number          VARCHAR(20)    NOT NULL,
    branch_id       UUID           NOT NULL,
    member_id       UUID           NOT NULL,
    source          VARCHAR(12)    NOT NULL,
    -- The selling module's record, e.g. the membership; null for SERVICE invoices.
    source_id       UUID,
    status          VARCHAR(16)    NOT NULL,
    issue_date      DATE           NOT NULL,
    due_date        DATE           NOT NULL,
    subtotal        NUMERIC(12, 2) NOT NULL,
    discount_total  NUMERIC(12, 2) NOT NULL,
    tax_total       NUMERIC(12, 2) NOT NULL,
    total           NUMERIC(12, 2) NOT NULL,
    -- Raised by each payment under a row lock (SELECT ... FOR UPDATE).
    amount_paid     NUMERIC(12, 2) NOT NULL,
    notes           VARCHAR(500),
    -- Staff user; null when another module creates the invoice outside a request.
    created_by      UUID,
    created_at      TIMESTAMPTZ    NOT NULL,
    CONSTRAINT uq_billing_invoice_number UNIQUE (tenant_id, number),
    -- Target of the composite foreign keys, so lines and allocations stay in the same tenant.
    CONSTRAINT uq_billing_invoice_tenant_id UNIQUE (tenant_id, id),
    CONSTRAINT ck_billing_invoice_amounts CHECK (subtotal >= 0 AND discount_total >= 0
        AND tax_total >= 0 AND total >= 0 AND amount_paid >= 0),
    CONSTRAINT ck_billing_invoice_discount CHECK (discount_total <= subtotal),
    CONSTRAINT ck_billing_invoice_total CHECK (total = subtotal - discount_total + tax_total),
    -- Never paid more than the total.
    CONSTRAINT ck_billing_invoice_not_overpaid CHECK (amount_paid <= total),
    CONSTRAINT ck_billing_invoice_dates CHECK (due_date >= issue_date),
    CONSTRAINT ck_billing_invoice_source
        CHECK (source IN ('MEMBERSHIP', 'PT', 'CLASS', 'SERVICE')),
    CONSTRAINT ck_billing_invoice_status CHECK (status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID')),
    -- The status follows from the amounts; a 0.00 invoice is PAID (balanceDue = 0).
    CONSTRAINT ck_billing_invoice_status_amounts CHECK (
        (status = 'ISSUED' AND amount_paid = 0 AND total > 0)
        OR (status = 'PARTIALLY_PAID' AND amount_paid > 0 AND amount_paid < total)
        OR (status = 'PAID' AND amount_paid = total))
);

-- A member's invoices and balance, oldest due first (the order payments are allocated in).
CREATE INDEX ix_billing_invoice_member_due ON billing_invoice (tenant_id, member_id, due_date);
-- The invoice list: default sort and the issue date filter.
CREATE INDEX ix_billing_invoice_issue ON billing_invoice (tenant_id, issue_date);
-- The invoice list of one branch.
CREATE INDEX ix_billing_invoice_branch_issue
    ON billing_invoice (tenant_id, branch_id, issue_date);

CREATE TABLE billing_invoice_item (
    id               UUID PRIMARY KEY,
    tenant_id        UUID           NOT NULL,
    invoice_id       UUID           NOT NULL,
    -- 1-based position on the invoice.
    line_no          SMALLINT       NOT NULL,
    description      VARCHAR(200)   NOT NULL,
    quantity         INT            NOT NULL,
    unit_price       NUMERIC(12, 2) NOT NULL,
    discount_type    VARCHAR(8)     NOT NULL,
    -- An LKR amount (AMOUNT) or a percentage (PERCENT).
    discount_value   NUMERIC(12, 2) NOT NULL,
    -- The resolved LKR discount.
    discount_amount  NUMERIC(12, 2) NOT NULL,
    -- Percent, e.g. 15.00.
    tax_rate         NUMERIC(5, 2)  NOT NULL,
    line_subtotal    NUMERIC(12, 2) NOT NULL,
    line_tax         NUMERIC(12, 2) NOT NULL,
    line_total       NUMERIC(12, 2) NOT NULL,
    CONSTRAINT fk_billing_invoice_item_invoice FOREIGN KEY (tenant_id, invoice_id)
        REFERENCES billing_invoice (tenant_id, id) ON DELETE CASCADE,
    -- Also the index for loading an invoice's lines.
    CONSTRAINT uq_billing_invoice_item_line UNIQUE (invoice_id, line_no),
    CONSTRAINT ck_billing_invoice_item_line_no CHECK (line_no BETWEEN 1 AND 50),
    CONSTRAINT ck_billing_invoice_item_quantity CHECK (quantity >= 1),
    CONSTRAINT ck_billing_invoice_item_unit_price CHECK (unit_price > 0),
    CONSTRAINT ck_billing_invoice_item_tax_rate CHECK (tax_rate BETWEEN 0 AND 100),
    CONSTRAINT ck_billing_invoice_item_discount_type
        CHECK (discount_type IN ('AMOUNT', 'PERCENT')),
    CONSTRAINT ck_billing_invoice_item_discount_value CHECK (
        (discount_type = 'PERCENT' AND discount_value BETWEEN 0 AND 100)
        OR (discount_type = 'AMOUNT' AND discount_value = discount_amount)),
    -- docs/api/billing.md#invoice-maths. round() takes halves away from zero, which is HALF_UP for
    -- these non-negative amounts, as in PricingCalculator.
    CONSTRAINT ck_billing_invoice_item_maths CHECK (
        line_subtotal = quantity * unit_price
        AND discount_amount >= 0 AND discount_amount <= line_subtotal
        AND (discount_type = 'AMOUNT'
            OR discount_amount = round(line_subtotal * discount_value / 100, 2))
        AND line_tax = round((line_subtotal - discount_amount) * tax_rate / 100, 2)
        AND line_total = line_subtotal - discount_amount + line_tax)
);

CREATE TABLE billing_payment (
    id          UUID PRIMARY KEY,
    tenant_id   UUID           NOT NULL,
    -- RCPT-2026-000001
    number      VARCHAR(20)    NOT NULL,
    -- The X-Branch-Id the payment was taken at.
    branch_id   UUID           NOT NULL,
    member_id   UUID           NOT NULL,
    method      VARCHAR(16)    NOT NULL,
    reference   VARCHAR(100),
    amount      NUMERIC(12, 2) NOT NULL,
    paid_at     TIMESTAMPTZ    NOT NULL,
    -- Staff user who recorded it.
    created_by  UUID,
    CONSTRAINT uq_billing_payment_number UNIQUE (tenant_id, number),
    CONSTRAINT uq_billing_payment_tenant_id UNIQUE (tenant_id, id),
    CONSTRAINT ck_billing_payment_amount CHECK (amount > 0),
    CONSTRAINT ck_billing_payment_method
        CHECK (method IN ('CASH', 'CARD', 'BANK_TRANSFER', 'ONLINE')),
    CONSTRAINT ck_billing_payment_reference
        CHECK (method = 'CASH' OR (reference IS NOT NULL AND btrim(reference) <> ''))
);

-- Payments by date (list, daily collection), by member and by branch.
CREATE INDEX ix_billing_payment_paid ON billing_payment (tenant_id, paid_at);
CREATE INDEX ix_billing_payment_member_paid ON billing_payment (tenant_id, member_id, paid_at);
CREATE INDEX ix_billing_payment_branch_paid ON billing_payment (tenant_id, branch_id, paid_at);

-- How much of a payment went to each invoice. The sum per payment equals the payment's amount
-- (checked by the service: a CHECK cannot sum rows).
CREATE TABLE billing_payment_allocation (
    id          UUID PRIMARY KEY,
    tenant_id   UUID           NOT NULL,
    payment_id  UUID           NOT NULL,
    invoice_id  UUID           NOT NULL,
    amount      NUMERIC(12, 2) NOT NULL,
    CONSTRAINT fk_billing_allocation_payment FOREIGN KEY (tenant_id, payment_id)
        REFERENCES billing_payment (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_billing_allocation_invoice FOREIGN KEY (tenant_id, invoice_id)
        REFERENCES billing_invoice (tenant_id, id),
    CONSTRAINT uq_billing_allocation_payment_invoice UNIQUE (payment_id, invoice_id),
    CONSTRAINT ck_billing_allocation_amount CHECK (amount > 0)
);

-- An invoice's payments.
CREATE INDEX ix_billing_allocation_invoice ON billing_payment_allocation (tenant_id, invoice_id);

-- The Idempotency-Key of each recorded payment, kept for 24 hours from created_at. The row is
-- claimed first (INSERT ... ON CONFLICT DO NOTHING, which waits for a concurrent claim of the same
-- key), in the transaction that then writes the payment, so a failed request leaves no key behind.
CREATE TABLE billing_idempotency_key (
    id               UUID PRIMARY KEY,
    tenant_id        UUID        NOT NULL,
    idempotency_key  UUID        NOT NULL,
    -- SHA-256 (hex) of the normalised request body.
    request_hash     CHAR(64)    NOT NULL,
    payment_id       UUID        NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_billing_idempotency_key UNIQUE (tenant_id, idempotency_key),
    -- The payment is written after the claim, in the same transaction: checked at commit.
    CONSTRAINT fk_billing_idempotency_payment FOREIGN KEY (tenant_id, payment_id)
        REFERENCES billing_payment (tenant_id, id) ON DELETE CASCADE
        DEFERRABLE INITIALLY DEFERRED
);
