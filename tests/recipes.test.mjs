// SPDX-License-Identifier: MPL-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRecipes, matchRecipeURL, tabBudgetExcess } from '../extension/lib/recipes.js';

test('recipe URLs support substrings and wildcards', () => {
  assert.equal(matchRecipeURL('github.com', 'https://github.com/openai'), true);
  assert.equal(matchRecipeURL('*github.com*', 'https://gist.github.com/user'), true);
  assert.equal(matchRecipeURL('*example.org/docs/*', 'https://example.org/docs/a'), true);
  assert.equal(matchRecipeURL('example.org', 'https://other.example.net/'), false);
  assert.equal(matchRecipeURL('github.com', 'file:///C:/github.com'), false);
});

test('recipes are sanitized and invalid URL rules are dropped', () => {
  const recipes = sanitizeRecipes([
    { name: 'Work', trigger: { type: 'url', pattern: '*notion.so*' }, action: { type: 'save', collectionId: 'c1' } },
    { trigger: { type: 'url', pattern: '   ' }, action: { type: 'save' } },
    { trigger: { type: 'tabs', threshold: 500 }, action: { type: 'discard' } },
    { trigger: { type: 'tabs', threshold: '12' }, action: { type: 'unknown' } },
  ]);
  assert.equal(recipes.length, 3);
  assert.equal(recipes[0].name, 'Work');
  assert.equal(recipes[1].trigger.threshold, 200);
  assert.equal(recipes[2].trigger.threshold, 12);
  assert.equal(recipes[2].action.type, 'save');
});

test('tab budget picks the oldest unpinned tabs beyond the limit', () => {
  const tabs = [
    { id: 1, pinned: false, lastAccessed: 10 },
    { id: 2, pinned: false, lastAccessed: 20 },
    { id: 3, pinned: false, lastAccessed: 30 },
    { id: 4, pinned: true, lastAccessed: 1 },
  ];
  assert.deepEqual(tabBudgetExcess(tabs, 2), [1]);
  assert.deepEqual(tabBudgetExcess(tabs, 0), []);
  assert.deepEqual(tabBudgetExcess(tabs, 5), []);
});
