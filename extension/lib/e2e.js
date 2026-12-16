// SPDX-License-Identifier: MPL-2.0
// Client-side AES-GCM encryption for cloud sync. The server only sees ciphertext.
export const E2E_MARKER = '__leotabsE2E';
const DEFAULT_ITERATIONS = 210000;

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk)
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  return btoa(binary);
}

function base64ToBytes(text) {
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}

async function deriveKey(passphrase, salt, iterations) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function isEncryptedLibrary(value) {
  return (
    Array.isArray(value) &&
    value.length === 1 &&
    value[0] &&
    value[0][E2E_MARKER] === 1
  );
}

export async function encryptLibrary(payload, passphrase, iterations = DEFAULT_ITERATIONS) {
  if (String(passphrase || '').length < 8)
    throw new Error('عبارة المرور يجب أن تكون 8 أحرف على الأقل');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iterations);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext),
  );
  return {
    [E2E_MARKER]: 1,
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(cipher),
  };
}

export async function decryptLibrary(envelope, passphrase) {
  if (!envelope || envelope[E2E_MARKER] !== 1)
    throw new Error('بيانات مشفّرة غير صالحة');
  try {
    const iterations = Number(envelope.iterations) || DEFAULT_ITERATIONS;
    const key = await deriveKey(
      passphrase,
      base64ToBytes(envelope.salt),
      iterations,
    );
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
      key,
      base64ToBytes(envelope.data),
    );
    return JSON.parse(new TextDecoder().decode(plaintext));
  } catch {
    throw new Error('عبارة المرور غير صحيحة أو البيانات تالفة');
  }
}
