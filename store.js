/* store.js — 数据层：本地存储、项目模型、配置 */
(function () {
  const K_CFG = 'ts_cfg_v1';
  const K_PROJ = 'ts_projects_v1';
  const K_CUR = 'ts_cur_v1';

  const DEFAULT_CFG = {
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    apiKey: '',
    model: 'doubao-seed-2-1-lite-260915',
    temperature: 0.9,
    cards: 1,          // 每次生成几条候选
    stream: true,
    maxTokens: 32000,
    noThinking: true   // 豆包 seed 系列默认开深度思考，这里默认关掉
  };

  function loadJSON(k, d) {
    try { const s = IDB.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; }
  }
  function saveJSON(k, v) {
    try { IDB.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { console.error(e); return false; }
  }

  /* ---------- 多接口槽位 ----------
     存储结构：{ slots: [ {name,baseUrl,apiKey,model,...}, ... ], active: 0, 公共参数... }
     对外 cfg() 仍返回扁平结构（= 当前激活槽位 + 公共参数），
     这样 API.chat 等所有调用点都不用改。 */
  const SLOT_KEYS = ['name', 'baseUrl', 'apiKey', 'model'];

  function emptySlot(n) {
    return Object.assign({}, DEFAULT_CFG, { name: '接口' + n });
  }

  /* 把旧版扁平配置迁移成 slots 结构 */
  function migrateCfg(raw) {
    if (!raw || typeof raw !== 'object') raw = {};
    if (Array.isArray(raw.slots) && raw.slots.length) {
      raw.slots.forEach((sl, i) => {
        if (!sl.name) sl.name = '接口' + (i + 1);
        ['baseUrl', 'apiKey', 'model'].forEach(k => { if (typeof sl[k] !== 'string') sl[k] = ''; });
      });
      if (!Number.isInteger(raw.active) || raw.active < 0 || raw.active >= raw.slots.length) raw.active = 0;
      return raw;
    }
    /* 旧版：所有字段扁平的 */
    const slot = {
      name: '接口1',
      baseUrl: raw.baseUrl || DEFAULT_CFG.baseUrl,
      apiKey: raw.apiKey || '',
      model: raw.model || DEFAULT_CFG.model
    };
    const rest = Object.assign({}, raw);
    ['baseUrl', 'apiKey', 'model', 'name'].forEach(k => delete rest[k]);
    return Object.assign({}, rest, { slots: [slot, emptySlot(2)], active: 0 });
  }

  const Store = {
    /* 原始配置（带 slots） */
    rawCfg() { return migrateCfg(loadJSON(K_CFG, {})); },

    /* 对外：扁平配置 = 当前激活槽位 + 公共参数 */
    cfg() {
      const raw = this.rawCfg();
      const slot = raw.slots[raw.active] || raw.slots[0] || {};
      const out = Object.assign({}, DEFAULT_CFG, raw);
      delete out.slots; delete out.active;
      SLOT_KEYS.forEach(k => {
        if (k === 'name') return;
        out[k] = slot[k] != null ? slot[k] : DEFAULT_CFG[k];
      });
      return out;
    },

    /* 兼容旧用法：patch 里有 baseUrl/apiKey/model 就写进当前槽位，其余进公共参数 */
    setCfg(patch) {
      const raw = this.rawCfg();
      const slot = raw.slots[raw.active];
      const common = {};
      Object.keys(patch || {}).forEach(k => {
        if (SLOT_KEYS.indexOf(k) >= 0 && k !== 'name') slot[k] = patch[k];
        else common[k] = patch[k];
      });
      Object.assign(raw, common);
      saveJSON(K_CFG, raw);
      return this.cfg();
    },

    /* 槽位操作 */
    slots() { return this.rawCfg().slots; },
    activeSlot() { const r = this.rawCfg(); return r.active; },
    setSlot(i, patch) {
      const raw = this.rawCfg();
      if (!raw.slots[i]) return this.cfg();
      Object.assign(raw.slots[i], patch || {});
      saveJSON(K_CFG, raw);
      return this.cfg();
    },
    setActive(i) {
      const raw = this.rawCfg();
      if (!(i >= 0 && i < raw.slots.length)) return this.cfg();
      raw.active = i;
      saveJSON(K_CFG, raw);
      return this.cfg();
    },
    slotName(i) {
      const raw = this.rawCfg();
      const s = raw.slots[i];
      return s ? (s.name || ('接口' + (i + 1))) : '';
    },
    /* 新增一个空槽位，返回它的下标 */
    addSlot(name) {
      const raw = this.rawCfg();
      /* 默认名取「接口N」里没被占用的最小 N，避免删过之后重名 */
      let nm = name;
      if (!nm) {
        const used = new Set(raw.slots.map(x => x.name));
        let n = 1;
        while (used.has('接口' + n)) n++;
        nm = '接口' + n;
      }
      raw.slots.push({ name: nm, baseUrl: '', apiKey: '', model: '' });
      saveJSON(K_CFG, raw);
      return raw.slots.length - 1;
    },
    /* 删除槽位；不允许删掉最后一个，也不允许删当前使用中的 */
    removeSlot(i) {
      const raw = this.rawCfg();
      if (!(i >= 0 && i < raw.slots.length)) return { ok: false, msg: '不存在' };
      if (raw.slots.length <= 1) return { ok: false, msg: '至少留一个接口' };
      if (raw.active === i) return { ok: false, msg: '这是正在使用的接口，请先切到别的再删' };
      raw.slots.splice(i, 1);
      /* active 是下标，删的位置在当前之前要左移 */
      if (raw.active > i) raw.active -= 1;
      saveJSON(K_CFG, raw);
      return { ok: true, active: raw.active };
    },

    projects() { const l = loadJSON(K_PROJ, []); if (!Array.isArray(l)) return []; l.forEach(migrate); return l; },
    currentId() { return IDB.getItem(K_CUR) || null; },
    setCurrent(id) { IDB.setItem(K_CUR, id); },
    get(id) {
      const p = this.projects().find(x => x.id === id);
      return p ? migrate(p) : null;
    },
    current() { return this.get(this.currentId()); },
    save(p) {
      p.updatedAt = Date.now();
      // 直接改存储里的那条，不再整体覆盖（避免把别处刚改的字段冲掉）
      const list = this.projects();
      const i = list.findIndex(x => x.id === p.id);
      const prev = i >= 0 ? list[i] : {};
      // p 就是最新数据，直接用 p 写入，不做跨对象回写（回写会替换 steps 引用，
      // 导致正在执行的生成流程持有的 s 指向废弃对象，新版本写了却看不到）
      if (i >= 0) list[i] = p; else list.unshift(p);
      return saveJSON(K_PROJ, list);
    },
    remove(id) {
      const list = this.projects().filter(p => p.id !== id);
      saveJSON(K_PROJ, list);
      if (this.currentId() === id) {
        if (list[0]) this.setCurrent(list[0].id); else IDB.removeItem(K_CUR);
      }
    }
  };

  /* ---------- 项目模型 ---------- */
  const STEPS = ['topic', 'setting', 'outline', 'draft', 'polish', 'manual'];
  const STEP_NAME = { topic: '选题立意', setting: '设定人设', outline: '分节大纲', draft: '分节正文', polish: '润色成稿', manual: '人工修改' };
  const TIERS = {
    s: { name: '短篇·小', min: 3000, max: 5000, parts: 3 },
    m: { name: '短篇·中', min: 8000, max: 12000, parts: 5 },
    l: { name: '短篇·大', min: 15000, max: 20000, parts: 7 }
  };

  /* 老版本数据补全缺失字段，避免升级后打不开 */
  function migrate(p) {
    if (!p || typeof p !== 'object') return p;
    // 关键：原地修改，不新建对象，避免外部持有的引用失效
    if (!p.brief || typeof p.brief !== 'object') p.brief = {};
    const bd = { genre: '', tags: '', idea: '', pov: '第三人称', style: '', avoid: '' };
    Object.keys(bd).forEach(key => { if (p.brief[key] === undefined) p.brief[key] = bd[key]; });
    if (!p.steps || typeof p.steps !== 'object') p.steps = {};
    const steps = p.steps;
    STEPS.forEach(k => {
      const d = { status: 'idle', versions: [], sel: 0, feedback: '' };
      if (k === 'draft') { d.parts = []; d.partIdx = 0; }
      if (k === 'manual') { d.editor = ''; d.lastSave = 0; d.base = ''; }
      // 原地补字段，保持对象引用不变
      const o = steps[k] || (steps[k] = {});
      Object.keys(d).forEach(key => { if (o[key] === undefined) o[key] = d[key]; });
      if (!Array.isArray(o.versions)) o.versions = [];
      if (o.sel == null) o.sel = 0;
      // sel 越界时校正到最后一版，避免改了却显示旧稿
      if (o.versions.length && (o.sel < 0 || o.sel >= o.versions.length)) o.sel = o.versions.length - 1;
      if (k === 'draft' && !Array.isArray(o.parts)) o.parts = [];
    });
    p.steps = steps;
    if (!p.trends) p.trends = [];
    if (p.useTrends === undefined) p.useTrends = true;
    if (typeof p.title !== 'string') p.title = '未命名短篇';
    return p;
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function newProject() {
    const p = {
      id: uid(),
      title: '未命名短篇',
      tier: 'm',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      brief: {           // 用户创作简报（全程可见）
        genre: '', tags: '', idea: '', pov: '第三人称', style: '', avoid: ''
      },
      step: 'topic',
      steps: {
        topic: { status: 'idle', versions: [], sel: 0, feedback: '' },
        setting: { status: 'idle', versions: [], sel: 0, feedback: '' },
        outline: { status: 'idle', versions: [], sel: 0, feedback: '' },
        draft: { status: 'idle', versions: [], sel: 0, feedback: '', partIdx: 0, parts: [] },
        polish: { status: 'idle', versions: [], sel: 0, feedback: '' },
        manual: { status: 'idle', versions: [], sel: 0, feedback: '', editor: '', lastSave: 0 }
      }
    };
    return p;
  }

  window.Store = Store;
  window.migrateProject = migrate;
  window.STEP_ORDER = STEPS;
  window.STEP_NAME = STEP_NAME;
  window.TIERS = TIERS;
  window.newProject = newProject;
  window.uid = uid;
})();
