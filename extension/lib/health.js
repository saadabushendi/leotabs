// SPDX-License-Identifier: MPL-2.0
// Read-only library diagnostics used by the health dialog and tests.
import { localFileURL } from './tab-policy.js';

const DAY = 86400000;
const STALE_AFTER = 90 * DAY;

export function libraryHealth(collections, now = Date.now()) {
  const duplicates = [];
  const byURL = new Map();
  let links = 0;
  let local = 0;

  for (const collection of collections) {
    for (const link of collection.links || []) {
      links++;
      if (localFileURL(link.url)) local++;
      if (!link.url) continue;
      if (!byURL.has(link.url)) byURL.set(link.url, []);
      byURL.get(link.url).push({
        collectionId: collection.id,
        collectionName: collection.name,
        linkId: link.id,
        title: link.title || link.url,
      });
    }
  }
  for (const [url, entries] of byURL)
    if (entries.length > 1) duplicates.push({ url, entries });

  const emptyCollections = collections.filter((c) => !(c.links || []).length);
  const emptyGroups = [];
  for (const collection of collections) {
    const used = new Set((collection.links || []).map((l) => l.groupId).filter(Boolean));
    for (const group of collection.groups || [])
      if (!used.has(group.id))
        emptyGroups.push({
          collectionId: collection.id,
          collectionName: collection.name,
          groupId: group.id,
          name: group.name,
        });
  }
  const stale = collections.filter((c) => {
    const touched = c.updatedAt || c.createdAt || 0;
    return (c.links || []).length > 0 && touched > 0 && touched < now - STALE_AFTER;
  });

  return {
    collections: collections.length,
    links,
    duplicates,
    emptyCollections,
    emptyGroups,
    stale,
    local,
    issues:
      duplicates.length + emptyCollections.length + emptyGroups.length + stale.length,
  };
}
