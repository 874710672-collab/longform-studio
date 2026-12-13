/* ==========================================================
   appmind.js —— 人物心智界面
   ----------------------------------------------------------
   四块界面：
     1. 开关面板（分节正文页）
     2. 人物编辑弹窗里的「经历 / 候选」区
     3. 牌面编辑器（悬浮，按单元）
     4. 候选提取（手动触发）

   全部新增，不改动原有逻辑。
   ========================================================== */
(function () {
  const A = window.APP;
  if (!A) return;

  function el(tag, cls, txt) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (txt != null) d.textContent = txt;
    return d;
  }
  function uid(pfx) {
    return pfx + Math.random().toString(36).slice(2, 8);
  }
  function save(b) {
    try { A.persist(); } catch (e) {}
  }

  /* ==========================================================
     一、人物经历区（挂在人物编辑弹窗里）
     ========================================================== */

  /* 一条经历的编辑行 */
  function pastRow(b, person, e, idx, rerender) {
    const row = el('div', 'mind-past-row');

    const head = el('div', 'mind-past-head');
    const whenIn = el('input', 'mind-in mind-when');
    whenIn.value = e.when || '';
    whenIn.placeholder = '什么时候（十六岁）';
    whenIn.oninput = () => { e.when = whenIn.value; save(b); };
    head.appendChild(whenIn);

    const del = el('button', 'mini danger-t', '×');
    del.onclick = () => {
      person.past = (person.past || []).filter(x => x.id !== e.id);
      save(b);
      rerender();
    };
    head.appendChild(del);
    row.appendChild(head);

    const whatIn = el('input', 'mind-in');
    whatIn.value = e.what || '';
    whatIn.placeholder = '发生了什么（被周子豪抛弃）';
    whatIn.oninput = () => { e.what = whatIn.value; save(b); };
    row.appendChild(whatIn);

    const leftIn = el('input', 'mind-in');
    leftIn.value = e.left || '';
    leftIn.placeholder = '留下了什么（不信承诺）';
    leftIn.oninput = () => { e.left = leftIn.value; save(b); };
    row.appendChild(leftIn);

    const showIn = el('input', 'mind-in mind-show');
    showIn.value = e.show || '';
    showIn.placeholder = '表现：一个能写出来的动作（听到承诺先笑一下再接话）';
    const warn = el('div', 'mind-warn', '没有"表现"的条目不会进提示词 —— 表现是唯一真正影响正文的字段');
    warn.style.display = String(e.show || '').trim() ? 'none' : 'block';
    showIn.oninput = () => {
      e.show = showIn.value;
      save(b);
      warn.style.display = String(e.show || '').trim() ? 'none' : 'block';
    };
    row.appendChild(showIn);
    row.appendChild(warn);
    return row;
  }

  /* 候选行 */
  function pendRow(b, person, e, rerender) {
    const row = el('div', 'mind-pend-row');
    const txt = el('div', 'mind-pend-txt');
    txt.appendChild(el('span', 'mind-pend-step', '第' + (e.step || '?') + '格'));
    txt.appendChild(el('span', '', e.what || '（空）'));
    row.appendChild(txt);

    const acts = el('div', 'mind-pend-acts');
    const ok = el('button', 'mini', '采纳');
    ok.onclick = () => {
      takePending(b, person, e, false);
      rerender();
    };
    const edit = el('button', 'mini', '改写');
    edit.onclick = () => {
      takePending(b, person, e, true);
      rerender();
    };
    const no = el('button', 'mini danger-t', '丢掉');
    no.onclick = () => {
      person.pastPending = (person.pastPending || []).filter(x => x.id !== e.id);
      save(b);
      rerender();
    };
    acts.appendChild(ok); acts.appendChild(edit); acts.appendChild(no);
    row.appendChild(acts);
    return row;
  }

  /* 把候选转成正式经历 */
  function takePending(b, person, e, focusEdit) {
    if (!Array.isArray(person.past)) person.past = [];
    const item = {
      id: uid('pa'),
      when: e.when || '',
      what: e.what || '',
      left: e.left || '',
      show: e.show || '',
      from: '第' + (e.step || '?') + '格'
    };
    person.past.push(item);
    person.pastPending = (person.pastPending || []).filter(x => x.id !== e.id);
    save(b);
    if (focusEdit) setTimeout(() => {
      const rows = document.querySelectorAll('.mind-past-row');
      const last = rows[rows.length - 1];
      if (last) {
        const inp = last.querySelector('.mind-show');
        if (inp) { inp.focus(); inp.scrollIntoView({ block: 'center' }); }
      }
    }, 120);
  }

  /* 主入口：把经历区挂到人物弹窗里 */
  function mountPersonSection(host, b, person) {
    if (!host || !person) return;
    if (!Array.isArray(person.past)) person.past = [];
    if (!Array.isArray(person.pastPending)) person.pastPending = [];

    const wrap = el('div', 'mind-person');

    const rerender = () => {
      const fresh = wrap.parentNode;
      if (!fresh) return;
      wrap.innerHTML = '';
      paint();
    };

    function paint() {
      handle.style.display = 'flex';
      wrap.style.display = 'block';

      const title = el('div', 'mind-sec-title');
      title.appendChild(el('span', '', '经历'));
      const add = el('button', 'mini', '＋ 添加');
      add.onclick = () => {
        person.past.push({ id: uid('pa'), when: '', what: '', left: '', show: '', from: 'manual' });
        save(b);
        rerender();
      };
      title.appendChild(add);
      wrap.appendChild(title);
      wrap.appendChild(el('div', 'mind-sec-hint',
        '经历不出现在正文里，只用来解释人物为什么这样做。' +
        '「表现」必须是一个能写出来的动作。'));

      if (!person.past.length) {
        wrap.appendChild(el('div', 'mind-empty', '还没有经历。留空＝这个人物没有过往可用，不影响写作。'));
      } else {
        person.past.forEach(e => wrap.appendChild(pastRow(b, person, e, 0, rerender)));
      }

      const pend = person.pastPending || [];
      if (pend.length) {
        const pt = el('div', 'mind-sec-title mind-pend-title');
        pt.appendChild(el('span', '', '候选'));
        pt.appendChild(el('span', 'mind-pend-n', String(pend.length)));
        wrap.appendChild(pt);
        wrap.appendChild(el('div', 'mind-sec-hint',
          '从已写正文里提取的，采纳后才进提示词。不处理也不影响写作。'));
        pend.forEach(e => wrap.appendChild(pendRow(b, person, e, rerender)));
      }
    }

    /* 折叠头：默认收起，避免人物弹窗太长 */
    const handle = el('div', 'mind-handle');
    const open = el('button', 'mind-open', '◈ 经历与心智');
    const pendCount = (person.pastPending || []).length;
    if (pendCount) open.appendChild(el('span', 'mind-pend-n', String(pendCount)));
    handle.appendChild(open);
    wrap.appendChild(handle);

    function openIt() {
      handle.style.display = 'none';
      wrap.innerHTML = '';
      paint();
    }
    if (person.past.length) {
      /* 已有经历的直接展开 */
      paint();
    } else {
      wrap.innerHTML = '';
      wrap.appendChild(handle);
      open.onclick = openIt;
    }

    host.appendChild(wrap);
  }

  /* ==========================================================
     二、开关面板（分节正文页）
     ========================================================== */
  function openSwitch(b, unit) {
    if (!b.mindCfg) b.mindCfg = { on: false, unitOverride: {} };
    const cfg = b.mindCfg;
    const base = !!cfg.on;
    const ov = cfg.unitOverride || {};
    const uKey = unit ? MIND.keyOf(unit) : null;
    const hasOv = !!(uKey && Object.prototype.hasOwnProperty.call(ov, uKey));
    const cur = MIND.on(b, unit);
    const st = MIND.stats(b, unit);

    const host = el('div', 'mat-confirm-back');
    const card = el('div', 'mat-confirm-card mind-switch-card');
    const head = el('h2', '', '人物心智');
    const x = el('button', 'close', '×');
    head.appendChild(x);
    card.appendChild(head);

    const info = el('div', 'hint');
    info.textContent = cur
      ? (st.empty
        ? '已开启，但当前没有任何经历或牌面 —— 不会注入任何内容，提示词与关闭时完全一致。'
        : '已开启：' + st.people + ' 位人物共 ' + st.past + ' 条经历'
          + (st.cards ? '，牌面 ' + st.cards + ' 条' : '，无牌面')
          + '。生成正文时会加入提示词。')
      : '已关闭。提示词与原来完全一致，一个字符都不加。';
    card.appendChild(info);

    /* 书级默认 */
    const lv = el('div', 'mind-lv');
    lv.appendChild(el('div', 'mind-lv-t', '全书默认'));
    const seg = el('div', 'mind-seg');
    const off = el('button', 'mind-seg-btn' + (base ? '' : ' on'), '关');
    const onb = el('button', 'mind-seg-btn' + (base ? ' on' : ''), '开');
    off.onclick = () => { cfg.on = false; save(b); close(); refreshBtn(); openSwitch(b, unit); };
    onb.onclick = () => { cfg.on = true; save(b); close(); refreshBtn(); openSwitch(b, unit); };
    seg.appendChild(off); seg.appendChild(onb);
    lv.appendChild(seg);
    card.appendChild(lv);

    /* 本节临时覆盖 */
    if (unit) {
      const lv2 = el('div', 'mind-lv');
      lv2.appendChild(el('div', 'mind-lv-t', '这一节'));
      const seg2 = el('div', 'mind-seg');
      const g1 = el('button', 'mind-seg-btn' + (!hasOv ? ' on' : ''), '跟随默认（' + (base ? '开' : '关') + '）');
      g1.onclick = () => {
        if (uKey) delete cfg.unitOverride[uKey];
        save(b); close(); refreshBtn(); openSwitch(b, unit);
      };
      const g2 = el('button', 'mind-seg-btn' + (hasOv && ov[uKey] ? ' on' : ''), '强制开');
      g2.onclick = () => {
        if (uKey) cfg.unitOverride[uKey] = true;
        save(b); close(); refreshBtn(); openSwitch(b, unit);
      };
      const g3 = el('button', 'mind-seg-btn' + (hasOv && !ov[uKey] ? ' on' : ''), '强制关');
      g3.onclick = () => {
        if (uKey) cfg.unitOverride[uKey] = false;
        save(b); close(); refreshBtn(); openSwitch(b, unit);
      };
      seg2.appendChild(g1); seg2.appendChild(g2); seg2.appendChild(g3);
      lv2.appendChild(seg2);
      card.appendChild(lv2);
    }

    /* 会注入什么 */
    const box = el('div', 'mind-what');
    box.appendChild(el('div', 'mind-lv-t', '开启后加入提示词'));
    const ul = el('div', 'mind-what-list');
    ul.appendChild(el('div', 'mind-what-item',
      '· 人物经历 ' + st.past + ' 条（' + st.people + ' 人）'
      + (st.past ? '' : ' —— 空，不注入')));
    ul.appendChild(el('div', 'mind-what-item',
      '· 本场牌面 ' + st.cards + ' 条' + (st.cards ? '' : ' —— 空，不注入')));
    ul.appendChild(el('div', 'mind-what-item', '· 使用约束与风格守卫（有内容时自动附带）'));
    box.appendChild(ul);
    card.appendChild(box);

    const acts = el('div', 'sheet-acts');
    const ok = el('button', 'primary-btn', '知道了');
    ok.onclick = () => close();
    acts.appendChild(ok);
    card.appendChild(acts);

    host.appendChild(card);
    document.body.appendChild(host);
    function close() { host.remove(); }
    x.onclick = close;
    host.onclick = (e) => { if (e.target === host) close(); };
  }

  /* 开关改变后同步工具栏按钮文字（不重绘整个页面，避免打断用户） */
  function refreshBtn() {
    const btn = document.querySelector('.mind-btn');
    if (!btn) return;
    const u = unitOfNow();
    if (u) paintBtn(btn, u);
  }

  /* ==========================================================
     三、牌面编辑器（悬浮，按单元）
     ========================================================== */
  function openCards(b, unit) {
    if (!unit) return;
    if (!Array.isArray(unit.sceneCards)) unit.sceneCards = [];

    const host = el('div', 'mat-confirm-back');
    const card = el('div', 'mat-confirm-card mind-cards-card');

    const close = () => host.remove();

    function paint() {
      card.innerHTML = '';
      const head = el('h2', '', '这一场的牌面');
      const x = el('button', 'close', '×');
      head.appendChild(x);
      card.appendChild(head);
      x.onclick = close;

      card.appendChild(el('div', 'hint',
        '谁手上有什么信息。角色只能依据"他知道的"做判断，信息差就是算计的来源。'));

      const body = el('div', 'mind-cards-body');

      if (!unit.sceneCards.length) {
        body.appendChild(el('div', 'mind-empty', '还没有设置牌面。留空＝写正文时不注入，不影响原有流程。'));
      }

      unit.sceneCards.forEach((c, ci) => {
        const box = el('div', 'mind-card-item');

        const top = el('div', 'mind-card-top');
        const whoIn = el('input', 'mind-in');
        whoIn.value = c.who || '';
        whoIn.placeholder = '谁（陈婉清）';
        whoIn.oninput = () => { c.who = whoIn.value; save(b); };
        top.appendChild(whoIn);
        const del = el('button', 'mini danger-t', '删除');
        del.onclick = () => {
          unit.sceneCards.splice(ci, 1);
          save(b); paint();
        };
        top.appendChild(del);
        box.appendChild(top);

        ['knows', 'notKnow'].forEach((key) => {
          if (!Array.isArray(c[key])) c[key] = [];
          const lb = el('div', 'mind-card-lb', key === 'knows' ? '知道' : '不知道（关键）');
          box.appendChild(lb);
          c[key].forEach((line, li) => {
            const r = el('div', 'mind-kv');
            const inp = el('input', 'mind-in');
            inp.value = line || '';
            inp.placeholder = key === 'knows' ? '万丽是周子豪的新女友' : '陈婉清有东海龙珠';
            inp.oninput = () => { c[key][li] = inp.value; save(b); };
            r.appendChild(inp);
            const rm = el('button', 'mini danger-t', '×');
            rm.onclick = () => { c[key].splice(li, 1); save(b); paint(); };
            r.appendChild(rm);
            box.appendChild(r);
          });
          const add = el('button', 'mini mind-add', '＋ 加一条');
          add.onclick = () => { c[key].push(''); save(b); paint(); };
          box.appendChild(add);
        });

        body.appendChild(box);
      });

      card.appendChild(body);

      const acts = el('div', 'sheet-acts');
      const addP = el('button', 'mini', '＋ 加一个人');
      addP.onclick = () => {
        unit.sceneCards.push({ who: '', knows: [''], notKnow: [''] });
        save(b); paint();
      };
      const done = el('button', 'primary-btn', '完成');
      done.onclick = close;
      acts.appendChild(addP);
      acts.appendChild(done);
      card.appendChild(acts);
    }

    paint();
    host.appendChild(card);
    document.body.appendChild(host);
    host.onclick = (e) => { if (e.target === host) close(); };
  }

  /* ==========================================================
     四、候选提取（手动触发）
     ----------------------------------------------------------
     读刚写好的这一节，找出「可能成为经历的东西」，
     追加到相关人物的 pastPending。不弹窗、不自动采纳。
     ========================================================== */
  async function extractPending(b, unit) {
    const parts = (unit.steps && unit.steps.draft && unit.steps.draft.parts) || [];
    const text = parts.filter(Boolean)
      .map(p => p.body || '').filter(Boolean).join('\n\n');
    if (!text.trim()) throw new Error('这一篇还没有正文');

    const people = (b.facts && b.facts.people) || [];
    if (!people.length) throw new Error('事实表里还没有人物');

    const names = people.map(p => p.name).filter(Boolean).join('、');

    const system =
      '你在帮一位作者整理人物经历。\n' +
      '读一段刚写好的正文，找出其中【可能成为某个人物过往】的东西。\n\n' +
      '【什么算经历】\n' +
      '· 让某个人物的处境、关系或认知发生了永久改变的事\n' +
      '· 例：被人背叛、失去亲人、被人救了、欠下人情、被人当众羞辱\n' +
      '· 不算：一次普通的争执、一次误会解开、日常的交易\n\n' +
      '【判据】\n' +
      '· 问自己：这件事发生之后，这个人做别的事的方式会变吗？\n' +
      '· 不会变 → 不算经历，不要输出\n\n' +
      '【输出格式】严格按下面，一件事一段，没有任何额外说明：\n' +
      '人物：姓名\n' +
      '发生了什么：一句话\n\n' +
      '最多输出 3 条。如果这一段没有任何东西够格，直接输出：无';

    const user = '【这一段正文】\n' + text.slice(0, 6000) +
      '\n\n【可用人物】' + names + '\n\n请找出够格成为经历的事。';

    const raw = await API.chat({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      temperature: 0.3,
      maxTokens: 800
    });

    if (!raw || /^无\s*$/.test(raw.trim())) return [];

    /* 解析 */
    const added = [];
    const chunks = String(raw).split(/\n(?=人物[:：])/);
    chunks.forEach(ch => {
      const who = (ch.match(/人物[:：]\s*(.+)/) || [])[1];
      const what = (ch.match(/发生了什么[:：]\s*(.+)/) || [])[1];
      if (!who || !what) return;
      const person = people.find(p => (p.name || '').trim() === who.trim()) ||
                     people.find(p => who.indexOf(p.name) >= 0 && p.name);
      if (!person) return;
      if (!Array.isArray(person.pastPending)) person.pastPending = [];
      const item = {
        id: uid('pp'),
        step: unit.idx + 1,
        when: '',
        what: what.trim(),
        left: '',
        show: '',
        at: Date.now()
      };
      person.pastPending.push(item);
      added.push({ person: person.name, what: item.what });
    });
    save(b);
    return added;
  }

  /* ==========================================================
     挂载：分节正文页的「✧ 心智」按钮
     ========================================================== */
  const MARK = 'data-mind-btn';

  /* 单元详情页的 view 是 'unit'，单元列表是 'units'，两处都要认 */
  function unitOfNow() {
    try {
      if (A.view !== 'unit' && A.view !== 'units') return null;
      if (!A.cur || !A.cur.units) return null;
      if (typeof A.curUnit === 'function') return A.curUnit() || null;
      return A.cur.units.find(u => u.idx === A.curUnitIdx) || null;
    } catch (e) { return null; }
  }

  function injectBtn() {
    if (A.view !== 'unit') return;
    const u = unitOfNow();
    if (!u) return;
    /* 找一个锚：顶部操作区 */
    const bar = document.querySelector('.unit-ops') || document.querySelector('.unit-bar');
    if (!bar) return;
    if (bar.querySelector('[' + MARK + ']')) return;

    const btn = el('button', 'mini mind-btn');
    paintBtn(btn, u);
    btn.setAttribute(MARK, '1');
    btn.onclick = () => openSwitch(A.cur, u);
    bar.appendChild(btn);
  }

  function paintBtn(btn, u) {
    const on = MIND.on(A.cur, u);
    btn.textContent = on ? '✧ 心智 开' : '✧ 心智 关';
    btn.classList.toggle('on', on);
  }

  function start() {
    const root = document.getElementById('stage') || document.body;
    const mo = new MutationObserver(() => {
      if (A.view === 'unit') injectBtn();
    });
    mo.observe(root, { childList: true, subtree: true });
    setTimeout(injectBtn, 700);
  }

  window.MINDPANEL = {
    mountPersonSection,
    openSwitch,
    openCards,
    extractPending,
    start
  };
  start();
})();
