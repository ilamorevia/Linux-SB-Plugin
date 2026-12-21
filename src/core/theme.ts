export type ThemeMode = 'light' | 'dark';

export function detectSiteTheme(doc: Document = document): ThemeMode {
  const root = doc.documentElement;
  const attr =
    root.getAttribute('data-dark-mode-theme') ||
    root.getAttribute('data-color-scheme-dark-mode-theme');
  if (attr === 'dark') return 'dark';
  if (attr === 'light') return 'light';

  const mode = root.getAttribute('data-color-scheme-mode');
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';

  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function observeSiteTheme(onChange: (theme: ThemeMode) => void, doc: Document = document): () => void {
  let current = detectSiteTheme(doc);
  onChange(current);

  const check = () => {
    const next = detectSiteTheme(doc);
    if (next !== current) {
      current = next;
      onChange(next);
    }
  };

  const observer = new MutationObserver(check);
  observer.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ['data-dark-mode-theme', 'data-color-scheme-dark-mode-theme', 'data-color-scheme-mode', 'class'],
  });

  const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  media?.addEventListener?.('change', check);

  return () => {
    observer.disconnect();
    media?.removeEventListener?.('change', check);
  };
}
