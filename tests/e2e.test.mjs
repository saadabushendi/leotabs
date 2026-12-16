// SPDX-License-Identifier: MPL-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptLibrary,
  decryptLibrary,
  isEncryptedLibrary,
} from '../extension/lib/e2e.js';

test('E2E encryption roundtrips spaces and collections', async () => {
  const payload = {
    spaces: [{ id: 'main', name: 'مساحتي' }],
    collections: [{ id: 'c', name: 'أبحاث', links: [] }],
  };
  const envelope = await encryptLibrary(payload, 'passphrase123', 1000);
  assert.equal(isEncryptedLibrary([envelope]), true);
  assert.deepEqual(await decryptLibrary(envelope, 'passphrase123'), payload);
});

test('E2E rejects a wrong passphrase and detects plaintext', async () => {
  const envelope = await encryptLibrary({ spaces: [], collections: [] }, 'passphrase123', 1000);
  await assert.rejects(() => decryptLibrary(envelope, 'wrong-pass'), /عبارة المرور/);
  assert.equal(isEncryptedLibrary([]), false);
  assert.equal(isEncryptedLibrary([{ id: 'plain' }]), false);
});
