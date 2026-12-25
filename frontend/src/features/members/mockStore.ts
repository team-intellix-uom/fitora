/**
 * Keeps the members mock data across page reloads in the browser (dev mock API
 * only). MSW runs the handlers in the page, so without this a reload, a typed
 * URL or a Vite full reload re-seeds the data and newly registered members vanish.
 */

/** Bump when the seed or the stored shape changes, so old snapshots are dropped. */
export const MOCK_MEMBERS_STORAGE_KEY = 'fitora.mockMembers.v2';

export interface Snapshot<M, N, D> {
  members: M[];
  notes: N[];
  documents: D[];
}

export function readSnapshot<M, N, D>(storage: Storage, key: string): Snapshot<M, N, D> | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Snapshot<M, N, D>>;
    return Array.isArray(parsed.members) &&
      Array.isArray(parsed.notes) &&
      Array.isArray(parsed.documents)
      ? (parsed as Snapshot<M, N, D>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Saves the snapshot. Uploaded photos and documents are data: URLs and can
 * overflow the storage quota; then they are left out (the records are kept).
 */
export function writeSnapshot<M extends { photoUrl: string | null }, N, D extends { url: string }>(
  storage: Storage,
  key: string,
  snapshot: Snapshot<M, N, D>,
): void {
  try {
    storage.setItem(key, JSON.stringify(snapshot));
    return;
  } catch {
    // Quota exceeded: retry without uploaded files.
  }
  try {
    const isUpload = (url: string | null) => !!url?.startsWith('data:') && url.length > 1024;
    storage.setItem(
      key,
      JSON.stringify({
        members: snapshot.members.map((m) => (isUpload(m.photoUrl) ? { ...m, photoUrl: null } : m)),
        notes: snapshot.notes,
        documents: snapshot.documents.filter((d) => !isUpload(d.url)),
      }),
    );
  } catch {
    // Storage unavailable (private mode etc.): the data just won't survive a reload.
  }
}
