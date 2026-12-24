import { toCsv } from './csv';

describe('toCsv', () => {
  it('writes a header and rows with CRLF line ends', () => {
    expect(
      toCsv(
        ['date', 'amount'],
        [
          ['2026-12-01', 12500.5],
          ['2026-12-02', 0],
        ],
      ),
    ).toBe('date,amount\r\n2026-12-01,12500.5\r\n2026-12-02,0');
  });

  it('quotes commas, quotes and line breaks', () => {
    expect(toCsv(['name'], [['Perera, Nimal'], ['The "Gold" plan'], ['two\nlines']])).toBe(
      'name\r\n"Perera, Nimal"\r\n"The ""Gold"" plan"\r\n"two\nlines"',
    );
  });

  it('leaves empty cells for null, undefined and non-finite numbers', () => {
    expect(toCsv(['a', 'b', 'c'], [[null, undefined, Number.NaN]])).toBe('a,b,c\r\n,,');
  });

  it('keeps text that looks like a formula from running in a spreadsheet', () => {
    expect(toCsv(['note'], [['=SUM(A1)'], ['+94 77 123 4567'], ['@cmd'], ['-5']])).toBe(
      "note\r\n'=SUM(A1)\r\n'+94 77 123 4567\r\n'@cmd\r\n'-5",
    );
    // Real numbers stay numbers.
    expect(toCsv(['n'], [[-5]])).toBe('n\r\n-5');
  });

  it('keeps non-ASCII text as is', () => {
    expect(toCsv(['name'], [['Kumāri Silva']])).toBe('name\r\nKumāri Silva');
  });
});
