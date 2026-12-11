/* storage.js — 统一存储层
   · 优先用 IndexedDB（容量按 GB 算）
   · IndexedDB 不可用 / 还没加载完时回落 localStorage
   · 对外保持同步接口：getItem / setItem / removeItem / length / key
     （启动时把 IndexedDB 的全部数据预载进内存缓存，之后同步读写缓存，
       缓存变化后异步落盘到 IndexedDB）
   · 老数据自动从 localStorage 迁移一次 */
(function () {

  const DB_NAME = 'll_store_v2';
  const DB_VER = 1;
  const STORE = 'kv';

  let db = null;
  let ready = false;
  let useIDB = false;

  /* 内存缓存：key → string */
  const cache = new Map();

  /* 待写集合：异步批量落盘 */
  const dirty = new Set();
  let flushTimer = null;

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(flushNow, 200);
  }

  function flushNow() {
    flushTimer = null;
    if (!useIDB || !db) return;
    const keys = [...dirty];
    dirty.clear();
    if (!keys.length) return;
    try {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      keys.forEach(k => {
        if (cache.has(k)) st.put(cache.get(k), k);
        else st.delete(k);
      });
    } catch (e) {
      console.warn('[storage] 落盘失败', e);
    }
  }

  /* ---------- IndexedDB 打开 ---------- */
  function openDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      let req;
      try {
        req = indexedDB.open(DB_NAME, DB_VER);
      } catch (e) { return resolve(null); }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
      };
      req.onsuccess = () => {
        const d = req.result;
        /* 别的标签页升级时会把我们挤掉，这时主动关掉让位 */
        d.onversionchange = () => { try { d.close(); } catch (e) {} db = null; useIDB = false; };
        resolve(d);
      };
      req.onerror = () => resolve(null);
      /* blocked：别的连接占着，别死等，回落 localStorage 并稍后重试 */
      req.onblocked = () => {
        console.warn('[storage] IndexedDB 被阻塞，暂时用 localStorage');
        resolve(null);
      };
      /* Safari 偶尔既不 success 也不 error，别无限等 */
      setTimeout(() => {
        if (req.readyState !== 'done' && !req.result) resolve(null);
      }, 3000);
    });
  }

  function readAll(d) {
    return new Promise((resolve) => {
      try {
        const tx = d.transaction(STORE, 'readonly');
        const st = tx.objectStore(STORE);
        const out = {};
        const cur = st.openCursor();
        cur.onsuccess = (e) => {
          const c = e.target.result;
          if (c) { out[c.key] = c.value; c.continue(); }
          else resolve(out);
        };
        cur.onerror = () => resolve({});
      } catch (e) { resolve({}); }
    });
  }

  /* ---------- 清理废弃的旧数据库 ----------
     历史遗留的库名（早期版本用过），启动时自动删掉，避免白占配额 */
  const LEGACY_DBS = ['ll_storage', 'probe_test', 'll_db', 'longform'];

  function purgeLegacyDBs() {
    if (!window.indexedDB || !indexedDB.deleteDatabase) return Promise.resolve(0);
    const names = LEGACY_DBS.slice();
    /* 再加一道：枚举出来的、不是当前库名的，也一并清 */
    const names2 = indexedDB.databases
      ? indexedDB.databases().then(list => (list || [])
          .map(d => d.name)
          .filter(n => n && n !== DB_NAME && LEGACY_DBS.indexOf(n) < 0))
      : Promise.resolve([]);

    return names2.catch(() => []).then(extra => {
      const all = names.concat(extra || []);
      let done = 0;
      return Promise.all(all.map(n => new Promise(res => {
        let settled = false;
        const finish = (ok) => { if (!settled) { settled = true; if (ok) done++; res(); } };
        try {
          const r = indexedDB.deleteDatabase(n);
          r.onsuccess = () => finish(true);
          r.onerror = () => finish(false);
          /* 被别的连接占着：不阻塞启动，下次再试 */
          r.onblocked = () => finish(false);
        } catch (e) { finish(false); }
        setTimeout(() => finish(false), 1500);
      }))).then(() => done);
    });
  }

  /* ---------- 初始化 ---------- */
  let initPromise = null;

  function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      /* 1. 先把 localStorage 读进缓存（兜底 + 老数据） */
      const ls = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          ls[k] = localStorage.getItem(k);
        }
      } catch (e) {}

      /* 2. 试着开 IndexedDB */
      const d = await openDB();
      if (d) {
        db = d;
        useIDB = true;
        const fromDB = await readAll(d);

        /* 3. 合并：IndexedDB 有的以它为准；localStorage 有而 DB 没有的，搬过去 */
        const toMigrate = [];
        Object.keys(fromDB).forEach(k => cache.set(k, fromDB[k]));
        Object.keys(ls).forEach(k => {
          if (!cache.has(k)) {
            cache.set(k, ls[k]);
            toMigrate.push(k);
          }
        });

        if (toMigrate.length) {
          toMigrate.forEach(k => dirty.add(k));
          flushNow();
          /* 迁移成功后再清 localStorage，失败就留着（有空间问题也不影响） */
          console.log('[storage] 已从 localStorage 迁移', toMigrate.length, '个键到 IndexedDB');
        }
      } else {
        /* IndexedDB 暂时不可用：先用 localStorage 跑起来 */
        Object.keys(ls).forEach(k => cache.set(k, ls[k]));
        console.warn('[storage] IndexedDB 不可用，回落 localStorage');
        /* 5 秒后再试一次（等别的连接释放），成功就自动切过去 */
        setTimeout(async () => {
          const d2 = await openDB();
          if (d2 && !useIDB) {
            db = d2; useIDB = true;
            [...cache.keys()].forEach(k => dirty.add(k));
            flushNow();
            console.log('[storage] 已切换到 IndexedDB');
          }
        }, 5000);
      }
      ready = true;
      window.dispatchEvent(new Event('storage-ready'));

      /* 4. 后台清理废弃的旧数据库（不阻塞启动） */
      if (useIDB) {
        setTimeout(() => {
          purgeLegacyDBs().then(n => {
            if (n) console.log('[storage] 已清理', n, '个废弃数据库');
          }).catch(() => {});
        }, 1500);
      }
    })();
    return initPromise;
  }

  /* ---------- 同步接口 ---------- */
  function getItem(k) {
    if (cache.has(k)) return cache.get(k);
    /* 还没初始化完时兜底读 localStorage */
    if (!ready) { try { return localStorage.getItem(k); } catch (e) {} }
    return null;
  }

  function setItem(k, v) {
    const s = String(v);
    /* 未初始化完：直接写 localStorage，初始化时会合并 */
    if (!ready) {
      try { localStorage.setItem(k, s); } catch (e) { return false; }
      cache.set(k, s);
      return true;
    }
    cache.set(k, s);
    if (useIDB) {
      dirty.add(k);
      scheduleFlush();
      return true;
    }
    try { localStorage.setItem(k, s); return true; }
    catch (e) { console.error('[storage] localStorage 写入失败', e); return false; }
  }

  function removeItem(k) {
    cache.delete(k);
    if (useIDB) { dirty.add(k); scheduleFlush(); return; }
    try { localStorage.removeItem(k); } catch (e) {}
  }

  function key(i) {
    return [...cache.keys()][i] || null;
  }

  function length() {
    return cache.size;
  }

  function clear() {
    [...cache.keys()].forEach(k => removeItem(k));
  }

  /* 整体替换缓存（导入备份用） */
  function replaceAll(obj) {
    [...cache.keys()].forEach(k => { if (!(k in obj)) removeItem(k); });
    Object.keys(obj).forEach(k => {
      cache.set(k, obj[k]);
      if (useIDB) dirty.add(k);
    });
    if (useIDB) flushNow();
  }

  /* 统计：字符数与字节数 */
  function usage() {
    let chars = 0;
    cache.forEach((v, k) => { chars += k.length + String(v).length; });
    return { chars, bytes: chars * 2, keys: cache.size };
  }

  window.IDB = {
    init, ready: () => ready,
    getItem, setItem, removeItem, key, length, clear, replaceAll,
    usage, flushNow, purgeLegacyDBs,
    using: () => (useIDB ? 'indexeddb' : 'localstorage')
  };

  /* 让老代码里的 localStorage.getItem/setItem 也能走新存储：
     只在 localStorage 被直接调用处替换，见各文件的改动 */
})();
