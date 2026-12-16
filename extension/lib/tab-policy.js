// SPDX-License-Identifier: MPL-2.0
// Being unsuitable for a library is different from being unmanageable.
export const localFileURL = (url = '') => /^file:/i.test(String(url).trim());
export function utilityTab(url = '') {
  return localFileURL(url) || /^(?:chrome|edge):\/\/(?:newtab|new-tab-page|settings|extensions|history|downloads)(?:[/?#]|$)/i.test(url)
    || /^about:(?:blank|newtab)(?:[?#]|$)/i.test(url);
}
export function manageableURL(url = '') {
  return /^(?:https?|file|chrome|edge|chrome-extension|extension):/i.test(url) || /^about:(?:blank|newtab)/i.test(url);
}

export function fileURLToPath(value = '') {
  const raw = String(value || '').trim();
  if (!localFileURL(raw)) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    return '';
  }
  let path = url.pathname || '';
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the encoded path when it contains malformed escapes.
  }
  if (url.hostname) return '\\\\' + url.hostname + path.replace(/\//g, '\\');
  if (/^\/[A-Za-z]:/.test(path)) path = path.slice(1);
  return path.replace(/\//g, '\\');
}

export function localPathToFileURL(value = '') {
  let path = String(value || '').trim();
  if (!path) return null;
  path = path.replace(/^"(.*)"$/, '$1');
  if (localFileURL(path)) {
    try {
      return new URL(path).href;
    } catch {
      return null;
    }
  }
  path = path.replace(/\//g, '\\');
  if (/^[A-Za-z]:\\/.test(path)) {
    const segments = path.split('\\');
    return 'file:///' + segments[0] + '/' + segments.slice(1).map(encodeURIComponent).join('/');
  }
  if (/^\\\\[^\\]+\\/.test(path)) {
    const segments = path.slice(2).split('\\');
    const host = segments.shift();
    return 'file://' + encodeURIComponent(host) + '/' + segments.map(encodeURIComponent).join('/');
  }
  return null;
}

export function duplicateKey(tab) {
  const url = tab.resourceUrl || tab.pendingUrl || tab.url || '';
  if (!manageableURL(url)) return null;
  if (/^(?:chrome|edge):\/\/(?:newtab|new-tab-page)\/?$/i.test(url) || /^about:newtab$/i.test(url)) return 'browser-new-tab';
  return url;
}
