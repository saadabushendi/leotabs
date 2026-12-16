(() => {
  const API = 'https://br-damp-queen-bhp4zqpg-api.compute.c-10.eu-central-1.aws.neon.tech';
  const TOKEN_KEY = 'leotabsCloudToken';
  const EMAIL_KEY = 'leotabsCloudEmail';
  const app = document.querySelector('#share-app');
  if (!app) return;
  const params = new URLSearchParams(location.search);
  const raw = params.get('url') || params.get('text') || '';
  const match = raw.match(/https?:\/\/[^\s<>"']+/i);
  const url = match ? match[0] : '';
  const title = (params.get('title') || '').trim();
  const empty = document.querySelector('#share-empty');
  const result = document.querySelector('#share-result');
  const label = document.querySelector('#share-label');
  const urlText = document.querySelector('#share-url');
  const open = document.querySelector('#share-open');
  const copy = document.querySelector('#share-copy');
  const system = document.querySelector('#share-system');
  const status = document.querySelector('#share-status');
  const inboxPanel = document.querySelector('#inbox-panel');
  const inboxLogin = document.querySelector('#inbox-login');
  const inboxSend = document.querySelector('#inbox-send');
  const emailInput = document.querySelector('#inbox-email');
  const passwordInput = document.querySelector('#inbox-password');
  const loginButton = document.querySelector('#inbox-login-button');
  const loginStatus = document.querySelector('#inbox-login-status');
  const sendButton = document.querySelector('#inbox-send-button');
  const sendTitle = document.querySelector('#inbox-send-title');
  const sendStatus = document.querySelector('#inbox-send-status');
  const logoutButton = document.querySelector('#inbox-logout');
  const refreshButton = document.querySelector('#inbox-refresh');
  const accountLabel = document.querySelector('#inbox-account');
  const spaceButton = document.querySelector('#inbox-space-button');
  const spaceLabel = document.querySelector('#inbox-space-label');
  const spaceMenu = document.querySelector('#inbox-space-menu');
  const collectionButton = document.querySelector('#inbox-collection-button');
  const collectionLabel = document.querySelector('#inbox-collection-label');
  const collectionMenu = document.querySelector('#inbox-collection-menu');
  const newCollectionInput = document.querySelector('#inbox-new-collection');
  const linkTitleInput = document.querySelector('#inbox-link-title');
  const pickerDialog = document.querySelector('#inbox-picker');
  const pickerTitle = document.querySelector('#inbox-picker-title');
  const pickerList = document.querySelector('#inbox-picker-list');
  const pickerClose = document.querySelector('#inbox-picker-close');

  let spaces = [];
  let collections = [];
  let selectedSpace = '';
  let selectedCollection = '';

  const token = () => localStorage.getItem(TOKEN_KEY) || '';
  const email = () => localStorage.getItem(EMAIL_KEY) || '';
  const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
  };
  const closeMenus = () => {
    spaceMenu.hidden = true;
    collectionMenu.hidden = true;
    spaceButton.setAttribute('aria-expanded', 'false');
    collectionButton.setAttribute('aria-expanded', 'false');
  };
  const showLogin = () => {
    inboxLogin.hidden = false;
    inboxSend.hidden = true;
    accountLabel.textContent = '';
  };
  const showSend = () => {
    inboxLogin.hidden = true;
    inboxSend.hidden = false;
    sendButton.hidden = false;
    sendStatus.textContent = '';
    accountLabel.textContent = email() ? '(' + email() + ')' : '';
    if (!linkTitleInput.value.trim()) linkTitleInput.value = title || url;
    sendTitle.textContent = url;
  };

  const openPicker = (heading, items, selectedId, onPick) => {
    pickerTitle.textContent = heading;
    pickerList.replaceChildren();
    if (!items.length) {
      const note = document.createElement('p');
      note.className = 'share-picker-empty';
      note.textContent =
        'لا توجد خيارات متاحة. اضغط «تحديث القوائم» أو اكتب اسم مجموعة جديدة.';
      pickerList.append(note);
    } else {
      for (const item of items) {
        const option = document.createElement('button');
        option.type = 'button';
        option.className =
          'share-picker-option' + (item.id === selectedId ? ' selected' : '');
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(item.id === selectedId));
        option.textContent = item.name || item.id;
        option.addEventListener('click', () => {
          onPick(item);
          pickerDialog.close();
        });
        pickerList.append(option);
      }
    }
    pickerDialog.showModal();
  };

  const renderSpaceMenu = () => {
    spaceMenu.replaceChildren();
    if (!spaces.length) {
      const note = document.createElement('p');
      note.className = 'share-select-empty';
      note.textContent = 'لا توجد مساحات لهذا الحساب. تأكد أنك تستخدم نفس حساب المكتبة.';
      spaceMenu.append(note);
      return;
    }
    for (const space of spaces) {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'share-select-option' + (space.id === selectedSpace ? ' selected' : '');
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(space.id === selectedSpace));
      option.textContent = space.name || space.id;
      option.addEventListener('click', () => {
        selectedSpace = space.id;
        selectedCollection = '';
        spaceLabel.textContent = space.name || space.id;
        renderSpaceMenu();
        syncCollections();
        closeMenus();
      });
      spaceMenu.append(option);
    }
  };

  const renderCollectionMenu = () => {
    collectionMenu.replaceChildren();
    const list = collections.filter((c) => !selectedSpace || c.spaceId === selectedSpace);
    if (!list.length) {
      const note = document.createElement('p');
      note.className = 'share-select-empty';
      note.textContent = 'لا توجد مجموعات في هذه المساحة. اكتب اسماً في «أو مجموعة جديدة».';
      collectionMenu.append(note);
      return;
    }
    for (const collection of list) {
      const option = document.createElement('button');
      option.type = 'button';
      option.className =
        'share-select-option' + (collection.id === selectedCollection ? ' selected' : '');
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(collection.id === selectedCollection));
      option.textContent = collection.name || collection.id;
      option.addEventListener('click', () => {
        selectedCollection = collection.id;
        newCollectionInput.value = '';
        collectionLabel.textContent = collection.name || collection.id;
        renderCollectionMenu();
        closeMenus();
      });
      collectionMenu.append(option);
    }
  };

  const syncCollections = () => {
    if (newCollectionInput.value.trim()) {
      selectedCollection = '';
      collectionLabel.textContent = 'مجموعة جديدة';
      renderCollectionMenu();
      return;
    }
    const list = collections.filter((c) => !selectedSpace || c.spaceId === selectedSpace);
    if (!list.some((c) => c.id === selectedCollection)) {
      const preferred = list.find((c) => c.name === 'وارد الهاتف') || list[0];
      selectedCollection = preferred ? preferred.id : '';
    }
    collectionLabel.textContent = selectedCollection
      ? (list.find((c) => c.id === selectedCollection)?.name || 'اختر المجموعة')
      : 'اختر المجموعة';
    renderCollectionMenu();
  };

  async function loadTargets() {
    const auth = token();
    if (!auth) {
      showLogin();
      return;
    }
    sendStatus.textContent = 'جارٍ تحميل المساحات…';
    try {
      const response = await fetch(API + '/targets', {
        headers: { Authorization: 'Bearer ' + auth },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          clearSession();
          showLogin();
          throw new Error('انتهت الجلسة. سجّل الدخول مجدداً.');
        }
        throw new Error(data.error || 'تعذّر تحميل المساحات.');
      }
      spaces = Array.isArray(data.spaces) ? data.spaces : [];
      collections = Array.isArray(data.collections) ? data.collections : [];
      selectedSpace = spaces[0]?.id || '';
      selectedCollection = '';
      spaceLabel.textContent = spaces[0]?.name || 'اختر المساحة';
      syncCollections();
      renderSpaceMenu();
      sendStatus.textContent = data.encrypted
        ? 'المكتبة مشفرة؛ لا يمكن عرض القوائم من الخادم. استخدم رابط leotabs:// أو اختر مجموعة من داخل الإضافة.'
        : '';
      if (!spaces.length)
        sendStatus.textContent =
          'لا توجد مساحات لهذا الحساب. تأكد أنك تستخدم نفس حساب LeoTabs الموجود على جهاز Windows.';
    } catch (error) {
      sendStatus.textContent = error.message || 'تعذّر تحميل المساحات.';
    }
  }

  async function sendToInbox() {
    const auth = token();
    if (!auth || !url) return;
    sendStatus.textContent = 'جارٍ الإرسال…';
    sendButton.disabled = true;
    try {
      const response = await fetch(API + '/inbox', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + auth,
        },
        body: JSON.stringify({
          url,
          title: linkTitleInput.value.trim() || title || url,
          spaceId: selectedSpace,
          collectionId: selectedCollection,
          collectionName: newCollectionInput.value.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          clearSession();
          showLogin();
          throw new Error('انتهت الجلسة. سجّل الدخول مجدداً.');
        }
        throw new Error(data.error || 'تعذّر إرسال الرابط.');
      }
      sendStatus.textContent = 'تم الإرسال. افتح LeoTabs على Windows؛ سيظهر خلال دقيقة.';
      sendButton.hidden = true;
    } catch (error) {
      sendStatus.textContent = error.message || 'تعذّر إرسال الرابط.';
    } finally {
      sendButton.disabled = false;
    }
  }

  async function login() {
    const mail = emailInput.value.trim();
    const password = passwordInput.value;
    if (!mail || !password) {
      loginStatus.textContent = 'أدخل البريد الإلكتروني وكلمة المرور.';
      return;
    }
    loginButton.disabled = true;
    loginStatus.textContent = 'جارٍ تسجيل الدخول…';
    try {
      const response = await fetch(API + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: mail, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.token)
        throw new Error(data.error || 'تعذّر تسجيل الدخول.');
      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(EMAIL_KEY, mail);
      passwordInput.value = '';
      loginStatus.textContent = '';
      showSend();
      await loadTargets();
    } catch (error) {
      loginStatus.textContent = error.message || 'تعذّر تسجيل الدخول.';
    } finally {
      loginButton.disabled = false;
    }
  }

  spaceButton.addEventListener('click', () => {
    openPicker('اختر المساحة', spaces, selectedSpace, (space) => {
      selectedSpace = space.id;
      selectedCollection = '';
      spaceLabel.textContent = space.name || space.id;
      syncCollections();
    });
  });
  collectionButton.addEventListener('click', () => {
    const list = collections.filter((c) => !selectedSpace || c.spaceId === selectedSpace);
    openPicker('اختر المجموعة', list, selectedCollection, (collection) => {
      selectedCollection = collection.id;
      newCollectionInput.value = '';
      collectionLabel.textContent = collection.name || collection.id;
    });
  });
  pickerClose.addEventListener('click', () => pickerDialog.close());
  pickerDialog.addEventListener('click', (event) => {
    if (event.target === pickerDialog) pickerDialog.close();
  });
  document.addEventListener('click', closeMenus);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenus();
  });
  loginButton.addEventListener('click', login);
  passwordInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      login();
    }
  });
  sendButton.addEventListener('click', sendToInbox);
  refreshButton.addEventListener('click', loadTargets);
  logoutButton.addEventListener('click', () => {
    clearSession();
    showLogin();
    loginStatus.textContent = 'تم تسجيل الخروج.';
  });
  newCollectionInput.addEventListener('input', () => {
    if (newCollectionInput.value.trim()) {
      selectedCollection = '';
      collectionLabel.textContent = 'مجموعة جديدة';
      renderCollectionMenu();
    } else {
      syncCollections();
    }
  });

  if (!url) {
    empty.hidden = false;
    result.hidden = true;
    inboxPanel.hidden = true;
  } else {
    const deep =
      'leotabs://save?url=' +
      encodeURIComponent(url) +
      '&title=' +
      encodeURIComponent(title);
    empty.hidden = true;
    result.hidden = false;
    inboxPanel.hidden = false;
    label.textContent = title || url;
    urlText.textContent = deep;
    open.href = deep;
    const say = (message) => {
      status.textContent = message;
    };
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(deep);
        say('تم النسخ. افتحه على جهاز Windows حيث LeoTabs مثبت.');
      } catch {
        const area = document.createElement('textarea');
        area.value = deep;
        document.body.append(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        say('تم النسخ.');
      }
    });
    if (navigator.share) {
      system.hidden = false;
      system.addEventListener('click', () => {
        navigator
          .share({ title: title || 'LeoTabs', text: deep })
          .catch(() => {});
      });
    }
    if (token()) {
      showSend();
      loadTargets();
    } else {
      showLogin();
    }
  }

  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest && 'serviceWorker' in navigator) {
    const worker = new URL('sw.js', manifest.href);
    navigator.serviceWorker
      .register(worker.href, { scope: new URL('./', worker).pathname })
      .catch(() => {});
  }
})();
