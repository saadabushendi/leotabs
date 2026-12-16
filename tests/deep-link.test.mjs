// SPDX-License-Identifier: MPL-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDeepLink } from '../extension/lib/deep-link.js';

test('deep links parse save, share and library actions', () => {
  assert.deepEqual(parseDeepLink('#save=https%3A%2F%2Fexample.org%2Fpage&title=Example%20Page'), {
    action: 'save',
    url: 'https://example.org/page',
    title: 'Example Page',
  });
  assert.deepEqual(parseDeepLink('#share=leotabs-share%3Av1%3Aabc'), {
    action: 'share',
    text: 'leotabs-share:v1:abc',
  });
  assert.deepEqual(parseDeepLink('#local=C%3A%5CUsers%5CMe%5CDocuments'), {
    action: 'local',
    path: 'C:\\Users\\Me\\Documents',
  });
  assert.deepEqual(parseDeepLink('#library'), { action: 'library' });
});

test('deep links ignore normal hashes and unsafe URLs', () => {
  assert.equal(parseDeepLink('#settings'), null);
  assert.equal(parseDeepLink('#save=javascript%3Aalert(1)'), null);
  assert.equal(parseDeepLink(''), null);
});
