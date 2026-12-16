// SPDX-License-Identifier: MPL-2.0
// Local, privacy-first search over saved links and notes.
const STOPWORDS = new Set([
  'في','من','على','إلى','عن','هذا','هذه','ذلك','التي','الذي','و','أو','ثم','كل',
  'بعد','قبل','مع','هل','ما','ماذا','كيف','أين','متى','لماذا','هو','هي','كان',
  'the','a','an','of','to','in','on','for','and','or','is','are','was','were',
  'what','how','where','when','why','my','me','i','it','this','that','with','about',
]);

export function normalizeArabic(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

export function tokenize(value) {
  return normalizeArabic(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function buildMemoryIndex(collections) {
  const documents = [];
  for (const collection of collections || []) {
    for (const link of collection.links || []) {
      const joined = [link.title, link.url, link.note, collection.name]
        .filter(Boolean)
        .join(' ');
      const tokens = tokenize(joined);
      const counts = new Map();
      for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
      documents.push({
        id: link.id,
        collectionId: collection.id,
        collectionName: collection.name,
        title: link.title || link.url,
        url: link.url,
        note: link.note || '',
        tokens: counts,
        length: tokens.length,
      });
    }
  }
  return { documents };
}

export function searchMemory(index, query, limit = 20) {
  const terms = tokenize(query);
  const documents = index?.documents || [];
  if (!terms.length || !documents.length) return [];
  const total = documents.length;
  const average = documents.reduce((sum, doc) => sum + doc.length, 0) / total || 1;
  const frequencies = new Map();
  for (const term of terms)
    frequencies.set(term, documents.filter((doc) => doc.tokens.has(term)).length);
  const results = [];
  for (const doc of documents) {
    let score = 0;
    for (const term of terms) {
      const count = doc.tokens.get(term) || 0;
      if (!count) continue;
      const matches = frequencies.get(term) || 0;
      const idf = Math.log(1 + (total - matches + 0.5) / (matches + 0.5));
      score +=
        idf *
        ((count * 2.2) / (count + 1.2 * (0.25 + (0.75 * doc.length) / average)));
    }
    if (score > 0) results.push({ ...doc, score });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}
