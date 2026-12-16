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
  const spaceSelect = document.querySelector('#inbox-space');
  const collectionSelect = document.querySelector('#inbox-collection');
  const newCollectionInput = document.querySelector('#inbox-new-collection');

  const token = () => localStorage.getItem(TOKEN_KEY) || '';
  const showLogin = () => {
    inboxLogin.hidden = false;
    inboxSend.hidden = true;
  };
  const showSend = () => {
    inboxLogin.hidden = true;
    inboxSend.hidden = false;
    sendButton.hidden = false;
    sendStatus.textContent = '';
    sendTitle.textContent = title || url;
  };
  const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
  };

  async function sendToInbox() {
    const auth = token();
    if (!auth || !url) return;
    sendStatus.textContent = 'Sending…';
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
          title,
          spaceId: spaceSelect.value || '',
          collectionId: collectionSelect.value || '',
          collectionName: newCollectionInput.value.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          clearSession();
          showLogin();
          throw new Error('Session expired. Sign in again.');
        }
        throw new Error(data.error || 'Send failed');
      }
      sendStatus.textContent =
        'Sent. Open LeoTabs on Windows; it will appear under the mobile inbox within a minute.';
      sendButton.hidden = true;
    } catch (error) {
      sendStatus.textContent = error.message || 'Send failed';
    } finally {
      sendButton.disabled = false;
    }
  }

  async function loadTargets() {
    const auth = token();
    if (!auth) return;
    spaceSelect.replaceChildren();
    collectionSelect.replaceChildren();
    try {
      const response = await fetch(API + '/targets', {
        headers: { Authorization: 'Bearer ' + auth },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          clearSession();
          showLogin();
          throw new Error('Session expired. Sign in again.');
        }
        throw new Error(data.error || 'Could not load spaces');
      }
      if (data.encrypted) {
        sendStatus.textContent =
          'This library is encrypted. Use the copy link fallback or choose a collection from the extension.';
      }
      const spaces = Array.isArray(data.spaces) ? data.spaces : [];
      const collections = Array.isArray(data.collections) ? data.collections : [];
      for (const space of spaces)
        spaceSelect.append(new Option(space.name || space.id, space.id));
      const syncCollections = () => {
        const spaceId = spaceSelect.value;
        collectionSelect.replaceChildren();
        for (const collection of collections.filter(
          (c) => !spaceId || c.spaceId === spaceId,
        ))
          collectionSelect.append(
            new Option(collection.name || collection.id, collection.id),
          );
        const preferred = collections.find(
          (c) => c.name === 'وارد الهاتف' && (!spaceId || c.spaceId === spaceId),
        );
        if (preferred) collectionSelect.value = preferred.id;
        if (!collectionSelect.options.length) newCollectionInput.value = 'وارد الهاتف';
      };
      spaceSelect.onchange = syncCollections;
      syncCollections();
    } catch (error) {
      sendStatus.textContent = error.message || 'Could not load spaces';
    }
  }

  async function login() {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email || !password) {
      loginStatus.textContent = 'Enter email and password.';
      return;
    }
    loginButton.disabled = true;
    loginStatus.textContent = 'Signing in…';
    try {
      const response = await fetch(API + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.token)
        throw new Error(data.error || 'Sign in failed');
      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(EMAIL_KEY, email);
      passwordInput.value = '';
      loginStatus.textContent = '';
      showSend();
      await loadTargets();
    } catch (error) {
      loginStatus.textContent = error.message || 'Sign in failed';
    } finally {
      loginButton.disabled = false;
    }
  }

  loginButton.addEventListener('click', login);
  passwordInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      login();
    }
  });
  sendButton.addEventListener('click', sendToInbox);
  logoutButton.addEventListener('click', () => {
    clearSession();
    showLogin();
    loginStatus.textContent = 'Signed out.';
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
        say('Copied. Open it on the Windows PC where LeoTabs is installed.');
      } catch {
        const area = document.createElement('textarea');
        area.value = deep;
        document.body.append(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        say('Copied.');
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
