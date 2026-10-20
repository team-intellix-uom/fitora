import { readSnapshot, writeSnapshot } from './mockStore';

const KEY = 'test.snapshot';

type M = { id: string; photoUrl: string | null };
type D = { id: string; url: string };

const bigUpload = `data:image/png;base64,${'A'.repeat(4096)}`;

function snapshot(photoUrl: string | null, docUrl: string) {
  return {
    members: [{ id: 'm1', photoUrl }] as M[],
    notes: [{ id: 'n1' }],
    documents: [{ id: 'd1', url: docUrl }] as D[],
  };
}

describe('members mock store', () => {
  afterEach(() => window.sessionStorage.clear());

  it('round-trips a snapshot', () => {
    writeSnapshot(window.sessionStorage, KEY, snapshot(null, 'data:x'));
    expect(readSnapshot(window.sessionStorage, KEY)).toEqual(snapshot(null, 'data:x'));
  });

  it('ignores missing or malformed data', () => {
    expect(readSnapshot(window.sessionStorage, KEY)).toBeNull();
    window.sessionStorage.setItem(KEY, '{not json');
    expect(readSnapshot(window.sessionStorage, KEY)).toBeNull();
    window.sessionStorage.setItem(KEY, JSON.stringify({ members: [] }));
    expect(readSnapshot(window.sessionStorage, KEY)).toBeNull();
  });

  it('drops uploaded files but keeps the records when storage is full', () => {
    const saved = new Map<string, string>();
    const tinyStorage = {
      setItem: (key: string, value: string) => {
        if (value.length > 2000) throw new DOMException('full', 'QuotaExceededError');
        saved.set(key, value);
      },
    } as unknown as Storage;

    writeSnapshot(tinyStorage, KEY, snapshot(bigUpload, bigUpload));

    expect(JSON.parse(saved.get(KEY) ?? 'null')).toEqual({
      members: [{ id: 'm1', photoUrl: null }],
      notes: [{ id: 'n1' }],
      documents: [],
    });
  });
});
