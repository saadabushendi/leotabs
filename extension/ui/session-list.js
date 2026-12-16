// SPDX-License-Identifier: MPL-2.0
import { el, button, task, rpc, domain, favicon } from './shared.js';
import { score } from '../lib/model.js';

// Closed items and historical snapshots share clickable page rows.
export function sessionList({ data, query = '', windowId, history = false, refresh = () => {} }) {
  const root = el('div', { class: 'session-results' });
  const rows = (history ? data.timeline || [] : data.recentSessions || [])
    .filter((r) =>
      score(query, r.name, ...(r.tabs || r.snapshot?.links || []).flatMap((t) => [t.title, t.url])),
    )
    .sort((a, b) => b.at - a.at);
  let limit = 30;
  const restore = async (row, link) => {
    const result = history
      ? await rpc('timeline-restore', {
          id: row.id,
          linkIds: link ? [link.id] : undefined,
          windowId,
        })
      : link
        ? await rpc('restore-recent-tab', { sessionId: row.id, url: link.url, windowId })
        : await rpc('restore-session', { sessionId: row.id });
    if (result?.failed?.length || result?.groupFailures?.length)
      throw Error('تعذرت استعادة بعض التبويبات. اللقطة ما زالت متاحة.');
    const focusId=link&&(result?.created?.[0]||result?.reused?.[0]);
    if(focusId)await rpc('activate',{tabId:focusId});
    await refresh();
  };
  const pageButton = (r, t) => {
    const b = button(
      'إعادة فتح التبويب: ' + (t.title || t.url),
      task(() => restore(r, t)),
      { className: 'tab-choice session-page' },
    );
    b.replaceChildren(
      favicon(t),
      el('span', { class: 'row-title' }, t.title || domain(t.url), el('small', {}, domain(t.url))),
    );
    return b;
  };
  function render() {
    root.replaceChildren(
      ...rows.slice(0, limit).map((r) => {
        const tabs = r.tabs || r.snapshot.links;
        const time = new Date(r.at).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        if (!history && tabs.length === 1 && r.name !== 'Closed window') {
          const b = pageButton(r, tabs[0]);
          return el(
            'div',
            { class: 'session-entry' },
            el('small', { class: 'session-time' }, time),
            b,
          );
        }
        const details = el(
          'details',
          { class: 'session-entry' },
          el(
            'summary',
            {},
            (r.name === 'Browsing session' ? 'لقطة' : r.name) + ' · ' + tabs.length + ' تبويب',
            el('small', { class: 'session-time' }, time),
          ),
        );
        for (const t of tabs.filter((t) => !query || score(query, t.title, t.url, r.name)))
          details.append(pageButton(r, t));
        details.append(
          button(
            history
              ? 'استعادة ' + tabs.length + ' تبويب'
              : 'استعادة النافذة',
            task(() => restore(r)),
            { className: 'session-restore' },
          ),
        );
        return details;
      }),
    );
    if (!rows.length)
      root.append(
        el(
          'p',
          { class: 'empty' },
          query
            ? 'لا توجد لقطات أو تبويبات مطابقة.'
            : history
              ? 'ستظهر اللقطات هنا أثناء تصفحك.'
              : 'لا توجد تبويبات أو نوافذ مغلقة مؤخراً.',
        ),
      );
    if (rows.length > limit)
      root.append(
        button('عرض المزيد', () => {
          limit += 30;
          render();
        }),
      );
  }
  render();
  return root;
}
