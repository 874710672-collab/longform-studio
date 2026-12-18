/* ==========================================================
   appidea.js —— 发散构想（独立页面）
   ----------------------------------------------------------
   入口：推进表顶部「✦ 发散」按钮 → view = 'ideas'
   不再挂在每张格子卡片上。

   页面结构：
     · 爽点（多选，35+3 条）
     · 人物（多选，从事实表）
     · 你的想法（文本框）
     · 参考哪些剧情（勾选，默认最近 3 格已写正文）
     · [ 发散 ] → 出 1 段「场景一/场景二」的故事概要 → 存进 book.ideas

   历史：book.ideas[] —— { id, at, text, sp[], who[], idea, refs[], used }
   ========================================================== */
(function () {
  const A = window.APP;
  if (!A) return;

  const AIM_KEY = 'ideaAim';

  /* ---------- 爽点参考表（编号与用户那份 45 条一致） ---------- */
  /* 爽点表：存在 Store.cfg().spList（可编辑）；没存过就用这份默认 */
  const SPT_DEFAULT = [
    { n: 1, name: '先抑后扬', hint: '压抑拉到满格再释放' },
    { n: 2, name: '身份揭晓', hint: '信息差被公开' },
    { n: 4, name: '降维打击', hint: '层级碾压，但用完容易单薄' },
    { n: 5, name: '第三方背书', hint: '权威/外人认可' },
    { n: 6, name: '旁观者震惊', hint: '围观反应放大价值' },
    { n: 7, name: '敌手叹服', hint: '连对手都服' },
    { n: 8, name: '跨圈层传播', hint: '小圈子的事破圈' },
    { n: 9, name: '打破不公规则', hint: '危险，用多会削弱世界' },
    { n: 10, name: '以彼之道还施彼身', hint: '用对手手段击败对手' },
    { n: 11, name: '特权为我服务', hint: '规则对别人有效对我无效' },
    { n: 12, name: '掀桌子', hint: '危险，只用于大节点' },
    { n: 13, name: '恶有恶报', hint: '对手活该，无需负罪感' },
    { n: 14, name: '先手正义', hint: '被迫反击占道德高地' },
    { n: 16, name: '替天行道', hint: '危险，代理执行' },
    { n: 17, name: '信息全知', hint: '读者/主角知道别人不知道的' },
    { n: 18, name: '剧本在手', hint: '预知类，消除不确定' },
    { n: 19, name: '即时反馈', hint: '付出立刻兑现' },
    { n: 20, name: '必赢预期', hint: '爽在怎么赢' },
    { n: 21, name: '层层加码', hint: '以为到顶还有底牌' },
    { n: 26, name: '从零到一', hint: '白手起家' },
    { n: 27, name: '复利滚雪球', hint: '资源越滚越大' },
    { n: 28, name: '技能精通', hint: '从笨拙到炉火纯青' },
    { n: 29, name: '收集完成', hint: '集齐，圆满闭合' },
    { n: 30, name: '解锁新地图', hint: '世界变大' },
    { n: 31, name: '被争夺', hint: '多方争抢' },
    { n: 32, name: '征服', hint: '高傲者臣服' },
    { n: 33, name: '守护成功', hint: '保住了想保的人' },
    { n: 34, name: '识破伪装', hint: '看穿算计并反制' },
    { n: 35, name: '以弱胜强', hint: '资源劣势靠智谋' },
    { n: 36, name: '节奏轰炸', hint: '高频爽点密集投放' },
    { n: 37, name: '重复变奏', hint: '同一爽点换皮反复出现' },
    { n: 38, name: '悬念揭晓', hint: '憋着的谜底打开' },
    { n: 39, name: '极致简洁', hint: '一句话/一个动作解决复杂问题' },
    { n: 40, name: '对称美感', hint: '伏笔呼应严丝合缝' },
    { n: 41, name: '被看见', hint: '默默付出被承认' },
    { n: 42, name: '被需要', hint: '成为不可替代者' },
    { n: 43, name: '留名', hint: '事迹被传颂' },
    { n: 44, name: '改变他人命运', hint: '一句话扭转别人人生' },
    { n: 45, name: '自我实现', hint: '成为想成为的人' }
  ];
  /* 全部可选了（不再硬禁）—— 作者自己选 */
  const FORBIDDEN = [];

  /* 可编辑的爽点表 —— 优先取 Store.cfg().spList，缺省用默认 */
  function spList() {
    try {
      const c = Store.cfg();
      if (c && Array.isArray(c.spList) && c.spList.length) return c.spList;
    } catch (e) {}
    return SPT_DEFAULT;
  }
  function saveSpList(list) {
    Store.setCfg({ spList: list });
  }
  /* 按编号查一个爽点（可能被作者改过名字） */
  function spOf(n) {
    return spList().find(x => x.n === n) || null;
  }

  function el(tag, cls, txt) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (txt != null) d.textContent = txt;
    return d;
  }

  /* ---------- 一句话方向（旧字段，保留） ---------- */
  function aim() { const c = Store.cfg(); return (c && c[AIM_KEY]) || ''; }
  function setAim(v) { const p = {}; p[AIM_KEY] = v || ''; Store.setCfg(p); }

  /* ---------- 读已写正文的格子 ---------- */
  function writtenCells(b) {
    const out = [];
    (b.spine || []).forEach(c => {
      const u = GRID.unitOfCell(b, c);
      if (!u) return;
      /* 正文：优先 steps.draft.parts 拼起来，否则用 u.body */
      let body = '';
      try {
        const parts = (u.steps && u.steps.draft && u.steps.draft.parts) || [];
        body = parts.filter(Boolean).map(p => String(p.body || '')).join('\n\n').trim();
      } catch (e) {}
      if (!body) body = String(u.body || '').trim();
      if (!body) return;
      out.push({ cell: c, unit: u, body });
    });
    return out;
  }

  /* ---------- 页面状态（不落盘，切走再回来重算） ---------- */
  let sel = { sp: new Set(), who: new Set(), refs: new Set(), idea: '', busy: false };
  let initedBook = null;

  function resetSel(b) {
    sel = { sp: new Set(), who: new Set(), refs: new Set(), idea: '', busy: false };
    initedBook = b && b.id;
  }

  /* ---------- 拼提示词 ---------- */
  function buildPrompt(b, refs) {
    const blocks = [];

    /* 选中的爽点 */
    if (sel.sp.size) {
      const names = [...sel.sp].map(n => {
        const s = spOf(n);
        return s ? (s.n + ' ' + s.name) : String(n);
      });
      blocks.push('【作者选定的爽点】（必须都用到）\n' + names.join('\n'));
    }

    /* 选中的人物 */
    if (sel.who.size) {
      blocks.push('【作者指定的人物】（他们必须出场）\n' + [...sel.who].join('、'));
    }
    /* 提醒：除指定人物外，只能从已有的人物里选 */
    blocks.push('（除了「作者指定的人物」和「已知人物」，不要新造人物；除非作者的想法里明确要求添加）');

    /* 作者的想法 */
    const ideaTxt = (sel.idea || '').trim();
    if (ideaTxt) blocks.push('【作者的想法】（必须照做，不能改）\n' + ideaTxt);

    /* 参考剧情 */
    if (refs.length) {
      const refText = refs.map(w =>
        '第' + w.cell.step + '格「' + (w.cell.title || '') + '」\n' + w.body.slice(0, 1200)
      ).join('\n\n---\n\n');
      blocks.push('【前面已写的剧情】（参考用）\n' + refText);
    }

    /* 伏笔 */
    const fs = (b.foreshadow || []).filter(f => f.status === 'open' || f.paidAt == null);
    if (fs.length) {
      blocks.push('【未收的伏笔】\n' + fs.map(f =>
        (f.id || '') + '：' + (f.desc || '') + '（第' + (f.plant || '?') + '格埋，计划第' + (f.planPay || '?') + '格收）'
      ).join('\n'));
    }

    /* 事实表人物 */
    const people = (b.facts && b.facts.people) || [];
    if (people.length) {
      const ps = people.slice(0, 30).map(p =>
        (p.name || '') + (p.role ? '（' + p.role + '）' : '') + (p.voice ? '：' + p.voice : '')
      ).join('\n');
      blocks.push('【已知人物】\n' + ps);
    }

    /* 世界规则 */
    const world = (b.facts && b.facts.world) || [];
    if (world.length) {
      blocks.push('【世界规则】\n' + world.slice(0, 10).join('\n'));
    }

    return blocks.join('\n\n');
  }

  async function ask(b, refs) {
    const system =
      '你是一位常年写网文的作者，现在帮另一位作者想一段单元剧的剧情概要。\n' +
      '你的任务是：基于作者给的爽点、人物、想法，编一个有头有尾的「故事概要」。\n\n' +
      '【你要写的】\n' +
      '按「场景一」「场景二」这样分段，写一个完整的小故事，有开头、有发展、有收尾。\n' +
      '不是大纲（太碎），不是正文（太长），是能看出「这一段有没有戏」的概要。\n\n' +
      '每段 80-180 字，总共 3-5 段。\n\n' +
      '【硬要求】\n' +
      '1. 作者选的爽点必须在故事里体现出来；多种爽点要融进同一件事里，不是各写各的。\n' +
      '2. 作者指定的人物必须出场，而且要有戏份。\n' +
      '3. 作者的想法是「前提」，必须原样照做，不能改。\n' +
      '4. 人物只能是原料里出现过的人（作者指定的人物、已知人物、前面剧情里出现过的人）。\n' +
      '   不要自己新造人物。\n' +
      '   唯一的例外：作者在「作者的想法」里明确要求添加的人物——照做。\n' +
      '   地名必须用原料里出现过的，不要新造。\n' +
      '5. 这是一个「能单独成立」的单元故事（有头有尾），不依赖前后文。\n' +
      '6. 不要写「好的」「以下是」这类话，直接给概要。\n\n' +
      '【输出格式】严格按下面：\n' +
      '场景一：<发生的事>\n' +
      '场景二：<发生的事>\n' +
      '场景三：<发生的事>\n' +
      '…';

    const user = buildPrompt(b, refs) + '\n\n请写出这段故事概要。';

    return await API.chat({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      temperature: 0.95,
      maxTokens: 2000
    });
  }

  /* ---------- 渲染页面 ---------- */
  function render() {
    const b = A.cur;
    if (!b) { A.setView('grid'); A.render(); return; }
    if (!Array.isArray(b.ideas)) b.ideas = [];
    if (initedBook !== b.id) resetSel(b);

    const stage = document.getElementById('stage');
    /* 独立页面自己渲染：先清空 stage（app 的 render() 也会清，但页内重绘不走 app 的 render） */
    stage.innerHTML = '';
    const cells = (b.spine || []);
    const written = writtenCells(b);

    const wrap = el('div', 'idea-page');

    /* 顶栏 */
    const head = el('div', 'idea-head');
    const backBtn = el('button', 'mini', '← 返回推进表');
    backBtn.onclick = () => { A.setView('grid'); A.render(); };
    head.appendChild(backBtn);
    head.appendChild(el('h2', 'idea-title', '✦ 发散构想'));
    wrap.appendChild(head);

    const sub = el('div', 'hint', '选爽点、人物，写想法；点发散，得到一段「场景一…场景二…」的故事概要。');
    wrap.appendChild(sub);

    /* ---- 爽点选择 ---- */
    const spTitleRow = el('div', 'idea-sec-row');
    spTitleRow.appendChild(el('div', 'idea-sec-t', '爽点（可多选）' + (sel.sp.size ? ' · 已选 ' + sel.sp.size : '')));
    const spMgr = el('button', 'mini', '管理爽点');
    spMgr.onclick = () => openSpManager();
    spTitleRow.appendChild(spMgr);
    wrap.appendChild(spTitleRow);

    const spBox = el('div', 'idea-chips');
    spList().forEach(s => {
      const c = el('button', 'idea-chip' + (sel.sp.has(s.n) ? ' on' : ''));
      c.appendChild(el('span', '', s.n + ' ' + s.name));
      if (s.hint) c.appendChild(el('span', 'idea-chip-hint', s.hint));
      c.title = s.hint || '';
      c.onclick = () => {
        if (sel.sp.has(s.n)) sel.sp.delete(s.n); else sel.sp.add(s.n);
        render();
      };
      spBox.appendChild(c);
    });
    wrap.appendChild(spBox);

    /* ---- 人物选择 ---- */
    const people = (b.facts && b.facts.people) || [];
    if (people.length) {
      wrap.appendChild(el('div', 'idea-sec-t', '人物（可多选）' + (sel.who.size ? ' · 已选 ' + sel.who.size : '')));
      const whoBox = el('div', 'idea-chips');
      people.forEach(p => {
        const nm = p.name || '（无名）';
        const c = el('button', 'idea-chip' + (sel.who.has(nm) ? ' on' : ''));
        c.textContent = nm + (p.role ? '（' + p.role + '）' : '');
        c.onclick = () => {
          if (sel.who.has(nm)) sel.who.delete(nm); else sel.who.add(nm);
          render();
        };
        whoBox.appendChild(c);
      });
      wrap.appendChild(whoBox);
    }

    /* ---- 想法 ---- */
    wrap.appendChild(el('div', 'idea-sec-t', '你的想法（可留空）'));
    const ta = el('textarea', 'idea-textarea');
    ta.value = sel.idea || '';
    ta.rows = 3;
    ta.placeholder = '例：我想让陈婉清在码头遇到一个认识她爹的人';
    ta.oninput = () => { sel.idea = ta.value; };
    wrap.appendChild(ta);

    /* ---- 参考剧情 ---- */
    if (written.length) {
      wrap.appendChild(el('div', 'idea-sec-t', '参考哪些剧情（勾选）'));
      const refBox = el('div', 'idea-refs');
      written.forEach(w => {
        const lab = el('label', 'idea-ref-row');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = sel.refs.has(w.cell.step);
        cb.onchange = () => {
          if (cb.checked) sel.refs.add(w.cell.step); else sel.refs.delete(w.cell.step);
          render();
        };
        lab.appendChild(cb);
        const t = el('span', '', '第' + w.cell.step + '格 ' + (w.cell.title || '') + ' · ' + w.body.length + ' 字');
        lab.appendChild(t);
        refBox.appendChild(lab);
      });
      wrap.appendChild(refBox);
    }

    /* ---- 发散按钮 ---- */
    const goWrap = el('div', 'idea-go-wrap');
    const go = el('button', 'primary-btn', sel.busy ? '发散中…' : '✦ 发散');
    go.disabled = sel.busy;
    go.onclick = async () => {
      if (sel.busy) return;
      if (!sel.sp.size && !sel.who.size && !(sel.idea || '').trim()) {
        A.toast('至少选一个爽点、人物，或写点想法');
        return;
      }
      sel.busy = true; render();
      try {
        const refs = written.filter(w => sel.refs.has(w.cell.step));
        const txt = await ask(b, refs);
        const text = String(txt || '').trim();
        if (!text) { A.toast('没有返回内容'); sel.busy = false; render(); return; }
        b.ideas.unshift({
          id: 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          at: Date.now(),
          text,
          sp: [...sel.sp],
          who: [...sel.who],
          idea: (sel.idea || '').trim(),
          refs: [...sel.refs],
          used: false
        });
        sel.busy = false;
        A.persist(); render();
        A.toast('已发散，见下方历史');
      } catch (e) {
        sel.busy = false; render();
        A.toast('失败：' + (e && e.message ? e.message : e));
      }
    };
    goWrap.appendChild(go);
    if (sel.sp.size || sel.who.size || (sel.idea || '').trim()) {
      const clr = el('button', 'mini', '清空选择');
      clr.onclick = () => { sel.sp.clear(); sel.who.clear(); sel.idea = ''; render(); };
      goWrap.appendChild(clr);
    }
    wrap.appendChild(goWrap);

    /* ---- 历史 ---- */
    wrap.appendChild(el('div', 'idea-sec-t', '已发散 ' + b.ideas.length + ' 条'));
    if (!b.ideas.length) {
      wrap.appendChild(el('div', 'idea-empty', '还没有发散结果。上面选好爽点/人物，点「✦ 发散」试试。'));
    } else {
      b.ideas.forEach(it => {
        wrap.appendChild(ideaCard(b, it));
      });
    }

    stage.appendChild(wrap);
  }

  /* ---------- 爽点管理（编辑 / 添加 / 删除） ---------- */
  function openSpManager() {
    /* 工作副本：改完点保存才写回 Store.cfg().spList */
    let work = spList().map(x => ({ n: x.n, name: x.name || '', hint: x.hint || '' }));

    const host = el('div', 'mat-confirm-back');
    const card = el('div', 'mat-confirm-card sp-mgr-card');
    card.innerHTML =
      '<h2>爽点列表<button class="close">×</button></h2>'
      + '<div class="hint">编号、名称、说明都可以改；删掉的不影响已选中的记录。改完点「保存」。</div>'
      + '<div class="sp-mgr-list"></div>'
      + '<button class="mini sp-mgr-add" id="spMgrAdd">＋ 新增一条爽点</button>'
      + '<div class="sheet-acts">'
      + '<button class="ghost-btn" id="spMgrReset">恢复默认列表</button>'
      + '<button class="ghost-btn" id="spMgrCancel">取消</button>'
      + '<button class="primary-btn" id="spMgrSave">保存</button>'
      + '</div>';

    const listBox = card.querySelector('.sp-mgr-list');

    function paint() {
      listBox.innerHTML = '';
      work.forEach((it, i) => {
        const row = el('div', 'sp-mgr-row');
        row.appendChild(el('div', 'sp-mgr-n', String(it.n || '')));

        const fields = el('div', 'sp-mgr-fields');
        const nameIn = el('input', 'sp-mgr-in');
        nameIn.value = it.name || '';
        nameIn.placeholder = '名称';
        nameIn.oninput = () => { it.name = nameIn.value; };
        fields.appendChild(nameIn);

        const hintIn = el('input', 'sp-mgr-in hint');
        hintIn.value = it.hint || '';
        hintIn.placeholder = '说明（会显示在按钮下方）';
        hintIn.oninput = () => { it.hint = hintIn.value; };
        fields.appendChild(hintIn);
        row.appendChild(fields);

        const del = el('button', 'mini danger-t sp-mgr-del', '删除');
        del.onclick = () => {
          work.splice(i, 1);
          paint();
        };
        row.appendChild(del);

        listBox.appendChild(row);
      });
    }

    paint();

    card.querySelector('#spMgrAdd').onclick = () => {
      /* 自动给一个不重复的编号：取当前最大 +1 */
      const nums = work.map(x => Number(x.n) || 0);
      const nn = (nums.length ? Math.max(...nums) : 0) + 1;
      work.push({ n: nn, name: '', hint: '' });
      paint();
      /* 滚到底部并聚焦新条目的名称 */
      setTimeout(() => {
        listBox.scrollTop = listBox.scrollHeight;
        const all = listBox.querySelectorAll('.sp-mgr-in');
        const last = all[all.length - 2];
        if (last) last.focus();
      }, 60);
    };

    card.querySelector('#spMgrReset').onclick = () => {
      work = SPT_DEFAULT.map(x => ({ n: x.n, name: x.name, hint: x.hint }));
      paint();
    };

    card.querySelector('#spMgrCancel').onclick = () => host.remove();
    card.querySelector('#spMgrSave').onclick = () => {
      /* 清理空条，按编号排序 */
      const out = work
        .filter(x => (x.name || '').trim())
        .map(x => ({ n: Number(x.n) || 0, name: x.name.trim(), hint: (x.hint || '').trim() }))
        .sort((a, b) => a.n - b.n);
      if (!out.length) { A.toast('至少留一条'); return; }
      saveSpList(out);
      host.remove();
      A.toast('已保存爽点列表');
      render();
    };

    host.appendChild(card);
    document.body.appendChild(host);
    host.querySelector('.close').onclick = () => host.remove();
    host.onclick = (e) => { if (e.target === host) host.remove(); };
  }

  function fmtTime(t) {
    if (!t) return '';
    const d = new Date(t);
    const z = n => String(n).padStart(2, '0');
    return d.getMonth() + 1 + '/' + d.getDate() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }

  /* 正在编辑的历史条目 id（空 = 没有在编辑） */
  let editingId = null;

  function ideaCard(b, it) {
    const card = el('div', 'idea-item' + (it.used ? ' used' : ''));
    const isEditing = editingId === it.id;

    const top = el('div', 'idea-item-top');
    const meta = [];
    if (it.sp && it.sp.length) meta.push(it.sp.map(n => { const s = spOf(n); return s ? n + ' ' + s.name : n; }).join(' · '));
    if (it.who && it.who.length) meta.push(it.who.join('、'));
    top.appendChild(el('span', 'idea-item-time', fmtTime(it.at)));
    if (meta.length) top.appendChild(el('span', 'idea-item-meta', meta.join(' ｜ ')));
    card.appendChild(top);

    if (it.idea) card.appendChild(el('div', 'idea-item-thought', '想法：' + it.idea));

    if (isEditing) {
      /* 编辑态：一个大 textarea + 保存/取消 */
      const ta = el('textarea', 'idea-item-edit');
      ta.value = it.text || '';
      ta.rows = 8;
      card.appendChild(ta);

      const eops = el('div', 'idea-item-ops');
      const cancel = el('button', 'mini', '取消');
      cancel.onclick = () => { editingId = null; render(); };
      const save = el('button', 'mini on', '保存修改');
      save.onclick = () => {
        it.text = ta.value;
        editingId = null;
        A.persist();
        render();
        A.toast('已保存');
      };
      eops.appendChild(cancel); eops.appendChild(save);
      card.appendChild(eops);
      setTimeout(() => ta.focus(), 60);
      return card;
    }

    const txt = el('div', 'idea-item-text', it.text || '');
    card.appendChild(txt);

    const ops = el('div', 'idea-item-ops');
    const editBtn = el('button', 'mini', '编辑');
    editBtn.onclick = () => { editingId = it.id; render(); };
    ops.appendChild(editBtn);
    const useBtn = el('button', 'mini' + (it.used ? ' on' : ''), it.used ? '✓ 已用' : '标为已用');
    useBtn.onclick = () => { it.used = !it.used; A.persist(); render(); };
    ops.appendChild(useBtn);

    const copy = el('button', 'mini', '复制');
    copy.onclick = () => {
      try {
        if (window.BOOKUI && BOOKUI.copyText) BOOKUI.copyText(it.text);
        else navigator.clipboard && navigator.clipboard.writeText(it.text);
        A.toast('已复制');
      } catch (e) {}
    };
    ops.appendChild(copy);

    const del = el('button', 'mini danger-t', '删除');
    del.onclick = () => {
      b.ideas = b.ideas.filter(x => x.id !== it.id);
      A.persist(); render();
      A.toast('已删除');
    };
    ops.appendChild(del);
    card.appendChild(ops);

    return card;
  }

  /* 旧接口保留：其他代码可能引用 */
  function open(b, forced) { A.setView('ideas'); A.render(); }

  window.IDEA = { open, render, aim, setAim };
  window.IDEAPAGE = { render };
})();
