(() => {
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

  if (!url) {
    empty.hidden = false;
    result.hidden = true;
  } else {
    const deep =
      'leotabs://save?url=' +
      encodeURIComponent(url) +
      '&title=' +
      encodeURIComponent(title);
    empty.hidden = true;
    result.hidden = false;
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
  }

  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest && 'serviceWorker' in navigator) {
    const worker = new URL('sw.js', manifest.href);
    navigator.serviceWorker
      .register(worker.href, { scope: new URL('./', worker).pathname })
      .catch(() => {});
  }
})();
