// SPDX-License-Identifier: MPL-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeShare, decodeShare } from '../extension/lib/share.js';

const collection = {
  id: 'source',
  name: 'مجموعة مشتركة',
  groups: [],
  links: [
    { id: 'link', url: 'https://example.org/page', title: 'Example', note: '' },
  ],
};

test('shared collections roundtrip as pasteable text', () => {
  const text = encodeShare(collection, 'مساحة العمل');
  assert.match(text, /^leotabs-share:v1:/);
  const decoded = decodeShare(text);
  assert.equal(decoded.spaceName, 'مساحة العمل');
  assert.equal(decoded.collection.name, 'مجموعة مشتركة');
  assert.equal(decoded.collection.links[0].url, 'https://example.org/page');
  assert.notEqual(decoded.collection.id, 'source');
});

test('shared collections accept raw JSON and reject invalid payloads', () => {
  const decoded = decodeShare(
    JSON.stringify({ format: 'leotabs-share', version: 1, collection }),
  );
  assert.equal(decoded.collection.links.length, 1);
  assert.throws(() => decodeShare('not-a-share'), /غير صالح/);
});
