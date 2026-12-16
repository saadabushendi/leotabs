// SPDX-License-Identifier: MPL-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { libraryHealth } from '../extension/lib/health.js';

test('library health finds duplicates, empty groups, stale collections and local paths', () => {
  const now = Date.now();
  const collections = [
    {
      id: 'a',
      name: 'A',
      updatedAt: now,
      groups: [{ id: 'g1', name: 'Empty' }],
      links: [
        { id: '1', url: 'https://example.org/page', groupId: null },
        { id: '2', url: 'https://example.org/page', groupId: null },
        { id: '3', url: 'file:///C:/notes/today.txt', groupId: null },
      ],
    },
    {
      id: 'b',
      name: 'Old',
      createdAt: now - 200 * 86400000,
      groups: [],
      links: [{ id: '4', url: 'https://example.net/', groupId: null }],
    },
    { id: 'c', name: 'Empty collection', groups: [], links: [] },
  ];
  const health = libraryHealth(collections, now);
  assert.equal(health.collections, 3);
  assert.equal(health.links, 4);
  assert.equal(health.duplicates.length, 1);
  assert.equal(health.duplicates[0].entries.length, 2);
  assert.equal(health.emptyCollections.length, 1);
  assert.equal(health.emptyGroups.length, 1);
  assert.equal(health.stale.length, 1);
  assert.equal(health.local, 1);
});
