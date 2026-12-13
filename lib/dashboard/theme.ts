/**
 * Light / dark theme. The contract is shared with the public survey pages, so keep it exact:
 *   - the theme is data-theme="light" | "dark" on <html>
 *   - the saved choice is localStorage["dm-theme"]
 *   - ?theme=light|dark in the URL wins and is saved
 *   - the dashboard's default, when nothing is saved, is dark
 */
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "dm-theme";
export const THEME_ATTRIBUTE = "data-theme";
export const DEFAULT_THEME: Theme = "dark";

/**
 * Runs inline in <head> (app/layout.tsx) while the HTML is parsed, so the right theme is
 * on <html> before the first paint. Keep it in step with resolveTheme() below.
 */
export const THEME_INIT_SCRIPT =
  "(function(){var t='dark';try{var q=new URLSearchParams(location.search).get('theme');" +
  "var s=localStorage.getItem('dm-theme');" +
  "if(q==='light'||q==='dark'){t=q;localStorage.setItem('dm-theme',q);}" +
  "else if(s==='light'||s==='dark'){t=s;}}catch(e){}" +
  "document.documentElement.setAttribute('data-theme',t);})();";

function isTheme(v: unknown): v is Theme {
  return v === "light" || v === "dark";
}

/** Same rules as THEME_INIT_SCRIPT (browser only): URL, then saved choice, then dark. */
export function resolveTheme(): Theme {
  const q = new URLSearchParams(window.location.search).get("theme");
  if (isTheme(q)) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, q);
    } catch {
      // Storage blocked (private mode, sandboxed frame): the URL choice still applies.
    }
    return q;
  }
  return savedTheme() ?? DEFAULT_THEME;
}

/** The saved choice, if there is one (browser only). */
export function savedTheme(): Theme | null {
  try {
    const s = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(s) ? s : null;
  } catch {
    return null;
  }
}

/** The theme that is on <html> right now (browser only). */
export function currentTheme(): Theme {
  const v = document.documentElement.getAttribute(THEME_ATTRIBUTE);
  return isTheme(v) ? v : DEFAULT_THEME;
}

/** Put the theme on <html>; optionally remember it. */
export function applyTheme(theme: Theme, { save = false }: { save?: boolean } = {}): void {
  if (document.documentElement.getAttribute(THEME_ATTRIBUTE) !== theme) {
    document.documentElement.setAttribute(THEME_ATTRIBUTE, theme);
  }
  if (!save) return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage blocked: the theme still applies for this page view.
  }
}

/** Calls back whenever the theme on <html> changes (this tab, or another tab saving a choice). */
export function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [THEME_ATTRIBUTE] });
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY && isTheme(e.newValue)) applyTheme(e.newValue);
  };
  window.addEventListener("storage", onStorage);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}
