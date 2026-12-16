// SPDX-License-Identifier: MPL-2.0
import { el, button, rpc, domain, favicon } from './shared.js';

const content = document.querySelector('#popup-content');
const openLibBtn = document.querySelector('#open-library');

openLibBtn.onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await rpc('open-library', { windowId: tab?.incognito ? undefined : tab?.windowId });
  window.close();
};

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const data = await rpc('load', { windowId: tab?.windowId });
  const theme = data?.state?.settings?.theme;
  if (theme && theme !== 'system') document.documentElement.dataset.theme = theme;

  const url = tab?.url || '';
  const isWeb = /^https?:\/\//i.test(url);
  const spaces = data?.state?.spaces || [];
  const collections = data?.state?.collections || [];

  const siteCard = el(
    'div',
    { class: 'popup-site' },
    isWeb ? favicon({ url, favIconUrl: tab?.favIconUrl }) : null,
    el(
      'div',
      { class: 'popup-site-copy' },
      el('div', { class: 'popup-site-title' }, tab?.title || 'صفحة بدون عنوان'),
      el('div', { class: 'popup-site-url' }, isWeb ? domain(url) : 'هذه الصفحة غير قابلة للحفظ (ليست رابط ويب)'),
    ),
  );

  if (!isWeb) {
    content.replaceChildren(
      siteCard,
      el('p', { class: 'hint' }, 'افتح أي موقع ويب لحفظه في إحدى المساحات.'),
    );
    return;
  }

  const spaceSelect = el('select', { 'aria-label': 'المساحة' });
  for (const s of spaces) spaceSelect.append(el('option', { value: s.id }, s.name));
  spaceSelect.append(el('option', { value: '__new__' }, '+ مساحة جديدة…'));

  const newSpaceInput = el('input', {
    type: 'text',
    placeholder: 'اسم المساحة الجديدة',
    'aria-label': 'اسم المساحة الجديدة',
  });
  const newSpaceWrap = el('label', { class: 'field', hidden: true }, el('span', {}, 'اسم المساحة الجديدة'), newSpaceInput);

  const collectionSelect = el('select', { 'aria-label': 'المجموعة' });
  const newCollectionInput = el('input', {
    type: 'text',
    placeholder: 'اسم المجموعة الجديدة',
    value: 'مواقع محفوظة',
    'aria-label': 'اسم المجموعة الجديدة',
  });
  const noteInput = el('textarea', {
    placeholder: 'ملاحظة اختيارية عن الصفحة…',
    maxLength: 10000,
    'aria-label': 'ملاحظة عن الصفحة',
  });
  const readerCheck = el('input', {
    type: 'checkbox',
    'aria-label': 'حفظ نسخة نصية للقراءة لاحقاً',
  });
  const newCollectionWrap = el('label', { class: 'field', hidden: true }, el('span', {}, 'اسم المجموعة الجديدة'), newCollectionInput);

  function syncCollections() {
    const spaceId = spaceSelect.value;
    const isNewSpace = spaceId === '__new__';
    newSpaceWrap.hidden = !isNewSpace;
    collectionSelect.replaceChildren();
    if (!isNewSpace) {
      const list = collections.filter((c) => c.spaceId === spaceId);
      for (const c of list) collectionSelect.append(el('option', { value: c.id }, c.name));
    }
    collectionSelect.append(el('option', { value: '__new__' }, '+ مجموعة جديدة…'));
    newCollectionWrap.hidden = collectionSelect.value !== '__new__';
  }

  spaceSelect.onchange = () => {
    syncCollections();
    if (spaceSelect.value === '__new__') newSpaceInput.focus();
  };
  collectionSelect.onchange = () => {
    newCollectionWrap.hidden = collectionSelect.value !== '__new__';
    if (collectionSelect.value === '__new__') {
      newCollectionInput.focus();
      newCollectionInput.select();
    }
  };
  syncCollections();

  const status = el('p', { class: 'popup-status', role: 'status', hidden: true });
  const saveBtn = button(
    'إضافة الموقع إلى المساحة',
    async () => {
      saveBtn.disabled = true;
      status.hidden = true;
      try {
        if (readerCheck.checked) {
          try {
            await rpc('capture-reader');
          } catch {
            // The link is still saved when the page cannot be captured.
          }
        }
        await rpc('edit', {
          kind: 'quick-save-link',
          spaceId: spaceSelect.value === '__new__' ? '' : spaceSelect.value,
          newSpaceName: spaceSelect.value === '__new__' ? newSpaceInput.value : '',
          collectionId: collectionSelect.value === '__new__' ? '' : collectionSelect.value,
          newCollectionName: collectionSelect.value === '__new__' ? newCollectionInput.value : '',
          url,
          title: tab?.title || url,
          note: noteInput.value,
          label: 'Quick save link',
        });
        status.textContent = 'تمت إضافة الموقع بنجاح!';
        status.className = 'popup-status ok';
        status.hidden = false;
        setTimeout(() => window.close(), 900);
      } catch (err) {
        status.textContent = err?.message || 'تعذّر حفظ الموقع';
        status.className = 'popup-status err';
        status.hidden = false;
        saveBtn.disabled = false;
      }
    },
    { className: 'primary popup-save-btn' },
  );

  content.replaceChildren(
    siteCard,
    el('label', { class: 'field' }, el('span', {}, 'اختر المساحة'), spaceSelect),
    newSpaceWrap,
    el('label', { class: 'field' }, el('span', {}, 'المجموعة داخل المساحة'), collectionSelect),
    newCollectionWrap,
    el('label', { class: 'field' }, el('span', {}, 'ملاحظة (اختياري)'), noteInput),
    el('label', { class: 'check-label' }, readerCheck, 'حفظ نسخة نصية للقراءة لاحقاً'),
    status,
    saveBtn,
  );
}

init().catch((err) => {
  content.replaceChildren(el('p', { class: 'hint' }, err?.message || 'تعذّر تحميل البيانات'));
});
