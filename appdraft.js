/* appdraft.js — 草稿本悬浮窗
   · 顶栏「✎ 草稿」唤出
   · 可拖动、可折叠、可编辑，宽高与素材框一致（493 × 410）
   · 内容按"书"分开存，切书各自独立；自动保存
*/
(function () {
  const A = window.APP;
  const el = A.el;
  const toast = A.toast;

  const W = 493;
  const H = 533;

  const POS_KEY = 'll_draft_pos_v1';
  const OPEN_KEY = 'll_draft_open_v1';
  const FOLD_KEY = 'll_draft_fold_v1';

  let box = null;
  let mounted = false;
  let inputTimer = null;   // 打字防抖计时器（切换稿前要先落盘）

  /* 草稿内容存在 book.draftPads（每个书一份，可有多个草稿本）
     老数据只有 book.draftPad 单字符串，迁移成第一条 */
  function book() { return A.cur; }

  let padSeq = 0;
  function newPadId() {
    padSeq++;
    return 'dp' + Date.now().toString(36) + padSeq.toString(36);
  }

  function ensurePads(b) {
    if (!b) return [];
    if (!Array.isArray(b.draftPads)) {
      b.draftPads = [];
      if (typeof b.draftPad === 'string' && b.draftPad.trim()) {
        b.draftPads.push({ id: newPadId(), name: '稿1', text: b.draftPad });
      }
      delete b.draftPad;
    }
    if (!b.draftPads.length) {
      b.draftPads.push({ id: newPadId(), name: '稿1', text: '' });
    }
    b.draftPads.forEach(pd => {
      if (!pd.id) pd.id = newPadId();
      if (typeof pd.text !== 'string') pd.text = '';
      if (!pd.name) pd.name = '稿' + (b.draftPads.indexOf(pd) + 1);
    });
    /* 活动稿必须存在 */
    if (!b.activePadId || !b.draftPads.some(x => x.id === b.activePadId)) {
      b.activePadId = b.draftPads[0].id;
    }
    return b.draftPads;
  }

  function activePad(b) {
    if (!b) return null;
    const pads = ensurePads(b);
    return pads.find(x => x.id === b.activePadId) || pads[0];
  }

  function textOf(b) {
    const pd = activePad(b);
    return pd ? pd.text : '';
  }

  function loadPos() {
    try {
      const s = IDB.getItem(POS_KEY);
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }
  function savePos(x, y) {
    try { IDB.setItem(POS_KEY, JSON.stringify({ x, y })); } catch (e) {}
  }
  function applyPos(node, x, y) {
    const maxX = Math.max(6, window.innerWidth - node.offsetWidth - 6);
    const maxY = Math.max(6, window.innerHeight - node.offsetHeight - 6);
    node.style.left = Math.min(Math.max(6, x), maxX) + 'px';
    node.style.top = Math.min(Math.max(6, y), maxY) + 'px';
  }

  function build() {
    box = el('div', 'draft-float');
    box.id = 'draftFloat';

    const head = el('div', 'draft-head');
    head.appendChild(el('span', 'draft-grip', '⠿'));
    head.appendChild(el('span', 'draft-title', '草稿本'));
    const cnt = el('span', 'draft-count', '0 字');
    cnt.id = 'draftCount';
    head.appendChild(cnt);
    const fold = el('button', 'draft-fold', '▾');
    fold.id = 'draftFold';
    fold.title = '折叠/展开';
    head.appendChild(fold);
    const clr = el('button', 'draft-clear', '清空');
    clr.id = 'draftClear';
    clr.title = '清空当前这本书的草稿';
    head.appendChild(clr);
    box.appendChild(head);

    /* 草稿本切换标签（稿1 / 稿2 / ＋） */
    const tabs = el('div', 'draft-pads');
    tabs.id = 'draftPads';
    box.appendChild(tabs);

    const wrap = el('div', 'draft-body-wrap');
    const ta = el('textarea');
    ta.className = 'draft-ta';
    ta.id = 'draftTa';
    ta.placeholder = '随手记：灵感、对白、待办、卡住的地方…\n\n自动保存，按书分开存。';
    wrap.appendChild(ta);

    const foot = el('div', 'draft-foot');
    const tip = el('span', 'draft-tip', '自动保存');
    foot.appendChild(tip);
    const copy = el('button', 'mini', '复制');
    copy.id = 'draftCopy';
    foot.appendChild(copy);
    const insert = el('button', 'mini', '插到正文');
    insert.id = 'draftInsert';
    insert.title = '把全文追加到当前节的正文末尾';
    foot.appendChild(insert);
    wrap.appendChild(foot);

    box.appendChild(wrap);
    document.body.appendChild(box);
  }

  function paint() {
    if (!box) return;
    const b = book();
    const ta = box.querySelector('#draftTa');
    const cnt = box.querySelector('#draftCount');
    if (b) ensurePads(b);
    const t = textOf(b);
    if (ta.value !== t) ta.value = t;
    cnt.textContent = t.replace(/\s/g, '').length + ' 字';
    box.classList.toggle('no-book', !b);
    ta.disabled = !b;
    paintTabs();
  }

  /* 标签栏 */
  function paintTabs() {
    const bar = box.querySelector('#draftPads');
    if (!bar) return;
    bar.innerHTML = '';
    const b = book();
    if (!b) return;
    const pads = ensurePads(b);
    pads.forEach(pd => {
      const t = el('button', 'draft-pad' + (pd.id === b.activePadId ? ' on' : ''));
      t.textContent = pd.name;
      t.title = '点击切换 · 长按重命名或删除';
      /* 单击：立即切换（零延迟）
         长按：弹出菜单（重命名 / 删除），长按触发后吞掉这次 click */
      let lp = null;       // 长按计时器
      let fired = false;   // 长按已触发

      const cancelLp = () => { if (lp) { clearTimeout(lp); lp = null; } };

      t.addEventListener('touchstart', () => {
        fired = false;
        cancelLp();
        lp = setTimeout(() => {
          lp = null;
          fired = true;
          padMenu(pd);
        }, 550);
      }, { passive: true });
      t.addEventListener('touchmove', cancelLp, { passive: true });
      t.addEventListener('touchend', cancelLp);
      t.addEventListener('touchcancel', cancelLp);

      /* 桌面端：右键等同长按 */
      t.oncontextmenu = (ev) => {
        ev.preventDefault();
        padMenu(pd);
      };

      t.onclick = () => {
        if (fired) { fired = false; return; }
        /* 立即切换，不再等双击 */
        if (pd.id === b.activePadId) return;
        const cur = activePad(b);
        const ta = box.querySelector('#draftTa');
        if (cur && ta) cur.text = ta.value;
        /* 若刚才有待写的打字，先落盘再切，避免内容丢 */
        if (inputTimer) { clearTimeout(inputTimer); inputTimer = null; A.persist(); }
        b.activePadId = pd.id;
        /* 只改了一个指针，用轻量保存（只更新索引，不重写整本书） */
        A.persistLight();
        paint();
      };

      bar.appendChild(t);
    });
    const add = el('button', 'draft-pad-add', '＋');
    add.title = '新建草稿本';
    add.onclick = () => {
      const cur = activePad(b);
      const ta = box.querySelector('#draftTa');
      if (cur && ta) cur.text = ta.value;
      const n = pads.length + 1;
      const pd = { id: newPadId(), name: '稿' + n, text: '' };
      pads.push(pd);
      if (inputTimer) { clearTimeout(inputTimer); inputTimer = null; A.persist(); }
      b.activePadId = pd.id;
      /* 新稿是空文本，整本书内容没变，轻量保存即可 */
      A.persistLight();
      paint();
      setTimeout(() => {
        const inp = box.querySelector('#draftTa');
        if (inp) inp.focus();
      }, 60);
      toast('已新建「' + pd.name + '」');
    };
    bar.appendChild(add);
  }

  /* 删除草稿本（至少留一个） */
  function removePad(pd) {
    const b = book();
    if (!b) return;
    const pads = ensurePads(b);
    if (pads.length <= 1) { toast('至少留一个草稿本'); return; }
    const hasText = String(pd.text || '').trim();
    if (!hasText) { doRemove(pd); return; }
    /* 有内容才确认（用应用内弹窗，iOS 的 confirm 不可靠） */
    const html =
      '<div class="mat-confirm-card">'
      + '<h2>删除「' + pd.name + '」？<button class="close">×</button></h2>'
      + '<div class="hint">里面有 ' + (pd.text || '').length + ' 字，删了无法恢复。</div>'
      + '<div class="sheet-acts">'
      + '<button class="mini" id="padDelNo">取消</button>'
      + '<button class="primary-btn" id="padDelOk" style="background:#c25a5a">删除</button>'
      + '</div></div>';
    const host = document.createElement('div');
    host.className = 'mat-confirm-back';
    host.innerHTML = html;
    document.body.appendChild(host);
    const close = () => host.remove();
    host.querySelector('.close').onclick = close;
    host.querySelector('#padDelNo').onclick = close;
    host.querySelector('#padDelOk').onclick = () => { close(); doRemove(pd); };
    host.onclick = (e) => { if (e.target === host) close(); };
  }

  function doRemove(pd) {
    const b = book();
    const pads = ensurePads(b);
    const i = pads.findIndex(x => x.id === pd.id);
    if (i < 0) return;
    pads.splice(i, 1);
    if (b.activePadId === pd.id) {
      b.activePadId = pads[Math.max(0, i - 1)].id;
    }
    A.persist();
    paint();
    toast('已删除「' + pd.name + '」');
  }

  /* 长按标签弹出的操作菜单 */
  function padMenu(pd) {
    const b = book();
    if (!b) return;
    const pads = ensurePads(b);
    const host = document.createElement('div');
    host.className = 'mat-confirm-back';
    host.innerHTML =
      '<div class="mat-confirm-card pad-menu-card">'
      + '<h2>' + String(pd.name || '').replace(/</g, '&lt;') + '<button class="close">×</button></h2>'
      + '<div class="pad-menu">'
      + '<button class="pad-menu-item" id="padMenuRename">重命名</button>'
      + (pads.length > 1
          ? '<button class="pad-menu-item danger" id="padMenuDel">删除这个草稿本</button>'
          : '<button class="pad-menu-item" disabled>至少留一个，不能删</button>')
      + '</div>'
      + '</div>';
    document.body.appendChild(host);
    const close = () => host.remove();
    host.querySelector('.close').onclick = close;
    host.onclick = (e) => { if (e.target === host) close(); };

    host.querySelector('#padMenuRename').onclick = () => {
      close();
      renamePad(pd);
    };
    const del = host.querySelector('#padMenuDel');
    if (del) {
      del.onclick = () => {
        close();
        removePad(pd);
      };
    }
  }

  /* 重命名：用应用内的输入弹窗（iOS WebView 的 prompt() 不可靠） */
  function renamePad(pd) {
    const b = book();
    if (!b) return;
    const html =
      '<h2>重命名草稿本<button class="close">×</button></h2>'
      + '<div class="field"><label>名称（最多 12 字）</label>'
      + '<input id="padNameIn" maxlength="12" value="' + String(pd.name || '').replace(/"/g, '&quot;') + '"></div>'
      + '<div class="sheet-acts"><button class="primary-btn" id="padNameOk">保存</button></div>';

    A.sheet(html, (root) => {
      const inp = root.querySelector('#padNameIn');
      const ok = () => {
        const nv = String(inp.value || '').trim();
        if (!nv) { toast('名字不能为空'); return; }
        pd.name = nv.slice(0, 12);
        A.persist();
        A.closeSheet();
        paintTabs();
        toast('已改名为「' + pd.name + '」');
      };
      root.querySelector('#padNameOk').onclick = ok;
      inp.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
      setTimeout(() => { inp.focus(); inp.select(); }, 80);
    });
  }

  function show() {
    if (!box) build();
    bindOnce();
    box.hidden = false;
    const saved = loadPos();
    if (saved) applyPos(box, saved.x, saved.y);
    else requestAnimationFrame(() => applyPos(box, Math.round(window.innerWidth * 0.5 - W / 2), 120));
    IDB.setItem(OPEN_KEY, '1');
    paint();
  }

  function hide() {
    if (box) box.hidden = true;
    IDB.setItem(OPEN_KEY, '0');
  }

  function toggle() {
    if (isShowing()) hide();
    else show();
  }

  function isShowing() { return !!(box && !box.hidden); }

  function toggleFold() {
    if (!box) return;
    box.classList.toggle('collapsed');
    box.querySelector('#draftFold').textContent = box.classList.contains('collapsed') ? '▸' : '▾';
    IDB.setItem(FOLD_KEY, box.classList.contains('collapsed') ? '1' : '0');
  }

  function bindOnce() {
    if (!box || mounted) return;
    mounted = true;

    const head = box.querySelector('.draft-head');
    const ta = box.querySelector('#draftTa');

    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    const onDown = (ev) => {
      if (ev.target.closest('button')) return;
      const p = ev.touches ? ev.touches[0] : ev;
      dragging = true;
      box.classList.add('dragging');
      sx = p.clientX; sy = p.clientY;
      const r = box.getBoundingClientRect();
      ox = r.left; oy = r.top;
      ev.preventDefault();
    };
    const onMove = (ev) => {
      if (!dragging) return;
      const p = ev.touches ? ev.touches[0] : ev;
      applyPos(box, ox + (p.clientX - sx), oy + (p.clientY - sy));
      ev.preventDefault();
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      box.classList.remove('dragging');
      const r = box.getBoundingClientRect();
      savePos(r.left, r.top);
    };
    head.addEventListener('mousedown', onDown);
    head.addEventListener('touchstart', onDown, { passive: false });
    document.addEventListener('mousemove', onMove);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('mouseup', onUp);
    document.addEventListener('touchend', onUp);

    box.querySelector('#draftFold').onclick = toggleFold;

    box.querySelector('#draftClear').onclick = () => {
      const b = book();
      if (!b) return;
      const pd = activePad(b);
      if (!pd || !String(pd.text || '').trim()) { toast('已经是空的'); return; }
      if (!confirm('清空「' + pd.name + '」？\n\n清空后无法恢复，其他草稿本不受影响。')) return;
      pd.text = '';
      A.persist();
      paint();
      toast('已清空「' + pd.name + '」');
    };

    box.querySelector('#draftCopy').onclick = () => {
      const t = ta.value || '';
      if (!t.trim()) { toast('还是空的'); return; }
      if (window.BOOKUI && BOOKUI.copyText) BOOKUI.copyText(t);
      else navigator.clipboard && navigator.clipboard.writeText(t);
      toast('已复制 ' + t.length + ' 字');
    };

    box.querySelector('#draftInsert').onclick = () => {
      const t = ta.value || '';
      if (!t.trim()) { toast('草稿是空的'); return; }
      const b = book();
      if (!b || A.view !== 'unit' || A.curUnitStep !== 'draft') {
        toast('只在「分节正文」环节可用');
        return;
      }
      const u = A.curUnit();
      const d = u && u.steps && u.steps.draft;
      if (!d) { toast('没有打开的节'); return; }
      const idx = d.partIdx || 0;
      const parts = d.parts || (d.parts = []);
      if (!parts[idx]) parts[idx] = { title: '', body: '', versions: [], sel: -1 };
      const p = parts[idx];
      p.body = (p.body || '') + (p.body ? '\n\n' : '') + t;
      if (p.sel >= 0 && p.versions[p.sel]) p.versions[p.sel].text = p.body;
      A.persist();
      A.render();
      toast('已追加到第 ' + (idx + 1) + ' 节正文末尾');
    };

    const timer = {
      clear() { if (inputTimer) { clearTimeout(inputTimer); inputTimer = null; } }
    };
    ta.addEventListener('input', () => {
      const b = book();
      if (!b) return;
      const pd = activePad(b);
      if (pd) pd.text = ta.value;
      box.querySelector('#draftCount').textContent = ta.value.replace(/\s/g, '').length + ' 字';
      timer.clear();
      /* 防抖拉长到 1200ms：草稿内容是书的一部分，必须全量写盘，
         但可以少写几次。松手/失焦/关窗时还有兜底强制保存。 */
      inputTimer = setTimeout(() => { inputTimer = null; A.persist(); }, 1200);
    });

    /* 失焦时立即落盘，避免防抖期间关掉悬浮框丢内容 */
    ta.addEventListener('blur', () => {
      const b = book();
      if (!b) return;
      const pd = activePad(b);
      if (pd) pd.text = ta.value;
      timer.clear();
      A.persist();
    });

    if (IDB.getItem(FOLD_KEY) === '1') {
      box.classList.add('collapsed');
      box.querySelector('#draftFold').textContent = '▸';
    }
  }

  /* 页面渲染时刷新内容（换书/切页） */
  function sync() {
    if (box && !box.hidden) paint();
  }

  window.DRAFTFLOAT = { show, hide, toggle, isShowing, sync };
})();
