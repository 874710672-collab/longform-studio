/* appfacts.js — 硬事实表查看与编辑：人物 / 世界规则 / 物品 / 时间线 / 伏笔 */
(function () {
  const A = window.APP;
  const el = A.el;
  const toast = A.toast;
  const stage = A.stage;

  function cur() { return A.cur; }

  /* 事实表当前分区：people / world / items / fs / time
     存在 localStorage（界面偏好，不是书的数据） */
  const TAB_KEY = 'll_facts_tab_v1';
  let factsTab = 'people';
  try { factsTab = IDB.getItem(TAB_KEY) || 'people'; } catch (e) {}

  function renderFacts() {
    const b = cur();
    if (!b) { A.setView('home'); A.render(); return; }
    /* 历史数据里可能有重复锚点（旧版本每应用一次就加一条），打开时顺手清掉 */
    dedupeAnchors(b);
    const f = b.facts || {};

    /* 概览 */
    const top = el('div', 'card');
    const h = el('h3', '', '硬事实表');
    const peopleN = (f.people || []).length;
    const worldN = (f.world || []).length;
    const openFs = (b.foreshadow || []).filter(x => x.status === 'open').length;
    const itemsN = (f.items || []).length;
    h.appendChild(el('span', 'tag', `${peopleN} 人 · ${worldN} 条规则 · ${itemsN} 件道具 · ${openFs} 条待收伏笔`));
    top.appendChild(h);
    top.appendChild(el('div', 'hint', '这张表是所有单元共用的底座。只增不改——改了就前后对不上。'));

    /* 五个分区标签 */
    const nav = el('div', 'fi-tabs');
    const TABS = [
      { k: 'people', label: '人物', n: peopleN },
      { k: 'world',  label: '世界规则', n: worldN },
      { k: 'items',  label: '关键道具', n: itemsN },
      { k: 'fs',     label: '伏笔账', n: openFs },
      { k: 'time',   label: '时间线', n: (f.anchors || []).length }
    ];
    if (!TABS.some(t => t.k === factsTab)) factsTab = 'people';
    TABS.forEach(t => {
      const btn = el('button', 'fi-tab' + (factsTab === t.k ? ' on' : ''));
      btn.appendChild(el('span', '', t.label));
      if (t.n) btn.appendChild(el('span', 'fi-tab-n', String(t.n)));
      btn.onclick = () => {
        if (factsTab === t.k) return;
        factsTab = t.k;
        try { IDB.setItem(TAB_KEY, factsTab); } catch (e) {}
        A.render();
      };
      nav.appendChild(btn);
    });
    top.appendChild(nav);
    stage.appendChild(top);

    /* 人物 */
    if (factsTab === 'people') {
    /* 能力注入开关（AI 可选读） */
    const abCfg = b.abilityCfg || (b.abilityCfg = { on: false });
    const anyAbility = (f.people || []).some(p => Array.isArray(p.abilities) && p.abilities.length);
    const abBar = el('div', 'card ab-cfg-bar');
    const abRow = el('div', 'ab-cfg-row');
    abRow.appendChild(el('span', 'ab-cfg-t', '能力注入 AI'));
    const abBtn = el('button', 'mini' + (abCfg.on ? ' on' : ''), abCfg.on ? '开' : '关');
    abBtn.onclick = () => {
      abCfg.on = !abCfg.on;
      A.persist();
      A.render();
    };
    abRow.appendChild(abBtn);
    abBar.appendChild(abRow);
    abBar.appendChild(el('div', 'hint',
      (anyAbility
        ? '交棒单自动提取的人物能力（技能）。默认只有你能看。'
        : '还没有能力记录——完成一篇交棒单后会自动提取。') +
      '打开后，生成单元立意 / 出场配置时会把「人物能力」写进提示词。'
    ));
    stage.appendChild(abBar);

    /* 表现样本注入开关（AI 可选读） */
    const smCfg = b.sampleCfg || (b.sampleCfg = { on: false });
    const anySample = (f.people || []).some(p => Array.isArray(p.samples) && p.samples.length);
    const smBar = el('div', 'card ab-cfg-bar');
    const smRow = el('div', 'ab-cfg-row');
    smRow.appendChild(el('span', 'ab-cfg-t', '表现样本注入 AI'));
    const smBtn = el('button', 'mini' + (smCfg.on ? ' on' : ''), smCfg.on ? '开' : '关');
    smBtn.onclick = () => {
      smCfg.on = !smCfg.on;
      A.persist();
      A.render();
    };
    smRow.appendChild(smBtn);
    smBar.appendChild(smRow);
    smBar.appendChild(el('div', 'hint',
      '表现样本＝从正文里挑出的该人物段落，AI 写正文时照它模仿说话方式/行为。' +
      (anySample ? '' : '书里还没有样本（在人物「编辑」里添加）。') +
      '<br>建议：主要人物 2-5 个，每人 1-3 段，每段 100-200 字（太长会撑大提示词）。' +
      '<br>开关关着＝正文提示词一个字都不变。'
    ));
    stage.appendChild(smBar);

    const pc = el('div', 'card');
    const ph = el('h3', '', '人物');
    ph.appendChild(el('span', 'tag', peopleN ? String(peopleN) : '空'));
    pc.appendChild(ph);

    if (!peopleN) {
      pc.appendChild(el('div', 'empty-tip', '还没有人物。回到「全书层 → 人物总表」生成并应用，或在本篇「出场配置」写入新人物。'));
    } else {
      (f.people || []).forEach((p, i) => {
        const row = el('div', 'fact-item');
        const line = el('div', 'fi-line');
        line.appendChild(el('b', '', p.name || '（无名）'));
        line.appendChild(el('span', 'g' + (p.gender === '男' ? 'm' : p.gender === '女' ? 'f' : ''), p.gender || '缺性别'));
        if (p.age) line.appendChild(el('span', 'sub', p.age + '岁'));
        if (p.role) line.appendChild(el('span', 'sub', p.role));
        if (p.firstUnit) line.appendChild(el('span', 'sub', '第' + p.firstUnit + '篇登场'));
        row.appendChild(line);
        if (p.voice) row.appendChild(el('div', 'fi-voice', '说话方式：' + p.voice));
        if (p.catchphrase) {
          const cp = el('div', 'fi-catch', '口头禅：' + p.catchphrase);
          row.appendChild(cp);
        }
        /* 能力/技能：卡片上只显示最新添加的一条，其余在「编辑」弹窗里看 */
        if (Array.isArray(p.abilities) && p.abilities.length) {
          /* 最新添加的那条：at 最大；at 相同（同一篇里一起加的）取数组里靠后的（push 顺序） */
          const last = p.abilities
            .map((a, idx) => ({ a, idx }))
            .sort((x, y) => ((y.a.at || 0) - (x.a.at || 0)) || (y.idx - x.idx))[0].a;
          if (last) {
            const ab = el('div', 'fi-abil');
            const it = el('div', 'fi-abil-item');
            const k = last.kind || '获得';
            it.appendChild(el('span', 'fi-abil-k ' + (k === '失去' ? 'lost' : k === '升级' ? 'up' : 'gain'), k));
            it.appendChild(el('span', 'fi-abil-u', '第' + (last.unit || '?') + '篇'));
            it.appendChild(el('span', 'fi-abil-t', last.ability || ''));
            if (p.abilities.length > 1) {
              it.appendChild(el('span', 'fi-abil-more', '（共 ' + p.abilities.length + ' 条）'));
            }
            ab.appendChild(it);
            row.appendChild(ab);
          }
        }
        if (p.status) {
          const st = el('div', 'fi-status');
          st.appendChild(el('span', 'sub', '当前状态：'));
          st.appendChild(el('span', '', p.status));
          row.appendChild(st);
        }
        const ops = el('div', 'fi-ops');
        const ed = el('button', 'mini', '编辑');
        ed.onclick = () => editPerson(b, i);
        const del = el('button', 'mini danger-t', '删除');
        del.onclick = () => {
          if (!confirm(`从事实表删除「${p.name}」？\n\n已经写好的正文不会变，但后面生成的单元将不再知道这个人。`)) return;
          b.facts.people.splice(i, 1);
          Books.pushHistory(b, '删除人物', p.name || '');
          A.persist(); A.render();
          toast('已删除');
        };
        ops.appendChild(ed); ops.appendChild(del);
        row.appendChild(ops);
        pc.appendChild(row);
      });
    }
    stage.appendChild(pc);
    }

    /* 世界规则 */
    if (factsTab === 'world') {
    const wc = el('div', 'card');
    const wh = el('h3', '', '世界规则');
    wh.appendChild(el('span', 'tag', worldN ? String(worldN) : '空'));
    wc.appendChild(wh);
    wc.appendChild(el('div', 'hint', '写死的硬规则，每个单元生成时都会带上，模型不能违反。'));

    const wbar = el('div', 'list-acts');
    const wadd = el('button', 'mini on', '＋ 新增规则');
    wadd.onclick = () => editWorldRule(b, -1);
    wbar.appendChild(wadd);
    wc.appendChild(wbar);

    if (!worldN) wc.appendChild(el('div', 'empty-tip', '还没有世界规则。点「＋ 新增规则」手动加，或从人物总表里生成。'));
    else (f.world || []).forEach((w, i) => {
      const row = el('div', 'fact-item');
      const line = el('div', 'fi-line');
      line.appendChild(el('span', '', typeof w === 'string' ? w : w.rule));
      row.appendChild(line);
      const ops = el('div', 'fi-ops');
      const ed = el('button', 'mini', '编辑');
      ed.onclick = () => editWorldRule(b, i);
      const del = el('button', 'mini danger-t', '删');
      del.onclick = () => {
        const txt = typeof w === 'string' ? w : w.rule;
        if (!confirm(`删除这条规则？\n\n「${txt}」\n\n已经写好的正文不会变，但后面生成的单元不再受它约束。`)) return;
        b.facts.world.splice(i, 1);
        Books.pushHistory(b, '删除世界规则', txt.slice(0, 30));
        A.persist(); A.render();
        toast('已删除');
      };
      ops.appendChild(ed); ops.appendChild(del);
      row.appendChild(ops);
      wc.appendChild(row);
    });
    stage.appendChild(wc);
    }

    /* 关键道具 */
    if (factsTab === 'items') appItemsCard(f, b);

    /* 伏笔 */
    if (factsTab === 'fs') {
    const fc = el('div', 'card');
    const fh = el('h3', '', '伏笔账');
    fh.appendChild(el('span', 'tag', (b.foreshadow || []).length + ' 条 · 待收 ' + openFs));
    fc.appendChild(fh);
    const fsbar = el('div', 'list-acts');
    const fsadd = el('button', 'mini on', '＋ 新增伏笔');
    fsadd.onclick = () => editForeshadow(b, null);
    fsbar.appendChild(fsadd);
    fc.appendChild(fsbar);

    if (!(b.foreshadow || []).length) {
      fc.appendChild(el('div', 'empty-tip', '还没有伏笔。写完交棒单并「应用到事实表」后会自动记录，也可以点上面手动加。'));
    } else {
      const sorted = [...(b.foreshadow || [])].sort((x, y) => {
        if (x.status !== y.status) return x.status === 'open' ? -1 : 1;
        return (x.planPay || 0) - (y.planPay || 0);
      });
      sorted.forEach(x => {
        const row = el('div', 'fact-item' + (x.status === 'paid' ? ' paid' : ''));
        const line = el('div', 'fi-line');
        line.appendChild(el('b', '', x.id));
        line.appendChild(el('span', x.status === 'open' ? 'badge ok' : 'badge', x.status === 'open' ? '待收' : '已收'));
        line.appendChild(el('span', '', x.desc));
        row.appendChild(line);
        const meta = el('div', 'sub', `第 ${x.plant} 篇埋 · 计划第 ${x.planPay} 篇收`);
        row.appendChild(meta);
        const ops = el('div', 'fi-ops');
        const ed = el('button', 'mini', '编辑');
        ed.onclick = () => editForeshadow(b, x);
        ops.appendChild(ed);
        if (x.status === 'open') {
          const mk = el('button', 'mini', '标记已收');
          mk.onclick = () => {
            x.status = 'paid';
            x.paidAt = x.paidAt || 0;
            A.persist(); A.render();
            toast('已标记为回收');
          };
          ops.appendChild(mk);
        } else {
          const re = el('button', 'mini', '改回待收');
          re.onclick = () => {
            x.status = 'open';
            x.paidAt = null;
            A.persist(); A.render();
            toast('已改回待收');
          };
          ops.appendChild(re);
        }
        const del = el('button', 'mini danger-t', '删');
        del.onclick = () => {
          if (!confirm(`删除伏笔 ${x.id}？\n\n「${x.desc}」\n\n删除后不再追踪这条线。`)) return;
          b.foreshadow = b.foreshadow.filter(y => y.id !== x.id);
          Books.pushHistory(b, '删除伏笔', x.id);
          A.persist(); A.render();
          toast('已删除');
        };
        ops.appendChild(del);
        row.appendChild(ops);
        fc.appendChild(row);
      });
    }
    stage.appendChild(fc);
    }

    /* 时间线 */
    if (factsTab === 'time') {
    const ac = el('div', 'card');
    const ah = el('h3', '', '时间线');
    const anchors = (f.anchors || []).slice().sort((x, y) => x.unit - y.unit);
    ah.appendChild(el('span', 'tag', anchors.length + ' 个锚点'));
    ac.appendChild(ah);
    ac.appendChild(el('div', 'hint',
      '每写完一篇，交棒单里的「时间地点」会记成一个锚点。用来看故事的时钟走到哪了——同一个单元只保留一条。'));

    const abar = el('div', 'list-acts');
    const aadd = el('button', 'mini on', '＋ 新增锚点');
    aadd.onclick = () => editAnchor(b, null);
    abar.appendChild(aadd);
    ac.appendChild(abar);
    if (!anchors.length) {
      ac.appendChild(el('div', 'empty-tip', '还没有时间锚点。生成交棒单并「应用到事实表」后会自动记录。'));
    } else {
      const tl = el('div', 'timeline');
      anchors.forEach((a, i) => {
        const row = el('div', 'tl-row' + (i === anchors.length - 1 ? ' latest' : ''));
        const dot = el('span', 'tl-dot');
        row.appendChild(dot);
        const body = el('div', 'tl-body');
        const head = el('div', 'tl-head');
        head.appendChild(el('b', '', '第' + a.unit + '篇'));
        head.appendChild(el('span', 'sub', a.event || ''));
        body.appendChild(head);
        body.appendChild(el('div', 'tl-time', a.time));
        row.appendChild(body);
        const ops = el('div', 'tl-ops');
        const ed = el('button', 'tl-mini', '编辑');
        ed.onclick = () => editAnchor(b, a);
        const del = el('button', 'tl-del', '×');
        del.onclick = () => {
          if (!confirm(`删除第 ${a.unit} 篇的时间锚点？\n\n「${a.time}」`)) return;
          b.facts.anchors = b.facts.anchors.filter(x => x.unit !== a.unit);
          A.persist(); A.render();
          toast('已删除这条时间锚点');
        };
        ops.appendChild(ed); ops.appendChild(del);
        row.appendChild(ops);
        tl.appendChild(row);
      });
      ac.appendChild(tl);
    }
    stage.appendChild(ac);
    }
  }

  /* 时间线锚点去重：每个单元只保留一条 */
  function dedupeAnchors(b) {
    const list = (b.facts && b.facts.anchors) || [];
    if (!list.length) return 0;
    const seen = new Map();
    list.forEach(a => { if (!seen.has(a.unit)) seen.set(a.unit, a); });
    if (seen.size === list.length) return 0;
    const removed = list.length - seen.size;
    b.facts.anchors = [...seen.values()].sort((x, y) => x.unit - y.unit);
    A.persist();
    return removed;
  }

  /* ---------- 编辑 / 新增时间锚点 ---------- */
  function editAnchor(b, a) {
    if (!b.facts.anchors) b.facts.anchors = [];
    const isNew = !a;
    const maxUnit = (b.units || []).length || 1;
    const curNo = a ? a.unit : ((b.units || []).filter(u => LEngine.docOf(u.steps.relay)).length || 1);

    let html = `<h2>${isNew ? '新增时间锚点' : '编辑第 ' + a.unit + ' 篇的锚点'}<button class="close">×</button></h2>`;
    html += `<div class="hint">锚点记录"这一篇结束时故事处于什么时间、什么地点"。同一个单元只保留一条。</div>`;

    html += `<div class="field"><label>第几篇</label>
      <input type="number" id="ancUnit" min="1" max="${maxUnit + 20}" value="${curNo}"></div>`;

    html += `<div class="field"><label>时间地点</label>
      <textarea id="ancTime" rows="2" placeholder="例：妖潮攻城日后第三日，城内伤病营">${esc(a ? a.time : '')}</textarea></div>`;

    html += `<div class="field"><label>这一篇解决了什么（可选）</label>
      <input id="ancEvent" value="${esc(a ? (a.event || '') : '')}" placeholder="例：林雪第一次清醒"></div>`;

    html += `<div class="sheet-acts"><button class="primary-btn" id="saveAnc">保存</button></div>`;

    A.sheet(html, (root) => {
      const unitIn = root.querySelector('#ancUnit');
      const timeIn = root.querySelector('#ancTime');
      const eventIn = root.querySelector('#ancEvent');
      timeIn.focus();

      root.querySelector('#saveAnc').onclick = () => {
        const unit = parseInt(unitIn.value, 10);
        const time = timeIn.value.trim();
        const event = eventIn.value.trim();
        if (!unit || unit < 1) { toast('篇号要填正整数'); return; }
        if (!time) { toast('时间地点不能为空'); return; }

        /* 同一篇只保留一条 */
        const others = (b.facts.anchors || []).filter(x => x.unit !== (a ? a.unit : -1) && x.unit !== unit);
        const rec = { unit, time, event };

        if (isNew) {
          /* 新增时如果篇号已存在，覆盖 */
          const existIdx = others.findIndex(x => x.unit === unit);
          if (existIdx >= 0) others[existIdx] = rec;
          else others.push(rec);
          Books.pushHistory(b, '新增时间锚点', `第${unit}篇`);
          toast(existIdx >= 0 ? '该篇已有锚点，已更新' : '已添加锚点');
        } else {
          others.push(rec);
          Books.pushHistory(b, '编辑时间锚点', `第${unit}篇`);
          toast('已保存');
        }

        others.sort((x, y) => x.unit - y.unit);
        b.facts.anchors = others;
        A.persist(); A.closeSheet(); A.render();
      };
    });
  }

  /* ---------- 编辑 / 新增世界规则 ---------- */
  function editWorldRule(b, idx) {
    if (!b.facts.world) b.facts.world = [];
    const isNew = idx < 0;
    const old = isNew ? '' : (typeof b.facts.world[idx] === 'string' ? b.facts.world[idx] : b.facts.world[idx].rule);

    let html = `<h2>${isNew ? '新增世界规则' : '编辑世界规则'}<button class="close">×</button></h2>`;
    html += `<div class="hint">写对剧情有硬约束的规则，一句话一条。不要写常识。</div>`;
    html += `<div class="field"><label>规则内容</label>
      <textarea id="wrText" rows="3" placeholder="例：遗物超过七年无人认领会被销毁">${esc(old)}</textarea></div>`;
    html += `<div class="sheet-acts"><button class="primary-btn" id="saveWr">保存</button></div>`;

    A.sheet(html, (root) => {
      const ta = root.querySelector('#wrText');
      ta.focus();
      root.querySelector('#saveWr').onclick = () => {
        const val = ta.value.trim();
        if (!val) { toast('规则不能为空'); return; }
        if (isNew) {
          b.facts.world.push({ rule: val });
          Books.pushHistory(b, '新增世界规则', val.slice(0, 30));
          toast('已添加');
        } else {
          b.facts.world[idx] = { rule: val };
          Books.pushHistory(b, '编辑世界规则', val.slice(0, 30));
          toast('已保存');
        }
        A.persist(); A.closeSheet(); A.render();
      };
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------- 关键道具 ---------- */
  const ITEM_STATES = ['完好', '有缺', '已当掉', '已损毁', '已送出', '已消耗'];
  const BAD_STATES = { '已损毁': 1, '已消耗': 1 };

  function appItemsCard(f, b) {
    const c = el('div', 'card');
    const items = f.items || [];
    const h = el('h3', '', '关键道具');
    h.appendChild(el('span', 'tag', items.length ? items.length + ' 件' : '空'));
    c.appendChild(h);
    c.appendChild(el('div', 'hint',
      '会跨篇流转的东西写这里（刀、证物、信物、钱）。写清「在哪几篇用到」，写单元时自动带进去。'
      + '日用杂物不用记。'));

    const bar = el('div', 'list-acts');
    const add = el('button', 'mini on', '＋ 新增道具');
    add.onclick = () => editItem(b, null);
    bar.appendChild(add);
    c.appendChild(bar);

    if (!items.length) {
      c.appendChild(el('div', 'empty-tip', '还没有道具记录。写单元时提到的关键物件会在这里提示收录。'));
      stage.appendChild(c);
      return;
    }

    /* 按状态排序：还能用的在前 */
    const sorted = [...items].sort((x, y) => {
      const ax = BAD_STATES[x.state] ? 1 : 0, ay = BAD_STATES[y.state] ? 1 : 0;
      if (ax !== ay) return ax - ay;
      const ux = Math.min.apply(null, (x.useUnits || []).concat([9999]));
      const uy = Math.min.apply(null, (y.useUnits || []).concat([9999]));
      return ux - uy;
    });

    sorted.forEach(it => {
      const dead = BAD_STATES[it.state];
      const row = el('div', 'fact-item' + (dead ? ' paid' : ''));
      const line = el('div', 'fi-line');
      line.appendChild(el('b', '', it.name || '（无名）'));
      const stCls = it.state === '完好' ? 'badge ok'
        : (it.state === '有缺' ? 'badge warn' : 'badge');
      line.appendChild(el('span', stCls, it.state || '完好'));
      if (it.holder) line.appendChild(el('span', 'sub', '持有：' + it.holder));
      row.appendChild(line);

      if (it.origin) row.appendChild(el('div', 'fi-voice', '来历：' + it.origin));

      const us = (it.useUnits || []).slice().sort((a, c2) => a - c2);
      const meta = el('div', 'sub');
      meta.textContent = us.length ? '使用篇：第 ' + us.join('、') + ' 篇' : '使用篇：未设定';
      row.appendChild(meta);

      if (it.note) row.appendChild(el('div', 'sub', it.note));

      const ops = el('div', 'fi-ops');
      const ed = el('button', 'mini', '编辑');
      ed.onclick = () => editItem(b, it);
      ops.appendChild(ed);

      /* 快速改状态 */
      const nx = ITEM_STATES.indexOf(it.state || '完好');
      if (nx >= 0 && nx < ITEM_STATES.length - 1) {
        const nxt = el('button', 'mini', '→ ' + ITEM_STATES[nx + 1]);
        nxt.title = '把状态改为「' + ITEM_STATES[nx + 1] + '」';
        nxt.onclick = () => {
          it.state = ITEM_STATES[nx + 1];
          Books.pushHistory(b, '道具状态', it.name + ' → ' + it.state);
          A.persist(); A.render();
          toast(it.name + ' 已改为「' + it.state + '」');
        };
        ops.appendChild(nxt);
      }

      const del = el('button', 'mini danger-t', '删');
      del.onclick = () => {
        if (!confirm('删除道具「' + it.name + '」？\n\n删除后不再追踪这件东西。')) return;
        b.facts.items = b.facts.items.filter(y => y !== it);
        Books.pushHistory(b, '删除道具', it.name);
        A.persist(); A.render();
        toast('已删除');
      };
      ops.appendChild(del);
      row.appendChild(ops);
      c.appendChild(row);
    });

    stage.appendChild(c);
  }

  function editItem(b, it) {
    const isNew = !it;
    if (!b.facts.items) b.facts.items = [];
    const d = it || { name: '', origin: '', holder: '', useUnits: [], state: '完好', note: '' };
    const units = (d.useUnits || []).slice().sort((x, y) => x - y);

    let html = `<h2>${isNew ? '新增关键道具' : '编辑道具'}<button class="close">×</button></h2>`;
    html += `<div class="field"><label>名称</label><input id="itName" value="${esc(d.name)}" placeholder="例：祖传菜刀"></div>`;
    html += `<div class="field"><label>来历</label><textarea id="itOrigin" rows="2" placeholder="怎么来的、有什么特征">${esc(d.origin)}</textarea></div>`;
    html += `<div class="field"><label>持有者 / 当前位置</label><input id="itHolder" value="${esc(d.holder)}" placeholder="例：林建军 / 镇上当铺"></div>`;
    html += `<div class="field"><label>当前状态</label><select id="itState">`;
    ITEM_STATES.forEach(st => {
      html += `<option value="${st}"${(d.state || '完好') === st ? ' selected' : ''}>${st}</option>`;
    });
    html += `</select></div>`;
    html += `<div class="field"><label>使用篇（第几篇会用到）</label>`;
    html += `<div class="hint">填单元序号，可加多个。写到那一篇时系统会提醒你让它出场。</div>`;
    html += `<div class="it-tags" id="itTags">`;
    units.forEach(n => {
      html += `<span class="it-tag" data-n="${n}">第${n}篇<i>×</i></span>`;
    });
    html += `</div>`;
    html += `<div class="it-add"><input type="number" id="itNewUnit" min="1" placeholder="篇号"><button class="mini" id="itAddBtn">＋ 加入</button></div>`;
    html += `</div>`;
    html += `<div class="field"><label>备注</label><input id="itNote" value="${esc(d.note)}" placeholder="可选"></div>`;
    html += `<div class="sheet-acts"><button class="primary-btn" id="saveIt">保存</button></div>`;

    A.sheet(html, (root) => {
      const tags = root.querySelector('#itTags');
      function addTag(n) {
        if (!n || n < 1) return;
        if ([...tags.querySelectorAll('.it-tag')].some(t => +t.dataset.n === n)) return;
        const sp = document.createElement('span');
        sp.className = 'it-tag';
        sp.dataset.n = n;
        sp.innerHTML = '第' + n + '篇<i>×</i>';
        tags.appendChild(sp);
        bindTag(sp);
      }
      function bindTag(sp) {
        sp.querySelector('i').onclick = () => sp.remove();
      }
      tags.querySelectorAll('.it-tag').forEach(bindTag);

      root.querySelector('#itAddBtn').onclick = () => {
        const inp = root.querySelector('#itNewUnit');
        addTag(parseInt(inp.value, 10));
        inp.value = '';
      };
      root.querySelector('#itNewUnit').onkeydown = (e) => {
        if (e.key === 'Enter') { addTag(parseInt(e.target.value, 10)); e.target.value = ''; }
      };

      root.querySelector('#saveIt').onclick = () => {
        const name = root.querySelector('#itName').value.trim();
        if (!name) { toast('请填名称'); return; }
        const useUnits = [...tags.querySelectorAll('.it-tag')]
          .map(t => +t.dataset.n).filter(n => n > 0).sort((a2, c2) => a2 - c2);

        const data = {
          name,
          origin: root.querySelector('#itOrigin').value.trim(),
          holder: root.querySelector('#itHolder').value.trim(),
          state: root.querySelector('#itState').value,
          useUnits,
          note: root.querySelector('#itNote').value.trim()
        };

        if (isNew) {
          data.id = 'it' + Date.now().toString(36).slice(-4);
          b.facts.items.push(data);
          Books.pushHistory(b, '新增道具', name);
          toast('已添加「' + name + '」');
        } else {
          Object.assign(it, data);
          Books.pushHistory(b, '编辑道具', name);
          toast('已保存');
        }
        A.persist(); A.closeSheet(); A.render();
      };
    });
  }

  /* 取某篇相关的道具（给生成单元用） */
  function itemsForUnit(b, idx, castNames) {
    const items = (b.facts && b.facts.items) || [];
    const names = castNames || [];
    return items.filter(it => {
      if ((it.useUnits || []).indexOf(idx) >= 0) return true;
      if (it.holder && names.some(n => it.holder.indexOf(n) >= 0)) return true;
      return false;
    });
  }

  /* ---------- 编辑 / 新增伏笔 ---------- */
  function editForeshadow(b, fs) {
    if (!b.foreshadow) b.foreshadow = [];
    const isNew = !fs;
    const units = (b.units || []).length;
    const curNo = (b.units || []).filter(u => LEngine.docOf(u.steps.relay)).length || 1;

    let html = `<h2>${isNew ? '新增伏笔' : '编辑伏笔 ' + fs.id}<button class="close">×</button></h2>`;
    html += `<div class="hint">描述要具体，方便后面回收时对得上。计划回收篇号是提醒，逾期会标红。</div>`;

    html += `<div class="field"><label>伏笔描述</label>
      <textarea id="fsDesc" rows="3" placeholder="例：城墙下有一道暗门">${esc(fs ? fs.desc : '')}</textarea></div>`;

    html += `<div class="grid2">
      <div class="field"><label>埋于第几篇</label>
        <input type="number" id="fsPlant" min="1" value="${fs ? (fs.plant || curNo) : curNo}"></div>
      <div class="field"><label>计划第几篇回收</label>
        <input type="number" id="fsPlan" min="1" value="${fs ? (fs.planPay || curNo + 3) : curNo + 3}"></div>
    </div>`;

    if (!isNew) {
      html += `<div class="field"><label>状态</label><select id="fsStatus">
        <option value="open"${fs.status === 'open' ? ' selected' : ''}>待收</option>
        <option value="paid"${fs.status === 'paid' ? ' selected' : ''}>已收</option>
      </select></div>`;
    }

    html += `<div class="sheet-acts"><button class="primary-btn" id="saveFs">保存</button></div>`;

    A.sheet(html, (root) => {
      const desc = root.querySelector('#fsDesc');
      desc.focus();
      root.querySelector('#saveFs').onclick = () => {
        const d = desc.value.trim();
        if (!d) { toast('描述不能为空'); return; }
        const plant = parseInt(root.querySelector('#fsPlant').value, 10) || curNo;
        const plan = parseInt(root.querySelector('#fsPlan').value, 10) || (curNo + 3);
        const statusEl = root.querySelector('#fsStatus');
        const status = statusEl ? statusEl.value : 'open';

        if (isNew) {
          b.fsSeq = (b.fsSeq || 0) + 1;
          const id = 'F' + String(b.fsSeq).padStart(2, '0');
          b.foreshadow.push({
            id, desc: d, plant, planPay: plan,
            paidAt: null, status: 'open', unitId: ''
          });
          Books.pushHistory(b, '新增伏笔', id + ' ' + d.slice(0, 20));
          toast('已添加伏笔 ' + id);
        } else {
          fs.desc = d;
          fs.plant = plant;
          fs.planPay = plan;
          fs.status = status;
          if (status === 'paid' && !fs.paidAt) fs.paidAt = curNo;
          if (status === 'open') fs.paidAt = null;
          Books.pushHistory(b, '编辑伏笔', fs.id);
          toast('已保存');
        }
        A.persist(); A.closeSheet(); A.render();
      };
    });
  }

  /* ---------- 口头禅说明 ---------- */
  function showCatchHelp() {
    const host = document.createElement('div');
    host.className = 'mat-confirm-back';
    host.innerHTML =
      '<div class="mat-confirm-card catch-help-card">'
      + '<h2>口头禅怎么写<button class="close">×</button></h2>'
      + '<div class="hint">不是每个人物都需要口头禅。大部分人物留空就好——'
      + '只有那种"一开口就认得出是他"的人才值得加。</div>'

      + '<div class="ch-sec">'
      + '<h3>格式</h3>'
      + '<div class="ch-fmt-big">「口头禅」｜什么时候说；一节最多几次</div>'
      + '<p class="ch-p">两样都写最稳。<b>只写条件</b>是靠场景控制；'
      + '<b>只写次数</b>是靠频率控制。<b>只写"经常说"</b>等于没写，AI 会每句都加。</p>'
      + '</div>'

      + '<div class="ch-sec">'
      + '<h3>两种常见写法</h3>'

      + '<div class="ch-type">'
      + '<b>跟场景走的</b>　只在特定时候冒出来'
      + '<div class="ch-ex">例：「哎哟」「我的天」「作孽哟」</div>'
      + '<div class="ch-fmt">写法：<code>「哎哟」｜吃到好东西、看见值钱货时；一节最多两次</code></div>'
      + '<div class="ch-tip">条件写得越具体越好。没写条件的这种口头禅，AI 会当成口头语每句都带。</div>'
      + '</div>'

      + '<div class="ch-type">'
      + '<b>跟句式绑的</b>　说话习惯带来的，几乎每次开口都可能带'
      + '<div class="ch-ex">例：「不是」「你懂的」「说句实在话」</div>'
      + '<div class="ch-fmt">写法：<code>「不是」｜急着辩解时才带；一节最多两次</code></div>'
      + '<div class="ch-tip">这类最容易滥用，<b>必须写次数上限</b>。写「随时」也行，但次数一定要给。</div>'
      + '</div>'

      + '<p class="ch-p" style="margin-top:10px">'
      + '分不清属于哪一种也没关系——<b>照着格式两样都写就行</b>，不用纠结分类。</p>'
      + '</div>'

      + '<div class="ch-sec">'
      + '<h3>三条设计要求</h3>'
      + '<ol class="ch-list">'
      + '<li><b>口头禅是人物的标记，不是人物的全部。</b>'
      + '一个人有口头禅，不代表每次开口都要用。同一节里同一个口头禅最多出现两次，'
      + '多了就变成漫画人物。</li>'
      + '<li><b>要贴人物身份。</b>渔村姑娘不会说「简直了」，老派商人不会说「绝绝子」，'
      + '年代戏不会说「OK」。口头禅的时代感、地域感、阶层感都要对上。</li>'
      + '<li><b>宁缺毋滥。</b>写不出贴切的口头禅，就留空。'
      + '硬凑一个反而会让人物变成标签。</li>'
      + '</ol>'
      + '</div>'

      + '<div class="ch-sec">'
      + '<h3>留空 = 没有口头禅</h3>'
      + '<p class="ch-p">留空不会让 AI 给他编一个，只会让 AI 不写口头禅。</p>'
      + '</div>'

      + '<div class="sheet-acts"><button class="primary-btn" id="chOk">知道了</button></div>'
      + '</div>';
    document.body.appendChild(host);
    const close = () => host.remove();
    host.querySelector('.close').onclick = close;
    host.querySelector('#chOk').onclick = close;
    host.onclick = (e) => { if (e.target === host) close(); };
  }

  /* ---------- 编辑人物 ---------- */
  /* ---------- 人物表现样本（正文片段，给 AI 模仿） ----------
     · 每行只显示一行（截断）
     · 点击一行 → 打开编辑窗口（可看全文/改/删）
     · 「＋ 添加样本」→ 新建窗口（粘贴） */
  function mountSampleSection(host, b, p) {
    if (!host) return;
    const el = A.el;
    const toast = A.toast;
    if (!Array.isArray(p.samples)) p.samples = [];

    const wrap = el('div', 'sm-edit');

    const paintable = () => {
      wrap.innerHTML = '';
      const head = el('div', 'sm-edit-head');
      head.appendChild(el('span', 'sm-edit-t', '表现样本'));
      if (p.samples.length) head.appendChild(el('span', 'sm-edit-n', p.samples.length + ' 段'));

      const add = el('button', 'mini sm-add-btn', '＋ 添加样本');
      add.onclick = () => openSampleEditor(b, p, null, () => { paintable(); });
      head.appendChild(add);
      wrap.appendChild(head);

      if (!p.samples.length) {
        wrap.appendChild(el('div', 'sm-edit-empty',
          '还没有表现样本。挑一段这个人物的正文（说话/动作）贴进来，AI 写正文时会照这个学。'));
        return;
      }

      wrap.appendChild(el('div', 'sm-edit-hint', '一行一段，点开可看全文、改、删。'));

      p.samples.forEach(sm => {
        const row = el('div', 'sm-edit-row');
        const txt = el('div', 'sm-edit-line');
        txt.textContent = (sm.text || '').replace(/\n/g, ' ').slice(0, 60) || '（空）';
        if (sm.fromUnit) txt.appendChild(el('span', 'sm-edit-from', '第' + sm.fromUnit + '篇'));
        row.appendChild(txt);
        row.onclick = () => openSampleEditor(b, p, sm, () => { paintable(); });
        wrap.appendChild(row);
      });
    };

    paintable();
    host.appendChild(wrap);
  }

  /* 样本编辑窗口：新建（sm=null）或编辑已有 */
  function openSampleEditor(b, p, sm, afterSave) {
    const el = A.el;
    const toast = A.toast;
    const isNew = !sm;
    const host = document.createElement('div');
    host.className = 'mat-confirm-back';
    host.innerHTML =
      '<div class="mat-confirm-card sm-editor-card">'
      + '<h2>' + (isNew ? '添加表现样本' : '表现样本') + '<button class="close">×</button></h2>'
      + '<div class="hint">从正文里挑一段（这个人物的说话/动作），贴进来。'
      + '<br>AI 写正文时会照这段话的「路子」模仿：句子长短、用字、节奏。</div>'
      + '<div class="sm-editor-from">'
      + '<span class="sub">来自第</span>'
      + '<input type="number" id="smFrom" class="sm-in sm-in-unit" value="' + ((sm && sm.fromUnit) || '') + '" placeholder="篇">'
      + '<span class="sub">篇（可留空）</span>'
      + '</div>'
      + '<textarea class="sm-in sm-ta" id="smTa" rows="8" placeholder="把正文里的一段贴在这里…"></textarea>'
      + '<div class="sm-editor-meta" id="smMeta"></div>'
      + '<div class="sheet-acts sm-acts">'
      + (isNew ? '' : '<button class="ghost-btn danger-t" id="smDel">删除</button>')
      + '<button class="ghost-btn" id="smCancel">取消</button>'
      + '<button class="primary-btn" id="smSave">保存</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(host);
    const ta = host.querySelector('#smTa');
    const meta = host.querySelector('#smMeta');
    ta.value = (sm && sm.text) || '';
    const upd = () => { meta.textContent = (ta.value || '').trim().length + ' 字'; };
    upd();
    ta.oninput = upd;

    const close = () => host.remove();
    host.querySelector('.close').onclick = close;
    host.querySelector('#smCancel').onclick = close;
    host.onclick = (e) => { if (e.target === host) close(); };

    host.querySelector('#smSave').onclick = () => {
      const t = ta.value || '';
      if (!t.trim()) { toast('内容不能空'); ta.focus(); return; }
      const fromUnit = Number(host.querySelector('#smFrom').value) || 0;
      if (isNew) {
        p.samples.push({
          id: 'sm' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 5),
          text: t.trim(),
          fromUnit: fromUnit || 0,
          at: Date.now()
        });
      } else {
        sm.text = t.trim();
        sm.fromUnit = fromUnit || 0;
      }
      A.persist();
      try { A.render(); } catch (e) {}
      close();
      A.toast(isNew ? '已添加样本' : '已保存');
      if (afterSave) afterSave();
    };

    if (!isNew) {
      const del = host.querySelector('#smDel');
      if (del) del.onclick = () => {
        p.samples = p.samples.filter(x => x.id !== sm.id);
        A.persist();
        try { A.render(); } catch (e) {}
        close();
        A.toast('已删除');
        if (afterSave) afterSave();
      };
    }

    setTimeout(() => ta.focus(), 60);
  }

  /* 人物编辑弹窗：能力区（交棒单提取 + 手动添加/编辑/删除） */
  function mountAbilitySection(host, b, p, root) {
    if (!host) return;
    const el = A.el;
    const toast = A.toast;
    if (!Array.isArray(p.abilities)) p.abilities = [];

    const wrap = el('div', 'ab-edit');

    /* 正在编辑的能力 id（空 = 不编辑），或 'new' 表示新增 */
    let editingId = null;
    let draft = null;   // { unit, ability, kind }

    const KINDS = ['获得', '升级', '失去'];

    const saveAll = () => {
      A.persist();
      try { A.render(); } catch (e) {}
    };

    /* 一行：显示态 或 编辑态 */
    function renderRow(a) {
      const row = el('div', 'ab-edit-row');
      const k = a.kind || '获得';

      if (editingId === a.id && draft) {
        row.classList.add('editing');
        const uIn = el('input', 'ab-in ab-in-unit');
        uIn.type = 'number';
        uIn.value = draft.unit || '';
        uIn.placeholder = '篇';
        uIn.oninput = () => { draft.unit = Number(uIn.value) || 0; };
        row.appendChild(uIn);

        const kSel = el('select', 'ab-in ab-in-kind');
        KINDS.forEach(x => {
          const o = document.createElement('option');
          o.value = x; o.textContent = x;
          if (x === draft.kind) o.selected = true;
          kSel.appendChild(o);
        });
        kSel.onchange = () => { draft.kind = kSel.value; };
        row.appendChild(kSel);

        const tIn = el('input', 'ab-in ab-in-txt');
        tIn.value = draft.ability || '';
        tIn.placeholder = '能力名称';
        tIn.oninput = () => { draft.ability = tIn.value; };
        row.appendChild(tIn);

        const ok = el('button', 'mini on ab-edit-ok', '✓');
        ok.title = '保存';
        ok.onclick = () => {
          const ab = String(draft.ability || '').trim();
          if (!ab) { toast('能力名称不能空'); tIn.focus(); return; }
          a.unit = Number(draft.unit) || 0;
          a.kind = draft.kind || '获得';
          a.ability = ab;
          editingId = null; draft = null;
          saveAll();
          paintable();
          toast('已保存');
        };
        row.appendChild(ok);

        const cancel = el('button', 'mini ab-edit-cancel', '取消');
        cancel.onclick = () => { editingId = null; draft = null; paintable(); };
        row.appendChild(cancel);

        setTimeout(() => tIn.focus(), 40);
        return row;
      }

      row.appendChild(el('span', 'fi-abil-k ' + (k === '失去' ? 'lost' : k === '升级' ? 'up' : 'gain'), k));
      row.appendChild(el('span', 'fi-abil-u', a.unit ? ('第' + a.unit + '篇') : '—'));
      row.appendChild(el('span', 'fi-abil-t', a.ability || ''));

      const ed = el('button', 'mini ab-edit-btn', '✎');
      ed.title = '编辑这条能力';
      ed.onclick = () => {
        editingId = a.id;
        draft = { unit: a.unit || 0, kind: a.kind || '获得', ability: a.ability || '' };
        paintable();
      };
      row.appendChild(ed);

      const del = el('button', 'mini danger-t ab-edit-del', '×');
      del.title = '删除这条能力';
      del.onclick = () => {
        p.abilities = p.abilities.filter(x => x.id !== a.id);
        saveAll();
        paintable();
        toast('已删除');
      };
      row.appendChild(del);
      return row;
    }

    /* 新增一行（编辑态） */
    function renderNewRow() {
      const row = el('div', 'ab-edit-row ab-edit-new editing');
      const uIn = el('input', 'ab-in ab-in-unit');
      uIn.type = 'number';
      uIn.value = draft.unit || '';
      uIn.placeholder = '篇';
      uIn.oninput = () => { draft.unit = Number(uIn.value) || 0; };
      row.appendChild(uIn);

      const kSel = el('select', 'ab-in ab-in-kind');
      KINDS.forEach(x => {
        const o = document.createElement('option');
        o.value = x; o.textContent = x;
        if (x === draft.kind) o.selected = true;
        kSel.appendChild(o);
      });
      kSel.onchange = () => { draft.kind = kSel.value; };
      row.appendChild(kSel);

      const tIn = el('input', 'ab-in ab-in-txt');
      tIn.value = draft.ability || '';
      tIn.placeholder = '能力名称';
      tIn.oninput = () => { draft.ability = tIn.value; };
      row.appendChild(tIn);

      const ok = el('button', 'mini on ab-edit-ok', '✓');
      ok.title = '添加';
      ok.onclick = () => {
        const ab = String(draft.ability || '').trim();
        if (!ab) { toast('能力名称不能空'); tIn.focus(); return; }
        p.abilities.push({
          id: 'ab' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 5),
          unit: Number(draft.unit) || 0,
          ability: ab,
          kind: draft.kind || '获得',
          at: Date.now()
        });
        editingId = null; draft = null;
        saveAll();
        paintable();
        toast('已添加');
      };
      row.appendChild(ok);

      const cancel = el('button', 'mini ab-edit-cancel', '取消');
      cancel.onclick = () => { editingId = null; draft = null; paintable(); };
      row.appendChild(cancel);

      setTimeout(() => tIn.focus(), 40);
      return row;
    }

    const paintable = () => {
      wrap.innerHTML = '';
      const head = el('div', 'ab-edit-head');
      head.appendChild(el('span', 'ab-edit-t', '能力（技能）'));
      if (p.abilities.length) {
        head.appendChild(el('span', 'ab-edit-n', p.abilities.length + ' 条'));
      }
      const addBtn = el('button', 'mini ab-add-btn', '＋ 手动添加');
      addBtn.onclick = () => {
        if (editingId === 'new') return;
        editingId = 'new';
        draft = { unit: 0, kind: '获得', ability: '' };
        paintable();
      };
      head.appendChild(addBtn);
      wrap.appendChild(head);

      if (!p.abilities.length && editingId !== 'new') {
        wrap.appendChild(el('div', 'ab-edit-empty',
          '还没有能力记录。交棒单会自动提取每篇的技能变化；也可以点「＋ 手动添加」。'));
        return;
      }

      wrap.appendChild(el('div', 'ab-edit-hint',
        '来自交棒单的自动提取，只增不减。可手动添加、编辑或删除。'));

      if (editingId === 'new' && draft) {
        wrap.appendChild(renderNewRow());
      }

      /* 按篇数倒序（最新在上） */
      p.abilities.slice().sort((a, b2) => (b2.unit || 0) - (a.unit || 0)).forEach(a => {
        wrap.appendChild(renderRow(a));
      });
    };

    paintable();
    host.appendChild(wrap);
  }

  function editPerson(b, i) {
    const p = b.facts.people[i];
    if (typeof p.catchphrase !== 'string') p.catchphrase = '';
    const esc = (v) => String(v || '').replace(/"/g, '&quot;');
    let html = `<h2>编辑人物<button class="close">×</button></h2>`;
    const field = (label, key, ph) =>
      `<div class="field"><label>${label}</label><input data-k="${key}" value="${esc(p[key])}" placeholder="${ph || ''}"></div>`;
    html += field('姓名', 'name');
    html += `<div class="grid2">${field('性别（男/女）', 'gender')}${field('年龄', 'age')}</div>`;
    html += field('身份', 'role');
    html += field('说话方式（要可执行）', 'voice', '句子很短、先给结论、从不叫对方名字');
    html += `<div class="field">
      <label>口头禅（可留空）
        <button class="mini ch-help" id="chHelp">怎么填？</button>
      </label>
      <input data-k="catchphrase" id="cpInput" value="${esc(p.catchphrase)}" placeholder="「哎哟」｜吃到好东西时；一节最多两次">
      <div class="ch-fmt-hint">写清「什么时候说」和「最多说几次」。留空＝没有口头禅。</div>
    </div>`;
    html += `<div class="ai-fill-box ch-ai">
      <div class="af-head">
        <span class="af-title">✦ 让 AI 设计口头禅</span>
        <span class="af-hint">参考已有人设；只填口头禅，不改其他设定</span>
      </div>
      <textarea id="cpRough" rows="2" placeholder="写个大概想法，不写也行。例：想让她带点讨生活的精明，别太土"></textarea>
      <div class="af-acts">
        <button class="primary-btn mini" id="cpFill">✦ 补全</button>
        <span class="af-status" id="cpStatus"></span>
      </div>
    </div>`;
    html += `<div class="field"><label>当前状态（已死/已离场/…）</label><input data-k="status" value="${esc(p.status)}" placeholder="例如：已死、已离场、失忆"></div>`;
    /* 人物能力（交棒单自动提取的）—— 可看可删 */
    html += `<div id="abilSlot"></div>`;
    /* 人物表现样本（正文片段，给 AI 模仿用） */
    html += `<div id="sampleSlot"></div>`;
    /* 人物心智：经历区（新增，独立保存，不参与上面的 data-k 收集） */
    html += `<div id="mindSlot"></div>`;
    html += `<div class="sheet-acts"><button class="primary-btn" id="saveP">保存</button></div>`;

    A.sheet(html, (root) => {
      root.querySelector('#chHelp').onclick = () => showCatchHelp();

      /* 挂载经历区（纯新增，MINDPANEL 不存在时跳过） */
      try {
        if (window.MINDPANEL) MINDPANEL.mountPersonSection(root.querySelector('#mindSlot'), b, p);
      } catch (e) {}

      /* 挂载能力区（可看可删） */
      try { mountAbilitySection(root.querySelector('#abilSlot'), b, p, root); } catch (e) {}

      /* 挂载表现样本区 */
      try { mountSampleSection(root.querySelector('#sampleSlot'), b, p); } catch (e) {}

      const cpInp = root.querySelector('#cpInput');
      const status = root.querySelector('#cpStatus');
      const rough = root.querySelector('#cpRough');

      root.querySelector('#cpFill').onclick = async () => {
        const voice = (root.querySelector('[data-k="voice"]').value || '').trim();
        if (!voice) {
          status.textContent = '先填「说话方式」，AI 才有依据';
          root.querySelector('[data-k="voice"]').focus();
          return;
        }
        if (!window.API) { status.textContent = '接口未就绪'; return; }
        status.textContent = '生成中…';
        const btn = root.querySelector('#cpFill');
        btn.disabled = true;
        try {
          const text = await LEngine.genCatchphrase(b, p, voice,
            (root.querySelector('[data-k="role"]').value || '').trim(),
            rough.value.trim());
          cpInp.value = String(text || '').trim();
          status.textContent = '已补全，检查后点保存';
        } catch (e) {
          status.textContent = '失败：' + (e.message || e);
        }
        btn.disabled = false;
      };

      root.querySelector('#saveP').onclick = () => {
        root.querySelectorAll('[data-k]').forEach(inp => {
          p[inp.dataset.k] = inp.value.trim();
        });
        if (p.gender && p.gender !== '男' && p.gender !== '女') {
          toast('性别请填「男」或「女」，否则人称检查会失效');
        }
        Books.pushHistory(b, '编辑人物', p.name);
        A.persist(); A.closeSheet(); A.render();
        toast('已保存');
      };
    });
  }

  window.FACTSUI = { renderFacts, editItem, itemsForUnit, ITEM_STATES };
})();
