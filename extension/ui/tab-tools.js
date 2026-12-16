// SPDX-License-Identifier: MPL-2.0
import { el, button, icon, popover, task, menu } from './shared.js';
import { duplicateCandidates } from '../lib/model.js';

export function orderedTabs(tabs, order = 'recent') {
  if(order==='title')return [...tabs].sort((a,b)=>(a.title||'').localeCompare(b.title||''));
  if(order==='domain')return [...tabs].sort((a,b)=>{const host=t=>{try{return new URL(t.resourceUrl||t.url).hostname;}catch{return '';}};return host(a).localeCompare(host(b))||a.index-b.index;});
  const sorted = [...tabs].sort(
    order === 'recent'
      ? (a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0)
      : (a, b) => a.windowId - b.windowId || a.index - b.index,
  );
  return order === 'reverse' ? sorted.reverse() : sorted;
}

// Both tab surfaces use these exact controls, settings and save dialog.
export function createTabTools({ getTabs, getSettings, change, actions, compact = false, showCloseAll = true, showTopicAI = true, showAutoGroup = true }) {
  const openGrouping=()=>{
    const sort=more;
    const include=el('input',{type:'checkbox',checked:getSettings().regroupExisting!==false,'aria-label':'تضمين التبويبات المجمّعة مسبقاً'});
    const apply=button('تجميع وفرز',task(async()=>{
      const started=performance.now();delete sort.dataset.durationMs;sort.disabled=true;sort.setAttribute('aria-busy','true');close();
      try {
        if(include.checked!==(getSettings().regroupExisting!==false))await change('settings',{settings:{regroupExisting:include.checked}});
        const result=await actions.groupSort({regroupExisting:include.checked});sort.dataset.operationId=result?.id||'';sort.dataset.timings=JSON.stringify({operationMs:result?.durationMs,...result?.timings});
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      }finally{sort.dataset.durationMs=String(Math.round(performance.now()-started));sort.disabled=false;sort.removeAttribute('aria-busy');}
    }),{className:'primary group-apply'});
    const {close}=popover('تجميع التبويبات',el('div',{},el('p',{class:'hint'},'تجميع حسب الموقع وفرز أبجدي، مع إبقاء غير المجمّعة أولاً.'),el('label',{class:'check-label'},include,'تضمين التبويبات المجمّعة مسبقاً')),[apply],{anchor:sort});
  };
  const autoState=el('small',{class:'auto-group-state'});
  const auto=el('input',{type:'checkbox',role:'switch','aria-label':'تجميع التبويبات الجديدة تلقائياً',onchange:task(async e=>{const enabled=e.target.checked;auto.disabled=true;try{await change('settings',{settings:{autoGroup:enabled}});}catch(error){auto.checked=!enabled;throw error;}finally{auto.disabled=false;autoState.textContent=auto.checked?'مفعّل':'معطّل';}})});
  const grouping=el('div',{class:'grouping-controls'},el('label',{class:'settings-preference auto-group-control'},el('span',{},'تجميع التبويبات الجديدة تلقائياً'),auto,autoState));
  const more=button('تجميع وفرز التبويبات',e=>menu('إجراءات التبويبات',[
    ['تجميع وفرز',openGrouping,'group'],
    ...(showTopicAI ? [['تجميع حسب الموضوع بالذكاء الاصطناعي',()=>actions.aiTabs(),'sparkles'],null] : []),
    ...[['recent','الأحدث أولاً'],['title','العنوان أ–ي'],['domain','الموقع']].map(([order,label])=>[label,()=>actions.sortTabs(order)]),
  ],{anchor:e.currentTarget,prefix:el('p',{class:'hint'},'فرز التبويبات غير المجمّعة ثم المجموعات')}),{glyph:'sort',quiet:true,className:'tab-more-button'});
  const save = button('حفظ التبويبات', () => actions.save(), { glyph: 'tray', quiet: compact });
  const dedup = button(
    'إغلاق التبويبات المكررة',
    task(async () => {
      const tabIds = duplicateCandidates(getTabs());
      if (tabIds.length) await change('close', { tabIds });
    }),
    { glyph: 'broom', quiet: compact, className: 'dedup-button' },
  );
  const node = el(
    'div',
    { class: 'tab-tools' + (compact ? ' compact' : ''), 'aria-label': 'إجراءات التبويبات' },
    ...(showAutoGroup ? [grouping] : []),
    more,
    save,
    dedup,
    ...(showCloseAll ? [button('إغلاق جميع التبويبات المفتوحة', task(()=>actions.closeWindow()), {className:'close-all-tabs',title:'إغلاق جميع التبويبات غير المثبتة في هذه النافذة. تبقى التبويبات المثبتة مفتوحة.'})] : []),
  );
  function update() {
    auto.checked=getSettings().autoGroup!==false;autoState.textContent=auto.checked?'مفعّل':'معطّل';
    const count = duplicateCandidates(getTabs()).length;
    dedup.replaceChildren(
      icon('broom'),
      ...(compact ? [] : ['المكررة']),
      ...(count
        ? [el('span', { class: 'count-badge', 'aria-hidden': 'true' }, count > 99 ? '99+' : count)]
        : []),
    );
    dedup.title = count
      ? `إغلاق ${count} تبويب مكرر`
      : 'لا توجد تبويبات مكررة';
    dedup.setAttribute('aria-label', dedup.title);
    dedup.disabled = !count;
    save.disabled = !getTabs().some((t) => !t.pinned);
  }
  update();
  return { node, update, save, dedup, grouping };
}
