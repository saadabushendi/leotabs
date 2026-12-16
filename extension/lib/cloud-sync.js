// SPDX-License-Identifier: MPL-2.0
export const CLOUD_API_URL = 'https://br-damp-queen-bhp4zqpg-api.compute.c-10.eu-central-1.aws.neon.tech';
export const CLOUD_ORIGIN = CLOUD_API_URL + '/*';
const SESSION_KEY = 'cloudSession';

export async function readCloudSession(storage) {
  const saved = await storage.get(SESSION_KEY);
  return saved?.[SESSION_KEY] || null;
}

export async function saveCloudSession(storage, session) {
  await storage.set({ [SESSION_KEY]: session });
  return session;
}

export async function clearCloudSession(storage) {
  await storage.remove(SESSION_KEY);
}

async function cloudFetch(path, { method = 'GET', token, body } = {}, fetcher = fetch) {
  let response;
  try {
    response = await fetcher(`${CLOUD_API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError')
      throw new Error('انتهت مهلة الاتصال بالخادم. حاول مجدداً.');
    throw new Error('تعذّر الاتصال بخادم المزامنة. تحقق من الإنترنت.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `فشل الطلب (${response.status})`);
  return data;
}

export async function registerAccount({ email, password, name }, fetcher = fetch) {
  return cloudFetch('/auth/register', { method: 'POST', body: { email, password, name } }, fetcher);
}

export async function loginAccount({ email, password }, fetcher = fetch) {
  return cloudFetch('/auth/login', { method: 'POST', body: { email, password } }, fetcher);
}

export async function logoutAccount(token, fetcher = fetch) {
  if (!token) return;
  await cloudFetch('/auth/logout', { method: 'POST', token }, fetcher).catch(() => {});
}

export async function pushLibrary(token, state, favicons = {}, fetcher = fetch) {
  return cloudFetch(
    '/sync',
    {
      method: 'PUT',
      token,
      body: { spaces: state.spaces, collections: state.collections, favicons },
    },
    fetcher,
  );
}

// The server only requires arrays, so an encrypted envelope travels in
// `collections` and never exposes spaces, links or notes.
export async function pushEncryptedLibrary(token, envelope, fetcher = fetch) {
  return cloudFetch(
    '/sync',
    {
      method: 'PUT',
      token,
      body: { spaces: [], collections: [envelope], favicons: {} },
    },
    fetcher,
  );
}

export async function pullLibrary(token, fetcher = fetch) {
  return cloudFetch('/sync', { method: 'GET', token }, fetcher);
}

export async function pullInbox(token, fetcher = fetch) {
  return cloudFetch('/inbox', { method: 'GET', token }, fetcher);
}

export async function ackInbox(token, ids, fetcher = fetch) {
  return cloudFetch('/inbox/ack', { method: 'POST', token, body: { ids } }, fetcher);
}
