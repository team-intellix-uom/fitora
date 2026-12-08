import {
  clearPaymentFilters,
  hasActivePaymentFilters,
  PAYMENT_PAGE_SIZE,
  toPaymentListParams,
  withPaymentFilters,
} from './paymentFilters';

const sp = (init: string) => new URLSearchParams(init);

describe('payment filters', () => {
  it('maps the URL to GET /payments params', () => {
    expect(
      toPaymentListParams(
        sp(
          'search=%20rcpt%20&method=CARD&memberId=m1&memberName=Nimal&from=2026-10-01&to=2026-10-31&branchId=b1&page=1',
        ),
      ),
    ).toEqual({
      page: 1,
      size: PAYMENT_PAGE_SIZE,
      search: 'rcpt',
      method: 'CARD',
      memberId: 'm1',
      from: '2026-10-01',
      to: '2026-10-31',
      branchId: 'b1',
    });
  });

  it('never sends memberName and drops unknown values', () => {
    expect(toPaymentListParams(sp('memberName=Nimal&method=CHEQUE&to=31/10&page=x'))).toEqual({
      page: 0,
      size: PAYMENT_PAGE_SIZE,
    });
  });

  it('resets the page when a filter changes', () => {
    expect(withPaymentFilters(sp('method=CASH&page=2'), { method: 'CARD' }).toString()).toBe(
      'method=CARD',
    );
  });

  it('knows when filters are active and clears them all', () => {
    expect(hasActivePaymentFilters(sp('page=1'))).toBe(false);
    expect(hasActivePaymentFilters(sp('method=CASH'))).toBe(true);
    expect(clearPaymentFilters(sp('method=CASH&memberId=m&page=2')).toString()).toBe('');
  });
});
