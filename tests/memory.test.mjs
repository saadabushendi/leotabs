// SPDX-License-Identifier: MPL-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMemoryIndex, searchMemory, normalizeArabic } from '../extension/lib/memory.js';

const collections = [
  {
    id: 'research',
    name: 'أبحاث الرياض',
    links: [
      {
        id: 'a',
        title: 'أسعار العقارات في الرياض',
        url: 'https://example.org/riyadh',
        note: 'تقرير الربع الأول',
      },
      {
        id: 'b',
        title: 'أدوات الذكاء الاصطناعي',
        url: 'https://example.net/ai',
        note: 'مقارنة نماذج',
      },
    ],
  },
];

test('Arabic normalization removes diacritics and unifies letters', () => {
  assert.equal(normalizeArabic('أَسْعَارُ العَقَار'), 'اسعار العقار');
  assert.equal(normalizeArabic('مدرسة'), 'مدرسه');
});

test('memory search finds links by title, note or collection name', () => {
  const index = buildMemoryIndex(collections);
  assert.equal(searchMemory(index, 'الرياض')[0].id, 'a');
  assert.equal(searchMemory(index, 'تقرير الربع')[0].id, 'a');
  assert.equal(searchMemory(index, 'أبحاث الرياض')[0].id, 'a');
  assert.equal(searchMemory(index, 'الذكاء الاصطناعي')[0].id, 'b');
  assert.deepEqual(searchMemory(index, 'كلمة غير موجودة'), []);
});

test('memory search tolerates alef/ya/ta-marbuta variants', () => {
  const index = buildMemoryIndex(collections);
  assert.equal(searchMemory(index, 'اسعار العقار')[0].id, 'a');
  assert.equal(searchMemory(index, 'ادوات الذكاء')[0].id, 'b');
});
