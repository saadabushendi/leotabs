// SPDX-License-Identifier: MPL-2.0
// Self-contained collection sharing through a pasteable text payload.
import { validateCollections } from './model.js';

const PREFIX = 'leotabs-share:v1:';

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk)
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded + '==='.slice((padded.length + 3) % 4)), (c) =>
    c.charCodeAt(0),
  );
}

export function encodeShare(collection, spaceName = '') {
  const payload = {
    format: 'leotabs-share',
    version: 1,
    spaceName: String(spaceName || '').slice(0, 100),
    collection,
  };
  return PREFIX + bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}

export function decodeShare(value) {
  let text = String(value || '').trim();
  if (!text) throw new Error('نص المشاركة فارغ');
  if (text.startsWith(PREFIX)) {
    try {
      text = new TextDecoder().decode(base64UrlToBytes(text.slice(PREFIX.length)));
    } catch {
      throw new Error('نص المشاركة غير صالح');
    }
  }
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error('نص المشاركة غير صالح');
  }
  if (payload?.format !== 'leotabs-share' || !payload.collection)
    throw new Error('نص المشاركة غير صالح');
  const [collection] = validateCollections([payload.collection], {
    freshIds: true,
    allowLocal: true,
  });
  return {
    collection,
    spaceName: String(payload.spaceName || '').slice(0, 100),
  };
}
