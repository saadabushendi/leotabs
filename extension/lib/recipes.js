// SPDX-License-Identifier: MPL-2.0
// Pure helpers for the automation recipes and the per-window tab budget.
import { text, uid } from './model.js';

const TRIGGERS = ['url', 'tabs'];
const ACTIONS = ['save', 'discard', 'pin'];

export function sanitizeRecipes(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 50).flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const triggerType = TRIGGERS.includes(raw.trigger?.type) ? raw.trigger.type : 'url';
    const actionType = ACTIONS.includes(raw.action?.type) ? raw.action.type : 'save';
    const pattern = text(raw.trigger?.pattern, 500).trim();
    const threshold = Math.max(1, Math.min(200, Math.floor(Number(raw.trigger?.threshold) || 25)));
    if (triggerType === 'url' && !pattern) return [];
    return [{
      id: typeof raw.id === 'string' && raw.id ? text(raw.id, 100) : uid(),
      name:
        text(raw.name, 100).trim() ||
        (triggerType === 'url' ? pattern : `ميزانية ${threshold}`),
      enabled: raw.enabled !== false,
      trigger:
        triggerType === 'url'
          ? { type: 'url', pattern }
          : { type: 'tabs', threshold },
      action:
        actionType === 'save'
          ? {
              type: 'save',
              collectionId: text(raw.action?.collectionId, 100),
              note: text(raw.action?.note, 10000),
            }
          : { type: actionType },
    }];
  });
}

export function matchRecipeURL(pattern, url) {
  const needle = String(pattern || '').trim().toLowerCase();
  const target = String(url || '').toLowerCase();
  if (!needle || !/^https?:/.test(target)) return false;
  if (needle.includes('*')) {
    const source = needle.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${source}$`, 'i').test(target);
  }
  return target.includes(needle);
}

// Returns the oldest unpinned tab IDs beyond the allowed budget.
export function tabBudgetExcess(tabs, budget) {
  if (!Number.isFinite(budget) || budget <= 0) return [];
  const live = tabs.filter((tab) => !tab.pinned);
  if (live.length <= budget) return [];
  return [...live]
    .sort((a, b) => (a.lastAccessed || 0) - (b.lastAccessed || 0) || a.id - b.id)
    .slice(0, live.length - budget)
    .map((tab) => tab.id);
}
