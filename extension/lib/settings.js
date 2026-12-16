// SPDX-License-Identifier: MPL-2.0
import { initialState, text } from './model.js';
import { endpointOrigin } from './integrations.js';
import { sanitizeRecipes } from './recipes.js';

// Explicit allowlist shared by Settings and portable backups. Credentials never enter state.
export function sanitizeSettings(input = {}, base = initialState().settings) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Can\'t read these saved settings');
  const next = { ...base };
  delete next.organisation;
  delete next.aiNaming;
  delete next.obsidianVault;
  delete next.captureWebStore;
  for (const [key, values] of Object.entries({
    theme: ['system', 'light', 'dark'],
    tabSort: ['recent', 'position', 'reverse', 'title', 'domain'],
    view: ['board', 'list', 'smart'],
    provider: ['edaad', 'openai', 'claude', 'gemini', 'deepseek', 'compatible'],
    searchEngine: ['google', 'bing', 'duckduckgo', 'perplexity', 'custom'],
  }))
    if (values.includes(input[key])) next[key] = input[key];
  for (const key of ['previewCapture', 'currentWindowOnly', 'closeAfterStash', 'autoGroup', 'autoUpdateDefault', 'regroupExisting', 'performanceMode'])
    if (typeof input[key] === 'boolean') next[key] = input[key];
  for (const key of ['model', 'notionParent', 'customSearchUrl'])
    if (input[key] !== undefined) next[key] = text(input[key], 500);
  if (input.aiEndpoint !== undefined) {
    if (input.aiEndpoint) endpointOrigin(input.aiEndpoint);
    next.aiEndpoint = text(input.aiEndpoint, 1000);
  }
  next.rules = initialState().settings.rules;
  next.websiteGrouping = true;
  if (input.recipes !== undefined) next.recipes = sanitizeRecipes(input.recipes);
  if (input.tabBudget !== undefined)
    next.tabBudget = Math.max(0, Math.min(200, Math.floor(Number(input.tabBudget) || 0)));
  return next;
}
export function portableSettings(settings) {
  const clean = sanitizeSettings(settings),
    keys = Object.keys(initialState().settings);
  return Object.fromEntries(keys.map((key) => [key, clean[key]]));
}
