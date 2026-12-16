// SPDX-License-Identifier: MPL-2.0
// Parses leotabs:// links forwarded by the Windows helper into app.html hashes.
export function parseDeepLink(hash) {
  const raw = String(hash || '').replace(/^#/, '').trim();
  if (!raw) return null;
  const [first, ...rest] = raw.split('&');
  const split = first.indexOf('=');
  const action = split < 0 ? first : first.slice(0, split);
  const value = split < 0 ? '' : first.slice(split + 1);
  const params = {};
  for (const part of rest) {
    const index = part.indexOf('=');
    if (index > 0) params[part.slice(0, index)] = part.slice(index + 1);
  }
  const decode = (input) => {
    try {
      return decodeURIComponent(String(input || ''));
    } catch {
      return '';
    }
  };
  if (action === 'save') {
    const url = decode(value);
    if (!/^https?:\/\//i.test(url)) return null;
    return { action: 'save', url, title: decode(params.title || '') };
  }
  if (action === 'share') {
    const text = decode(value);
    return text ? { action: 'share', text } : null;
  }
  if (action === 'local') {
    const path = decode(value);
    return path ? { action: 'local', path } : null;
  }
  if (action === 'library') return { action: 'library' };
  return null;
}
