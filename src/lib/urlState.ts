export function getUrlParam(key: string): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function updateUrlParams(
  updates: Record<string, string | null | undefined>,
  replace = false
) {
  try {
    const url = new URL(window.location.href);
    Object.entries(updates).forEach(([k, v]) => {
      if (v === null || v === undefined || v === '') {
        url.searchParams.delete(k);
      } else {
        url.searchParams.set(k, v);
      }
    });
    const nextHref = `${url.pathname}${url.search}${url.hash}`;
    const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextHref !== currentHref) {
      if (replace) {
        window.history.replaceState({}, '', nextHref);
      } else {
        window.history.pushState({}, '', nextHref);
      }
    }
  } catch {
    // Ignore history API errors in restricted environments
  }
}
