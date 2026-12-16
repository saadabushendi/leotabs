// SPDX-License-Identifier: MPL-2.0
// Bridge to the optional Windows helper that opens local paths in File Explorer.
export const EXPLORER_HOST = 'com.leotabs.explorer';

const hostMissing = (error) =>
  /native messaging host not found|host.*not found|forbidden|access.*denied/i.test(
    String(error?.message || error || ''),
  );

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function send(message, timeout, label) {
  return withTimeout(chrome.runtime.sendNativeMessage(EXPLORER_HOST, message), timeout, label);
}

const MISSING_HINT =
  'مساعد LeoTabs المحلي غير مثبّت. شغّل scripts\\install-explorer-host.ps1 مع معرّف الإضافة، ثم أعد تحميل الإضافة.';

export async function explorerStatus() {
  try {
    const response = await send({ cmd: 'ping' }, 5000, 'انتهت مهلة المساعد المحلي');
    return { installed: !!response?.ok, ...response };
  } catch (error) {
    return {
      installed: false,
      ok: false,
      error: hostMissing(error) ? 'host-missing' : 'host-error',
      message: String(error?.message || error || ''),
    };
  }
}

export async function explorerPick(type = 'folder') {
  try {
    const response = await send(
      { cmd: 'pick', type: type === 'file' ? 'file' : 'folder' },
      5 * 60 * 1000,
      'انتهت مهلة اختيار المسار',
    );
    if (response?.cancelled) return null;
    if (!response?.ok) throw new Error(response?.message || 'تعذّر اختيار المسار');
    return response;
  } catch (error) {
    if (hostMissing(error)) throw new Error(MISSING_HINT);
    throw error;
  }
}

export async function explorerOpen(path) {
  const clean = String(path || '').trim();
  if (!clean) throw new Error('مسار الملف غير صالح');
  try {
    const response = await send({ cmd: 'open', path: clean }, 15000, 'انتهت مهلة فتح المسار');
    if (!response?.ok) {
      if (response?.error === 'not-found') throw new Error('المسار غير موجود على الجهاز');
      throw new Error(response?.message || 'تعذّر فتح المسار في مستكشف الملفات');
    }
    return response;
  } catch (error) {
    if (hostMissing(error)) throw new Error(MISSING_HINT);
    throw error;
  }
}
