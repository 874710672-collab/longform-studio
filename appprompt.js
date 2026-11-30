/* appprompt.js — 指令原文
   · 记录 genPart（生成某一节正文）真正发给 AI 的原文
   · 原样保存，不整理、不解析、不改一个字符
   · 顶栏「⌘ 指令」唤出
   · 存储：book.promptLog（按 单元id:节序号 分键，每节留最近 3 次） */
(function () {

  const KEEP_PER_PART = 3;   /* 每一节保留最近几次 */

  function cfgModel() {
    try {
      const c = Store && Store.cfg ? Store.cfg() : null;
      return (c && c.model) || '';
    } catch (e) { return ''; }
  }

  /* ---------------- 采集 ---------------- */
  function save(book, u, idx, system, user) {
    if (!book || !u) return;
    if (!book.promptLog) book.promptLog = {};
    const key = u.id + ':' + idx;
    const entry = {
      at: Date.now(),
      model: cfgModel(),
      unit: u.id,
      unitIdx: u.idx,
      idx: idx,
      title: '第' + (u.idx + 1) + '篇 · 第' + (idx + 1) + '节',
      system: String(system == null ? '' : system),
      user: String(user == null ? '' : user)
    };
    entry.chars = entry.system.length + entry.user.length;

    /* 同一节保留最近 N 次（数组，最新的在前） */
    const list = Array.isArray(book.promptLog[key]) ? book.promptLog[key] : [];
    list.unshift(entry);
    book.promptLog[key] = list.slice(0, KEEP_PER_PART);

    /* 全局兜底：总条数不超过 30，去掉最旧的键 */
    const keys = Object.keys(book.promptLog);
    if (keys.length > 30) {
      const newest = keys.map(k => {
        const a = book.promptLog[k];
        return { k: k, t: (a && a[0] && a[0].at) || 0 };
      }).sort((x, y) => y.t - x.t).slice(0, 30);
      const keep = {};
      newest.forEach(x => { keep[x.k] = book.promptLog[x.k]; });
      book.promptLog = keep;
    }

    if (window.Books && Books.save) Books.save(book);

    /* 若当前正显示这一节，刷新内容 */
    if (showing && curKey && curKey === key) paint();
  }

  /* 取某一节的记录列表 */
  function listOf(book, u, idx) {
    if (!book || !book.promptLog || !u) return [];
    return book.promptLog[u.id + ':' + idx] || [];
  }

  /* ---------------- 悬浮框 ---------------- */
  let box = null;
  let showing = false;      /* 当前是否可见 */
  let userWants = false;    /* 用户是否想开着（跨页保留） */
  let curKey = '';
  let selVer = 0;      /* 当前查看第几版（0 = 最新） */
  let helpOpen = false;

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  function fmtTime(t) {
    if (!t) return '';
    const d = new Date(t);
    const p = n => String(n).padStart(2, '0');
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function fmtNum(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function ensureBox() {
    if (box && document.body.contains(box)) return box;
    box = el('div', 'pt-float');
    box.id = 'ptFloat';
    box.hidden = true;
    document.body.appendChild(box);
    return box;
  }

  function build() {
    box.innerHTML = '';

    /* 标题栏 */
    const head = el('div', 'pt-head');
    const tt = el('div', 'pt-title', '指令原文');
    head.appendChild(tt);

    const acts = el('div', 'pt-acts');

    const verBtn = el('button', 'pt-ver', '');
    verBtn.id = 'ptVer';
    acts.appendChild(verBtn);

    const fold = el('button', 'pt-fold', '▾');
    fold.title = '折叠';
    acts.appendChild(fold);

    const close = el('button', 'pt-close', '×');
    close.title = '关闭';
    acts.appendChild(close);

    head.appendChild(acts);
    box.appendChild(head);

    /* 主体 */
    const body = el('div', 'pt-body');
    body.id = 'ptBody';
    box.appendChild(body);

    /* 底部 */
    const foot = el('div', 'pt-foot');
    const meta = el('span', 'pt-meta', '');
    meta.id = 'ptMeta';
    foot.appendChild(meta);

    const copyBtn = el('button', 'mini pt-copy', '复制全文');
    copyBtn.id = 'ptCopy';
    foot.appendChild(copyBtn);
    box.appendChild(foot);

    /* 事件 */
    close.onclick = () => hide();
    fold.onclick = () => {
      const on = body.style.display !== 'none';
      body.style.display = on ? 'none' : '';
      foot.style.display = on ? 'none' : '';
      fold.textContent = on ? '▸' : '▾';
      fold.title = on ? '展开' : '折叠';
    };

    verBtn.onclick = () => {
      const A = window.APP;
      if (!A || !A.cur || A.curUnitStep !== 'draft') return;
      const u = A.curUnit ? A.curUnit() : null;
      if (!u) return;
      const list = listOf(A.cur, u, u.steps.draft.partIdx || 0);
      if (list.length < 2) return;
      selVer = (selVer + 1) % list.length;
      paint();
    };

    copyBtn.onclick = () => {
      const text = currentText();
      if (!text) { toast('没有可复制的指令'); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => toast('已复制全文')).catch(() => fallbackCopy(text));
      } else {
        fallbackCopy(text);
      }
    };

    makeDraggable(box, head);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('已复制全文'); }
    catch (e) { toast('复制失败'); }
    ta.remove();
  }

  function currentEntry() {
    const A = window.APP;
    if (!A || !A.cur) return null;
    const u = A.curUnit ? A.curUnit() : null;
    if (!u) return null;
    const list = listOf(A.cur, u, u.steps.draft.partIdx || 0);
    return list[selVer] || list[0] || null;
  }

  function currentText() {
    const e = currentEntry();
    if (!e) return '';
    return '【System】\n' + e.system + '\n\n【User】\n' + e.user;
  }

  /* 当前页是否可看（只在分节正文环节） */
  function canShow() {
    const A = window.APP;
    if (!A || !A.cur) return false;
    /* 分节正文是单元层工序，视图仍是 'units'，只按 curUnitStep 判断 */
    if (A.curUnitStep !== 'draft') return false;
    if (A.view === 'home' || A.view === 'book') return false;
    return !!(A.curUnit && A.curUnit());
  }

  function paint() {
    if (!box) return;
    const A = window.APP;
    const body = box.querySelector('#ptBody');
    const meta = box.querySelector('#ptMeta');
    const verBtn = box.querySelector('#ptVer');
    const tt = box.querySelector('.pt-title');

    if (!canShow()) {
      body.innerHTML = '<div class="pt-empty">只在「分节正文」环节可用。<br>切到某一篇的正文页再看。</div>';
      meta.textContent = '';
      verBtn.style.display = 'none';
      tt.textContent = '指令原文';
      return;
    }

    const u = A.curUnit();
    const idx = u.steps.draft.partIdx || 0;
    /* 换了节才重置到最新一次；同一节重绘保留当前查看的版本 */
    if (curKey !== u.id + ':' + idx) {
      curKey = u.id + ':' + idx;
      selVer = 0;
    }

    tt.textContent = '指令原文 · 第' + (idx + 1) + '节';

    const list = listOf(A.cur, u, idx);
    if (!list.length) {
      body.innerHTML = '<div class="pt-empty">这一节还没有生成过正文。<br>点「写这一节」后，这里会显示发给 AI 的原文。</div>';
      meta.textContent = '';
      verBtn.style.display = 'none';
      return;
    }

    if (!(selVer >= 0 && selVer < list.length)) selVer = 0;
    const e = list[selVer] || list[0];
    body.innerHTML = '';

    /* System */
    body.appendChild(el('div', 'pt-lbl', '【System】'));
    const sysBox = el('pre', 'pt-pre');
    sysBox.textContent = e.system || '（空）';
    body.appendChild(sysBox);

    /* User */
    body.appendChild(el('div', 'pt-lbl', '【User】'));
    const userBox = el('pre', 'pt-pre');
    userBox.textContent = e.user || '（空）';
    body.appendChild(userBox);

    meta.textContent = '共 ' + fmtNum(e.chars) + ' 字 · ' + fmtTime(e.at) + (e.model ? ' · ' + e.model : '');

    if (list.length > 1) {
      verBtn.style.display = '';
      verBtn.textContent = '第 ' + (selVer + 1) + '/' + list.length + ' 次';
      verBtn.title = '切换同一节的历史指令（最多保留 3 次）';
    } else {
      verBtn.style.display = 'none';
    }
  }

  /* ---------------- 拖动 ---------------- */
  function makeDraggable(node, handle) {
    if (!node || !handle) return;
    if (node.__dragged) return;
    node.__dragged = true;

    const KEY = 'll_pt_pos_v1';
    try {
      const p = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (p && isFinite(p.x) && isFinite(p.y)) {
        node.style.left = Math.max(4, Math.min(window.innerWidth - 120, p.x)) + 'px';
        node.style.top = Math.max(4, Math.min(window.innerHeight - 80, p.y)) + 'px';
        node.style.right = 'auto';
      }
    } catch (e) {}

    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;

    const down = (ev) => {
      if (ev.target.closest('button')) return;
      const t = ev.touches ? ev.touches[0] : ev;
      const r = node.getBoundingClientRect();
      sx = t.clientX; sy = t.clientY; ox = r.left; oy = r.top;
      dragging = true;
      node.style.left = r.left + 'px';
      node.style.top = r.top + 'px';
      node.style.right = 'auto';
      node.classList.add('dragging');
      if (ev.cancelable) ev.preventDefault();
    };
    const move = (ev) => {
      if (!dragging) return;
      const t = ev.touches ? ev.touches[0] : ev;
      const nx = Math.max(2, Math.min(window.innerWidth - 90, ox + t.clientX - sx));
      const ny = Math.max(2, Math.min(window.innerHeight - 60, oy + t.clientY - sy));
      node.style.left = nx + 'px';
      node.style.top = ny + 'px';
      if (ev.cancelable) ev.preventDefault();
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      node.classList.remove('dragging');
      try {
        localStorage.setItem(KEY, JSON.stringify({
          x: parseFloat(node.style.left) || 0,
          y: parseFloat(node.style.top) || 0
        }));
      } catch (e) {}
    };

    handle.addEventListener('mousedown', down);
    handle.addEventListener('touchstart', down, { passive: false });
    window.addEventListener('mousemove', move);
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('mouseup', up);
    window.addEventListener('touchend', up);
  }

  /* ---------------- 显隐 ---------------- */
  function show() {
    ensureBox();
    if (!box.querySelector('#ptBody')) build();
    box.hidden = false;
    showing = true;
    userWants = true;
    paint();
  }

  /* 用户主动关闭 */
  function hide() {
    userWants = false;
    if (!box) return;
    box.hidden = true;
    showing = false;
  }

  /* 因切页暂时收起，但记住用户是开着的 */
  function envHide() {
    if (!box) return;
    box.hidden = true;
    showing = false;
  }

  function toggle() {
    if (showing) hide(); else show();
  }

  /* 页面切换时同步（不在分节正文就隐藏；在则刷新） */
  function sync() {
    if (!box || !userWants) return;
    if (!canShow()) { envHide(); return; }
    box.hidden = false;
    showing = true;
    paint();
  }

  window.PROMPTLOG = {
    save: save,
    listOf: listOf,
    show: show,
    hide: hide,
    toggle: toggle,
    isShowing: () => showing,
    sync: sync
  };

})();
