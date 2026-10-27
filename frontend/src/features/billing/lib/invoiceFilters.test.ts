import {
  clearFilters,
  hasActiveFilters,
  INVOICE_PAGE_SIZE,
  toInvoiceListParams,
  withFilters,
  withPage,
} from './invoiceFilters';

const sp = (init: string) => new URLSearchParams(init);

describe('invoice filters', () => {
  it('maps the URL to GET /invoices params', () => {
    expect(
      toInvoiceListParams(
        sp(
          'search=%20nimal%20&status=PAID&source=PT&memberId=m1&memberName=Nimal&from=2026-10-01&to=2026-10-31&branchId=b1&page=2',
        ),
      ),
    ).toEqual({
      page: 2,
      size: INVOICE_PAGE_SIZE,
      search: 'nimal',
      status: 'PAID',
      source: 'PT',
      memberId: 'm1',
      from: '2026-10-01',
      to: '2026-10-31',
      branchId: 'b1',
    });
  });

  it('never sends memberName and drops unknown values', () => {
    expect(
      toInvoiceListParams(sp('memberName=Nimal&status=LOST&source=x&from=01/10/2026&page=-1')),
    ).toEqual({ page: 0, size: INVOICE_PAGE_SIZE });
  });

  it('resets the page when a filter changes and clears empty values', () => {
    const next = withFilters(sp('status=PAID&search=x&page=3'), { status: 'ISSUED', search: '' });
    expect(next.toString()).toBe('status=ISSUED');
  });

  it('sets and clears the page', () => {
    expect(withPage(sp('status=PAID'), 1).toString()).toBe('status=PAID&page=1');
    expect(withPage(sp('page=1'), 0).toString()).toBe('');
  });

  it('knows when filters are active and clears them all', () => {
    expect(hasActiveFilters(sp('page=2'))).toBe(false);
    expect(hasActiveFilters(sp('from=2026-10-01'))).toBe(true);
    expect(clearFilters(sp('status=PAID&memberId=m&memberName=N&page=2')).toString()).toBe('');
  });
});
