import { useEffect, useRef, useState } from 'react';

const TYPING_PAUSE_MS = 300;

/**
 * Text of a search field whose value is a URL filter. `commit` (keep it stable) gets the
 * trimmed text once typing pauses; when the URL changes in another way (Back, a link,
 * "Clear filters") the field follows it.
 */
export function useUrlSearch(urlValue: string, commit: (value: string) => void) {
  const [text, setText] = useState(urlValue);
  const committed = useRef(urlValue);

  useEffect(() => {
    if (urlValue === committed.current) return;
    committed.current = urlValue;
    setText(urlValue);
  }, [urlValue]);

  useEffect(() => {
    const next = text.trim();
    if (next === committed.current) return;
    const timer = window.setTimeout(() => {
      committed.current = next;
      commit(next);
    }, TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [text, commit]);

  return [text, setText] as const;
}
