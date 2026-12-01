// IndexedDB 저장소. 모든 기록은 이 기기 안에만 있다.
const DB_NAME = 'practice-log';
const DB_VER = 1;
export const STORES = ['sessions', 'recordings', 'memos', 'meta'];
let opening;

function open() {
  return (opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('sessions', { keyPath: 'date' });
      d.createObjectStore('recordings', { keyPath: 'id' }).createIndex('date', 'date');
      d.createObjectStore('memos', { keyPath: 'id' }).createIndex('date', 'date');
      d.createObjectStore('meta', { keyPath: 'key' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}

function tx(store, mode, fn) {
  return open().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    let out;
    const req = fn(t.objectStore(store));
    if (req) req.onsuccess = () => { out = req.result; };
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('저장 실패'));
  }));
}

export const db = {
  get: (s, k) => tx(s, 'readonly', (st) => st.get(k)),
  put: (s, v) => tx(s, 'readwrite', (st) => st.put(v)),
  del: (s, k) => tx(s, 'readwrite', (st) => st.delete(k)),
  all: (s) => tx(s, 'readonly', (st) => st.getAll()),
  byDate: (s, date) => tx(s, 'readonly', (st) => st.index('date').getAll(date)),
  clearAll: () => open().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(STORES, 'readwrite');
    STORES.forEach((n) => t.objectStore(n).clear());
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  })),
};

export async function getSession(date) {
  const s = (await db.get('sessions', date)) || { date };
  s.start ||= {};
  s.end ||= {};
  return s;
}

// 저장을 한 줄로 세워서 동시에 써도 내용이 사라지지 않게 한다.
let queue = Promise.resolve();
export function patchSession(date, part, patch) {
  const job = queue.then(async () => {
    const s = await getSession(date);
    s[part] = { ...s[part], ...patch };
    s.updatedAt = Date.now();
    await db.put('sessions', s);
    return s;
  });
  queue = job.catch(() => {});
  return job;
}

export async function allSessions() {
  return (await db.all('sessions')).sort((a, b) => a.date.localeCompare(b.date));
}

export function hasContent(s) {
  const st = s.start || {}, e = s.end || {};
  return !!(st.priority || st.why || e.done || e.did || e.tomorrow || st.done);
}

export async function previousTomorrow(date) {
  const list = (await allSessions()).filter((s) => s.date < date && s.end?.tomorrow);
  return list.length ? list[list.length - 1] : null;
}

export const meta = {
  get: async (k) => (await db.get('meta', k))?.value,
  set: (k, v) => db.put('meta', { key: k, value: v }),
};
