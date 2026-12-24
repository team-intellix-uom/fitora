import { screen, within } from '@testing-library/react';

import { formatLKR } from '@/lib/utils/format';
import { renderWithProviders } from '@/test/render';

import { colomboToday, formatDateLine } from '../dates';

import { ReportPage, type ReportColumn } from './ReportPage';

interface Row {
  date: string;
  member: string;
  amount: number;
}

const ROWS: Row[] = [
  { date: '2026-12-01', member: 'Perera, Nimal', amount: 12500.5 },
  { date: '2026-12-02', member: 'Kumāri Silva', amount: 4000 },
];

const COLUMNS: ReportColumn<Row>[] = [
  { id: 'date', header: 'Date', cell: (r) => r.date, csv: (r) => r.date },
  { id: 'member', header: 'Member', cell: (r) => r.member, csv: (r) => r.member },
  {
    id: 'amount',
    header: <span>Amount</span>,
    cell: (r) => formatLKR(r.amount),
    csv: (r) => r.amount,
    csvHeader: 'amount_lkr',
    align: 'right',
  },
  // Not exported: no `csv`.
  { id: 'note', header: 'Note', cell: () => '—' },
];

/** jsdom's Blob has no arrayBuffer(); FileReader works. */
function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error('Could not read the blob'));
    reader.readAsArrayBuffer(blob);
  });
}

function spyOnDownloads() {
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:csv');
  Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
  const names: string[] = [];
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  return { createObjectURL, names, restore: () => click.mockRestore() };
}

function renderReport(props: Partial<Parameters<typeof ReportPage<Row>>[0]> = {}) {
  return renderWithProviders(
    <ReportPage<Row>
      title="Revenue by day"
      description="Collected per day."
      filters={
        <label>
          Branch <input />
        </label>
      }
      columns={COLUMNS}
      rows={ROWS}
      getRowId={(r) => r.date}
      csvFileName="revenue-2026-12.csv"
      printSubtitle="1 Dec 2026 – 2 Dec 2026 · All branches"
      {...props}
    />,
  );
}

describe('ReportPage', () => {
  it('shows the title, filters and the rows in a table', () => {
    renderReport();
    expect(screen.getByRole('heading', { level: 1, name: 'Revenue by day' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Filters' })).getByLabelText('Branch'),
    ).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Revenue by day' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByText('LKR 12,500.50')).toBeInTheDocument();
  });

  it('exports the rows as UTF-8 CSV with a BOM, raw values and only the csv columns', async () => {
    const downloads = spyOnDownloads();
    const { user } = renderReport();

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    expect(downloads.names).toEqual(['revenue-2026-12.csv']);
    const blob = downloads.createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const bytes = await readBytes(blob);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe(
      'Date,Member,amount_lkr\r\n2026-12-01,"Perera, Nimal",12500.5\r\n2026-12-02,Kumāri Silva,4000',
    );
    downloads.restore();
  });

  it('exports exportRows when given (all pages, not just the one shown)', async () => {
    const downloads = spyOnDownloads();
    const { user } = renderReport({
      rows: ROWS.slice(0, 1),
      exportRows: ROWS,
    });

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    const bytes = await readBytes(downloads.createObjectURL.mock.calls[0]?.[0] as Blob);
    expect(new TextDecoder().decode(bytes.slice(3)).split('\r\n')).toHaveLength(3);
    downloads.restore();
  });

  it('cannot export while loading or without rows', () => {
    const { unmount } = renderReport({ loading: true, rows: undefined });
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    unmount();

    renderReport({ rows: [] });
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    expect(screen.getByText('Nothing here yet')).toBeInTheDocument();
  });

  it('prints with a Fitora header showing the title, subtitle and print date', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const { user } = renderReport();

    const header = screen.getByTestId('print-header');
    expect(header).toHaveClass('hidden', 'print:flex');
    expect(within(header).getByRole('img', { name: 'fitora' })).toBeInTheDocument();
    expect(header).toHaveTextContent('Revenue by day');
    expect(header).toHaveTextContent('1 Dec 2026 – 2 Dec 2026 · All branches');
    const today = colomboToday();
    expect(header).toHaveTextContent(`Printed ${formatDateLine(today, today)}`);
    // Filters and buttons stay off the paper.
    expect(screen.getByRole('region', { name: 'Filters' })).toHaveClass('print:hidden');

    await user.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });

  it('shows the error state with a retry', async () => {
    const onRetry = vi.fn();
    const { user } = renderReport({ rows: undefined, error: true, onRetry });
    expect(screen.getByText("Couldn't load revenue by day")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
