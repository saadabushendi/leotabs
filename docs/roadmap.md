# LeoTabs roadmap

Ordered by user value and dependency. Phase 1 is implemented in this change set.

## Phase 1 — now (implemented)
1. **Command Center (Ctrl+K)** — unified palette for saved collections, links, open tabs and actions.
2. **Library health** — find/clean duplicate links, empty collections, empty groups, stale collections.
3. **Time machine** — global timeline of saved collection versions with one-click restore.

## Phase 2 — automation and focus (next)
4. **Recipe engine** — "when X, do Y" rules (tab count, URL pattern, schedule).
5. **Tab budget & focus mode** — per-window limit, auto-park old tabs, focus sessions.
6. **Knowledge capture** — save highlights, notes and reader snapshots with a page.

## Phase 3 — memory and AI
7. **Local semantic memory** — on-device index over titles, URLs, notes and page text.
8. **Ask your library** — AI answers with citations from saved links, opt-in only.

## Phase 4 — trust and collaboration
9. **E2E encrypted sync** — cross-device context sync without server-readable data.
10. **Shared collections** — read-only or editable links, comments, team spaces.

## Phase 5 — reach and sustainability
11. **OS deep links & mobile companion** — `leotabs://` save target, PWA share target.
12. **Performance & Pro** — virtualized grid, faster startup; paid sync/AI/teams while keeping local free.

## Principles
- Local-first by default; network only with explicit opt-in.
- No destructive cleanup without review.
- Arabic-first UI and full keyboard access.
- Every feature must be testable with the existing `npm test` suite.
