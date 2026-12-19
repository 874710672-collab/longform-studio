/* bookstore.js — 长篇工坊数据层：book / unit / facts / foreshadow / spine
   复用短篇工坊的 Store（配置、项目列表），新增长篇模型。 */
(function () {
  const K_BOOKS = 'll_books_v1';
  const K_CUR = 'll_cur_v1';
  const K_UNIT = 'll_unit_v1';   // 当前查看的单元

  function loadJSON(k, d) {
    try { const s = IDB.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; }
  }
  function saveJSON(k, v) {
    try { IDB.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { console.error(e); return false; }
  }
  function uid(p) { return (p || 'u') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* 档位：沿用短篇三档 */
  const TIERS = {
    s: { name: '小', min: 3000, max: 5000, parts: 3, beats: [2, 3] },
    m: { name: '中', min: 8000, max: 12000, parts: 5, beats: [4, 7] },
    l: { name: '大', min: 15000, max: 20000, parts: 7, beats: [8, 12] }
  };

  /* 每个 beat 折算字数：用于「内容 vs 字数」的机械校验 */
  const BEAT_LO = 1500;
  const BEAT_HI = 2000;

  function tierWords(tier) {
    const t = TIERS[tier] || TIERS.m;
    return { min: t.min, max: t.max, parts: t.parts };
  }

  /* 依据 beats 数给出容量诊断 */
  function capacityCheck(beats, tier) {
    const t = TIERS[tier] || TIERS.m;
    const lo = beats * BEAT_LO, hi = beats * BEAT_HI;
    if (!beats) return { level: 'ok', msg: '未设 beats 数，无法校验容量' };
    if (hi > t.max && lo > t.max) {
      return { level: 'dense', msg: `内容太密：${beats} 个事件约需 ${lo}-${hi} 字，超过「${t.name}」档上限 ${t.max} 字。建议升档或拆成两个单元` };
    }
    if (lo < t.min && hi < t.min) {
      return { level: 'thin', msg: `内容撑不住：${beats} 个事件约需 ${lo}-${hi} 字，撑不满「${t.name}」档下限 ${t.min} 字。建议降档或与相邻单元合并` };
    }
    return { level: 'ok', msg: `容量合适：${beats} 个事件约需 ${lo}-${hi} 字，「${t.name}」档 ${t.min}-${t.max} 字` };
  }

  /* ---------------- 单元 ---------------- */
  function newUnit(bookId, idx, opt) {
    opt = opt || {};
    const tier = opt.tier || 'm';
    return {
      id: uid('n'),
      bookId, idx,
      kind: opt.kind || 'main',
      tier,
      beats: opt.beats || (tier === 's' ? 2 : tier === 'l' ? 8 : 5),
      title: opt.title || ('第' + (idx + 1) + '篇'),
      spineAt: opt.spineAt != null ? opt.spineAt : (opt.kind === 'side' ? -1 : idx),
      gridId: opt.gridId || '',      // 绑定的推进表格子 id（主线用）
      orphan: false,                  // 格子已被删掉时置 true
      plants: [], pays: [],
      relayIn: '',
      readerKnowledge: '',
      chapterLabel: '',
      mergedFrom: [],
      stale: false,
      staleReason: '',
      steps: {
        topic:   { status: 'idle', versions: [], sel: 0, feedback: '' },
        setting: { status: 'idle', versions: [], sel: 0, feedback: '' },
        outline: { status: 'idle', versions: [], sel: 0, feedback: '' },
        draft:   { status: 'idle', versions: [], sel: 0, feedback: '', parts: [], partIdx: 0 },
        polish:  { status: 'idle', versions: [], sel: 0, feedback: '' },
        relay:   { status: 'idle', versions: [], sel: 0, feedback: '' }
      }
    };
  }

  const UNIT_STEPS = ['topic', 'setting', 'outline', 'draft', 'polish', 'relay'];
  const UNIT_STEP_NAME = {
    topic: '单元立意', setting: '出场配置', outline: '分节大纲',
    draft: '分节正文', polish: '润色成稿', relay: '交棒单'
  };

  function migrateUnit(u) {
    if (!u || typeof u !== 'object') return u;
    if (!TIERS[u.tier]) u.tier = 'm';
    if (!u.kind) u.kind = 'main';
    if (typeof u.beats !== 'number') u.beats = 5;
    if (!Array.isArray(u.plants)) u.plants = [];
    if (!Array.isArray(u.pays)) u.pays = [];
    if (!Array.isArray(u.mergedFrom)) u.mergedFrom = [];
    if (typeof u.gridId !== 'string') u.gridId = '';
    if (typeof u.orphan !== 'boolean') u.orphan = false;
    if (typeof u.relayIn !== 'string') u.relayIn = '';
    if (typeof u.stale !== 'boolean') u.stale = false;
    if (!u.steps || typeof u.steps !== 'object') u.steps = {};
    UNIT_STEPS.forEach(k => {
      const d = { status: 'idle', versions: [], sel: 0, feedback: '' };
      if (k === 'draft') { d.parts = []; d.partIdx = 0; }
      const o = u.steps[k] || (u.steps[k] = {});
      Object.keys(d).forEach(key => { if (o[key] === undefined) o[key] = d[key]; });
      if (!Array.isArray(o.versions)) o.versions = [];
      if (o.sel == null) o.sel = 0;
      if (o.versions.length && (o.sel < 0 || o.sel >= o.versions.length)) o.sel = o.versions.length - 1;
      if (k === 'draft' && !Array.isArray(o.parts)) o.parts = [];
    });
    return u;
  }

  /* ---------------- 书 ---------------- */
  function newBook() {
    return {
      id: uid('b'),
      type: 'book',
      title: '未命名长篇',
      target: 380000,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      brief: { genre: '', tags: '', idea: '', pov: '第三人称', avoid: '' },
      facts: { people: [], world: [], items: [], anchors: [] },
      spine: [],
      stages: [],               // 三级推进（固定 3 个）
      volumes: [],              // 卷结构（含所属级与格范围）
      foreshadow: [],
      units: [],
      readerKnowledge: [],
      fsSeq: 0,
      drafts: {},               // 每稿独立数据 { draftId: { spine, units, unitId } }
      activeDraftId: null,      // 当前活动的稿（推进表版本用）
      draftPads: [{ id: 'dp0', name: '稿1', text: '' }],  // 草稿本（悬浮框）
      activePadId: 'dp0',       // 当前活动的草稿本
      level: 'book',            // book | units | unit
      bookStep: 'book',         // book | cast | spine
      unitId: null,
      history: [],
      steps: {
        book:  { status: 'idle', versions: [], sel: 0, feedback: '' },
        cast:  { status: 'idle', versions: [], sel: 0, feedback: '' },
        spine: { status: 'idle', versions: [], sel: 0, feedback: '' },
        audit: { status: 'idle', versions: [], sel: 0, feedback: '' }
      }
    };
  }

  const BOOK_STEPS = ['book', 'cast', 'spine'];
  const BOOK_STEP_NAME = { book: '全书总纲', cast: '人物总表', spine: '主线推进表' };

  function migrateBook(b) {
    if (!b || typeof b !== 'object') return b;
    const d = newBook();
    if (b.type !== 'book') b.type = 'book';
    if (!b.brief || typeof b.brief !== 'object') b.brief = d.brief;
    Object.keys(d.brief).forEach(k => { if (b.brief[k] === undefined) b.brief[k] = d.brief[k]; });
    if (!b.facts || typeof b.facts !== 'object') b.facts = d.facts;
    ['people', 'world', 'items', 'anchors'].forEach(k => {
      if (!Array.isArray(b.facts[k])) b.facts[k] = [];
    });
    /* 人物字段补齐：口头禅默认空串（老数据零影响） */
    b.facts.people.forEach(pp => {
      if (typeof pp.catchphrase !== 'string') pp.catchphrase = '';
      /* 人物心智：经历与候选，默认空数组（老数据零影响） */
      if (!Array.isArray(pp.past)) pp.past = [];
      if (!Array.isArray(pp.pastPending)) pp.pastPending = [];
      /* 能力/技能变化（交棒单提取），默认空数组 */
      if (!Array.isArray(pp.abilities)) pp.abilities = [];
      /* 表现样本（正文片段） */
      if (!Array.isArray(pp.samples)) pp.samples = [];
    });
    /* 心智开关，默认关闭（老书打开即关闭，不影响原有流程） */
    if (!b.mindCfg || typeof b.mindCfg !== 'object') {
      b.mindCfg = { on: false, unitOverride: {} };
    }
    if (typeof b.mindCfg.on !== 'boolean') b.mindCfg.on = false;
    if (!b.mindCfg.unitOverride || typeof b.mindCfg.unitOverride !== 'object') {
      b.mindCfg.unitOverride = {};
    }
    /* 关键道具字段补齐 */
    b.facts.items.forEach((it, i) => {
      if (!it.id) it.id = 'it' + (i + 1);
      if (!Array.isArray(it.useUnits)) it.useUnits = [];
      if (!it.state) it.state = '完好';
      if (it.holder === undefined) it.holder = '';
      if (it.origin === undefined) it.origin = '';
      if (it.note === undefined) it.note = '';
    });
    ['spine', 'foreshadow', 'units', 'readerKnowledge', 'history', 'stages', 'volumes'].forEach(k => {
      if (!Array.isArray(b[k])) b[k] = [];
    });
    b.units.forEach(migrateUnit);
    /* 牌面：每个单元一个数组，默认空（空＝不注入） */
    b.units.forEach(uu => {
      if (!Array.isArray(uu.sceneCards)) uu.sceneCards = [];
    });
    /* 推进表格子补 id，单元补 gridId（兼容老数据） */
    if (window.GRID) GRID.migrate(b);
    /* 每稿独立单元列表（兼容老数据） */
    if (window.DRAFTS) DRAFTS.migrate(b);
    if (typeof b.fsSeq !== 'number') b.fsSeq = b.foreshadow.length;
    /* 人物表现样本是否注入 AI（默认关） */
    if (!b.sampleCfg || typeof b.sampleCfg !== 'object') b.sampleCfg = { on: false };
    if (typeof b.sampleCfg.on !== 'boolean') b.sampleCfg.on = false;

    /* 人物能力是否注入 AI（默认关） */
    if (!b.abilityCfg || typeof b.abilityCfg !== 'object') b.abilityCfg = { on: false };
    if (typeof b.abilityCfg.on !== 'boolean') b.abilityCfg.on = false;

    /* 发散构想历史（独立页面用），默认空数组 */
    if (!Array.isArray(b.ideas)) b.ideas = [];
    b.ideas.forEach((it, i) => {
      if (!it.id) it.id = 'id' + i;
      if (typeof it.text !== 'string') it.text = '';
      if (!it.at) it.at = 0;
      if (typeof it.used !== 'boolean') it.used = false;
    });

    /* 草稿本：老数据只有单个 draftPad 字符串，迁移成 draftPads 数组第一条 */
    if (!Array.isArray(b.draftPads)) {
      b.draftPads = [];
      if (typeof b.draftPad === 'string' && b.draftPad.trim()) {
        b.draftPads.push({ id: 'dp0', name: '稿1', text: b.draftPad });
      }
      delete b.draftPad;
    }
    if (!b.draftPads.length) b.draftPads.push({ id: 'dp0', name: '稿1', text: '' });
    b.draftPads.forEach((pd, i) => {
      if (!pd.id) pd.id = 'dp' + i;
      if (typeof pd.text !== 'string') pd.text = '';
      if (!pd.name) pd.name = '稿' + (i + 1);
    });
    if (!b.activePadId || !b.draftPads.some(x => x.id === b.activePadId)) {
      b.activePadId = b.draftPads[0].id;
    }
    if (!b.level) b.level = 'book';
    if (!b.bookStep) b.bookStep = 'book';
    if (!b.steps || typeof b.steps !== 'object') b.steps = {};
    ['book', 'cast', 'spine', 'audit'].forEach(k => {
      const dd = { status: 'idle', versions: [], sel: 0, feedback: '' };
      const o = b.steps[k] || (b.steps[k] = {});
      Object.keys(dd).forEach(key => { if (o[key] === undefined) o[key] = dd[key]; });
      if (!Array.isArray(o.versions)) o.versions = [];
      if (o.sel == null) o.sel = 0;
      if (o.versions.length && (o.sel < 0 || o.sel >= o.versions.length)) o.sel = o.versions.length - 1;
    });
    if (typeof b.target !== 'number') b.target = 380000;
    if (typeof b.title !== 'string') b.title = '未命名长篇';
    return b;
  }

  /* ---------- 分本存储 ----------
     以前所有书塞在一个 key（ll_books_v1）里，保存任意一本都要把
     全部书重新序列化（几 MB → 上百 MB 的写入放大）。
     现在：
       · ll_idx_v1  ：只存书的轻量索引 [{id,title,target,updatedAt,...}]，几十 KB
       · ll_book_<id>：每本书单独一个 key，保存只写这一本
     all() 仍返回完整数组（按需从各自 key 读出），接口不变。 */

  const K_IDX = 'll_idx_v1';
  const BOOK_PREFIX = 'll_book_';

  function bookKey(id) { return BOOK_PREFIX + id; }

  /* 轻量索引条目 */
  function idxEntry(b) {
    return {
      id: b.id,
      title: b.title,
      target: b.target || 0,
      updatedAt: b.updatedAt || 0,
      unitCount: (b.units || []).length,
      doneCount: (b.units || []).filter(u => u.steps && u.steps.polish && u.steps.polish.status === 'done').length,
      words: (b.units || []).reduce((a, u) => {
        const d = u.steps && u.steps.draft;
        const p = u.steps && u.steps.polish;
        return a + ((p && p.versions && p.versions[p.sel]) ? String(p.versions[p.sel].text || '').length
          : (d && d.parts ? d.parts.filter(Boolean).reduce((x, q) => x + String(q.body || '').length, 0) : 0));
      }, 0)
    };
  }

  function loadIndex() {
    let idx = loadJSON(K_IDX, null);
    if (Array.isArray(idx)) return idx;
    /* 首次：从旧的整包 key 迁移过来 */
    const old = loadJSON(K_BOOKS, null);
    if (Array.isArray(old) && old.length) {
      idx = [];
      old.forEach(b => {
        if (!b || !b.id) return;
        try { IDB.setItem(bookKey(b.id), JSON.stringify(b)); } catch (e) {}
        idx.push(idxEntry(b));
      });
      saveJSON(K_IDX, idx);
      /* 迁移完成：删掉整包，释放空间 */
      IDB.removeItem(K_BOOKS);
      return idx;
    }
    return [];
  }

  function saveIndex(idx) {
    try { return saveJSON(K_IDX, idx); } catch (e) { return false; }
  }

  /* 上一次写入的内容缓存，用于跳过无变化的重复写入 */
  let lastSaved = null;

  const Books = {
    /* 轻量索引（不带正文） */
    index() { return loadIndex(); },

    all() {
      const idx = loadIndex();
      const out = [];
      idx.forEach(e => {
        const b = loadJSON(bookKey(e.id), null);
        if (b && b.id) out.push(migrateBook(b));
      });
      /* 索引里有但数据丢了的，清掉 */
      if (out.length !== idx.length) {
        saveIndex(out.map(idxEntry));
      }
      return out;
    },

    currentId() { return IDB.getItem(K_CUR) || null; },
    setCurrent(id) { IDB.setItem(K_CUR, id); },

    get(id) {
      if (!id) return null;
      const b = loadJSON(bookKey(id), null);
      return b && b.id ? migrateBook(b) : null;
    },

    current() { return this.get(this.currentId()); },

    /* 保存单本：只写这一本 + 更新索引，不再全量重写。
       内容没变时直接跳过——避免 IndexedDB 反复覆盖大对象产生的空间放大 */
    save(b) {
      if (!b || !b.id) return false;
      let json;
      try { json = JSON.stringify(b, (k, v) => (k === 'updatedAt' ? undefined : v)); }
      catch (e) { return false; }
      /* 用去掉 updatedAt 的内容做比对，避免时间戳差异导致误判 */
      if (lastSaved && lastSaved.id === b.id && lastSaved.json === json) {
        return true;
      }
      b.updatedAt = Date.now();
      const ok = saveJSON(bookKey(b.id), b);
      if (!ok) return false;
      lastSaved = { id: b.id, json };
      const idx = loadIndex();
      const i = idx.findIndex(x => x.id === b.id);
      const e = idxEntry(b);
      if (i >= 0) idx[i] = e; else idx.unshift(e);
      saveIndex(idx);
      return true;
    },

    /* 只更新索引里的统计（标题/字数等），不重写整本书 */
    touchIndex(b) {
      if (!b || !b.id) return;
      const idx = loadIndex();
      const i = idx.findIndex(x => x.id === b.id);
      const e = idxEntry(b);
      if (i >= 0) {
        /* 保留原有的更新时间（正文没变） */
        e.updatedAt = idx[i].updatedAt || e.updatedAt;
        idx[i] = e;
      } else {
        idx.unshift(e);
      }
      saveIndex(idx);
    },

    remove(id) {
      IDB.removeItem(bookKey(id));
      const idx = loadIndex().filter(x => x.id !== id);
      saveIndex(idx);
      if (this.currentId() === id) {
        if (idx[0]) this.setCurrent(idx[0].id); else IDB.removeItem(K_CUR);
      }
    },
    /* 调整书架顺序：ids 是新的书 id 顺序（只重排索引数组，不重写书内容） */
    reorder(ids) {
      if (!Array.isArray(ids)) return false;
      const idx = loadIndex();
      const byId = new Map(idx.map(e => [e.id, e]));
      const out = [];
      ids.forEach(id => { if (byId.has(id)) { out.push(byId.get(id)); byId.delete(id); } });
      /* 剩下的（ids 里没有的）接在后面，避免丢失 */
      byId.forEach(e => out.push(e));
      saveIndex(out);
      return true;
    },

    /* 当前单元 */
    curUnit(b) {
      if (!b) return null;
      return b.units.find(u => u.id === b.unitId) || null;
    },
    saveUnitId(id) { IDB.setItem(K_UNIT, id || ''); },
    lastUnitId() { return IDB.getItem(K_UNIT) || ''; },

    newBook, newUnit, migrateBook, migrateUnit, uid,
    pushHistory(b, action, detail) {
      b.history.unshift({ at: Date.now(), action, detail: detail || '' });
      if (b.history.length > 200) b.history.length = 200;
    }
  };

  window.Books = Books;
  window.LT = { TIERS, UNIT_STEPS, UNIT_STEP_NAME, BOOK_STEPS, BOOK_STEP_NAME, BEAT_LO, BEAT_HI, tierWords, capacityCheck, uid };
})();
