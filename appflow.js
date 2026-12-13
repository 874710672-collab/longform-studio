/* appflow.js — 分节正文视图 + 所有生成的调度 */
(function () {
  const A = window.APP;
  const el = A.el;
  const toast = A.toast;
  const stage = A.stage;
  function cur() { return A.cur; }

  /* 上游环节重新生成后，把下游环节标记为「需重做」。
     不清空已有内容，只是提示：这些内容是基于旧的上游写的。 */
  function markDownstreamStale(u, fromStep) {
    const order = LT.UNIT_STEPS;
    const i = order.indexOf(fromStep);
    if (i < 0) return [];
    const touched = [];
    order.slice(i + 1).forEach(k => {
      const s = u.steps[k];
      if (!s) return;
      const has = k === 'draft'
        ? (s.parts || []).some(Boolean)
        : !!(s.versions && s.versions[s.sel]);
      if (has && s.status !== 'stale') {
        s.status = 'stale';
        touched.push(LT.UNIT_STEP_NAME[k]);
      }
    });
    return touched;
  }

  /* ================= 分节正文 ================= */
  function renderDraft(b, u) {
    const d = u.steps.draft;
    /* 兼容旧数据：每个单元只补录一次（避免手动编辑被误当新版本） */
    if (!d._reconciled) {
      (d.parts || []).forEach(p => { if (p) PARTVER.reconcile(p, true); });
      d._reconciled = true;
    }
    const plan = LEngine.outlinePlan(LEngine.unitDoc(u, 'outline'));
    const total = plan.length || LEngine.tierOf(u).parts;
    const idx = Math.min(d.partIdx || 0, Math.max(0, total - 1));
    d.partIdx = idx;
    const busy = A.busy;

    /* 保证这一节永远有且只有 1 份「人工」稿（不改变已有内容与当前选择） */
    try { if (LEngine.ensureManualDraft) LEngine.ensureManualDraft(b, u, idx); } catch (e) {}

    /* 素材悬浮框跟随当前单元/节切换 */
    if (window.MATFLOAT) {
      setTimeout(() => { try { MATFLOAT.attach(b, u, idx); } catch (e) {} }, 0);
    }

    const wrap = el('div', 'split');
    const left = el('div');
    const right = el('div');
    wrap.appendChild(left); wrap.appendChild(right);
    stage.appendChild(wrap);

    /* 左：当前节 */
    const card = el('div', 'card');
    const h = el('h3', '', '分节正文');
    const written = (d.parts || []).filter(Boolean).length;
    h.appendChild(el('span', 'tag', `第 ${idx + 1}/${total} 节 · 已写 ${written} 节`));
    card.appendChild(h);

    const curPart = d.parts[idx];
    const box = el('div', 'card');

    /* 本节版本切换条 */
    if (curPart && PARTVER.count(curPart) > 0) {
      box.appendChild(partVersionBar(b, u, idx, curPart));
    }

    const isStreaming = busy && busy.mode === 'unit-draft' && busy.partIdx === idx;

    if (isStreaming) {
      /* 流式生成时仍然用只读区，避免用户改动和流冲突 */
      const pre = el('div', 'doc streaming');
      pre.textContent = '';
      A.app.streamEl = pre;
      box.appendChild(pre);
    } else {
      /* 常驻可编辑：看起来像正文，点进去就能改 */
      const ta = el('textarea');
      ta.className = 'doc-live';
      ta.value = curPart ? PARTVER.currentBody(curPart) : '';
      ta.placeholder = curPart ? '直接点这里写，改动自动保存' : '点底部「写这一节」生成，或直接在这里手写';
      box.appendChild(ta);
      /* 自适应高度：交给 AUTOFIT，避免塌缩导致整页跳动 */
      if (window.AUTOFIT) AUTOFIT.attach(ta, { min: 320 });

      let timer = null;
      const save = () => {
        const txt = ta.value;
        const d2 = u.steps.draft;
        const parts = d2.parts || (d2.parts = []);
        if (!parts[idx]) parts[idx] = { title: '', body: '', versions: [], sel: -1 };
        const p2 = parts[idx];
        if (p2.body === txt) return;
        p2.body = txt;
        PARTVER.ensure(p2);
        if (p2.sel >= 0 && p2.versions[p2.sel]) {
          p2.versions[p2.sel].text = txt;
          p2.versions[p2.sel].at = Date.now();
          /* 标签只在创建时确定，编辑不改变「AI / 人工」 */
          p2.versions[p2.sel].blank = false;
        } else if (p2.versions.length === 0 && txt.trim()) {
          p2.versions.push({ text: txt, at: Date.now(), note: '手动编辑', manual: true });
          p2.sel = 0;
        }
        A.persist();
      };
      /* 供切版本 / 生成前强制落盘 */
      window.__flushPartEdit = () => { clearTimeout(timer); save(); };

      ta.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(save, 600);
      });
      ta.addEventListener('blur', () => { clearTimeout(timer); save(); });

      const ops = el('div', 'doc-ops');
      const b2 = el('button', 'mini', '复制');
      b2.onclick = () => {
        const t = PARTVER.currentBody((u.steps.draft.parts || [])[idx] || {});
        if (!t.trim()) { toast('这一节还是空的'); return; }
        BOOKUI.copyText(t);
        toast('已复制 ' + t.length + ' 字');
      };
      const b3 = el('button', 'mini', '✧ 校验');
      b3.onclick = () => {
        const p3 = (u.steps.draft.parts || [])[idx];
        showIssues(b, u, p3 ? p3.body : '');
      };
      ops.appendChild(b2); ops.appendChild(b3);

      /* 去 AI 味：把当前这一稿改写得像人写的，结果另存为新的一稿 */
      const bHum = el('button', 'mini hum-btn', '✦ 去AI味');
      bHum.title = '把当前这一稿改掉 AI 腔，结果存为新的一稿（标签显示为绿色「去AI味」）';
      bHum.onclick = () => {
        if (A.busy) { toast('正在生成，先等一下'); return; }
        const cur = (u.steps.draft.parts || [])[idx];
        const src = cur ? String(cur.body || '').trim() : String(ta.value || '').trim();
        if (!src) { toast('这一节还是空的'); return; }
        humanizePart(b, u, idx);
      };
      ops.appendChild(bHum);

      /* 人物心智开关（新增，关闭时提示词完全不变） */
      if (window.MINDPANEL) {
        const bMind = el('button', 'mini mind-btn');
        const paintMind = () => {
          const onNow = window.MIND ? MIND.on(b, u) : false;
          bMind.textContent = onNow ? '✧ 心智 开' : '✧ 心智 关';
          bMind.classList.toggle('on', onNow);
        };
        paintMind();
        bMind.title = '决定这一节生成正文时，是否把人物经历和本场牌面加入提示词';
        bMind.onclick = () => {
          MINDPANEL.openSwitch(b, u);
        };
        ops.appendChild(bMind);

        const bCards = el('button', 'mini', '▤ 牌面');
        bCards.title = '设置这一场谁手上有什么信息（算计的依据）';
        bCards.onclick = () => MINDPANEL.openCards(b, u);
        ops.appendChild(bCards);
      }
      box.appendChild(ops);

      const wEl = el('div', 'words', '');
      const updW = () => {
        const target = (plan[idx] && plan[idx].words) || 0;
        wEl.textContent = '本节 ' + LEngine.cw(ta.value) + ' 字' + (target ? ' · 目标 ' + target : '') + ' · 自动保存';
      };
      updW();
      ta.addEventListener('input', updW);
      box.appendChild(wEl);

      /* 首存：没有任何版本时，写成空的人工稿，保证能切版 */
      if (!curPart) {
        const d3 = u.steps.draft;
        const ps = d3.parts || (d3.parts = []);
        if (!ps[idx]) ps[idx] = { title: '', body: '', versions: [], sel: -1 };
        PARTVER.ensure(ps[idx]);
        if (ps[idx].versions.length === 0) {
          ps[idx].versions.push({ text: '', at: Date.now(), note: '人工', manual: true, blank: true });
          ps[idx].sel = 0;
        }
      }
      if (curPart.issues && curPart.issues.length) {
        const ib = el('div', 'issue-list');
        curPart.issues.forEach(i => {
          const r = el('div', 'issue-row ' + (i.level === 'error' ? 'dense' : 'thin'), i.msg);
          ib.appendChild(r);
        });
        box.appendChild(ib);
      }
    }
    left.appendChild(card);
    left.appendChild(box);

    /* 节导航 */
    const nav = el('div', 'part-nav');
    const prev = el('button', 'mini', '← 上一节');
    prev.disabled = idx <= 0;
    prev.onclick = () => { d.partIdx = idx - 1; A.persist(); A.render(); };
    const next = el('button', 'mini', '下一节 →');
    next.disabled = idx >= total - 1;
    next.onclick = () => { d.partIdx = idx + 1; A.persist(); A.render(); };
    nav.appendChild(prev); nav.appendChild(next);
    box.appendChild(nav);

    /* 右：节列表 + 意见 + 批量 */
    const listBox = el('div', 'card');
    listBox.appendChild(el('h3', '', '全部节'));
    const pl = el('div', 'parts');
    for (let i = 0; i < total; i++) {
      const pt = d.parts[i];
      const row = el('div', 'part-row' + (i === idx ? ' on' : '') + (pt ? ' done' : ''));
      row.appendChild(el('span', 'pi', String(i + 1)));
      row.appendChild(el('span', 'pt', (plan[i] && plan[i].title) || ('第' + (i + 1) + '节')));
      row.appendChild(el('span', 'pw', pt ? LEngine.cw(pt.body) + '字' : ((plan[i] && plan[i].words) ? plan[i].words + '字' : '')));
      row.onclick = () => { d.partIdx = i; A.persist(); A.render(); };
      pl.appendChild(row);
    }
    listBox.appendChild(pl);

    const tw = (d.parts || []).filter(Boolean).reduce((a, p) => a + LEngine.cw(p.body), 0);
    listBox.appendChild(el('div', 'words', `合计 ${tw} 字 / 目标 ${LEngine.tierOf(u).words} 字`));

    const auto = el('button', 'primary-btn wide', busy ? '生成中…' : (written ? '全自动续写剩余节' : '全自动写完所有节'));
    auto.disabled = !!busy;
    auto.onclick = () => autoWrite(b, u);
    listBox.appendChild(auto);

    /* 本篇写完后：出润色稿 */
    if (written >= total) {
      const go = el('button', 'ghost-btn wide', '正文写完 · 拼成整篇');
      go.onclick = () => {
        d.versions = [{ text: LEngine.joinDraft(u), at: Date.now() }];
        d.sel = 0;
        d.status = 'done';
        d.partIdx = 0;
        A.persist();
        A.setCurUnitStep('polish');
        A.render();
        toast('已拼成整篇');
      };
      listBox.appendChild(go);
    }
    right.appendChild(listBox);
    right.appendChild(BOOKUI.feedbackCard(d, 'draft'));
  }

  /* 某一节的版本切换条 */
  function partVersionBar(b, u, idx, part) {
    PARTVER.ensure(part);
    const n = PARTVER.count(part);
    const wrap = el('div', 'pv-bar');

    const lbl = el('div', 'pv-label');
    lbl.appendChild(el('span', '', '本次稿件'));
    lbl.appendChild(el('span', 'pv-n', n + ' 版'));
    wrap.appendChild(lbl);

    const tabs = el('div', 'pv-tabs');

    part.versions.forEach((v, i) => {
      const t = el('button', 'pv-tab' + (part.sel === i ? ' on' : ''));
      t.appendChild(el('span', '', '稿 ' + (i + 1)));
      /*
        来源标记三态：
          · 人工（橘）
          · AI（默认灰）
          · 去AI味（绿）—— 是 AI 生成的，但经过去 AI 味改写
        判定：manual 优先；否则看 humanized 标记
      */
      const isManual = !!v.manual;
      const isHumanized = !isManual && !!v.humanized;
      let srcTag;
      if (isManual) {
        srcTag = el('span', 'tag-src tag-manual', '人工');
      } else if (isHumanized) {
        srcTag = el('span', 'tag-src tag-human', '去AI味');
      } else {
        srcTag = el('span', 'tag-src', 'AI');
      }
      t.appendChild(srcTag);
      t.title = (v.note ? v.note + ' · ' : '') + new Date(v.at || Date.now()).toLocaleString('zh-CN');
      t.onclick = () => {
        if (part.sel === i) return;
        /* 先把编辑框里没存的内容落盘，再切版本 */
        if (window.__flushPartEdit) { try { window.__flushPartEdit(); } catch (e) {} }
        PARTVER.pick(part, i);
        /* 只切指针：先标记"待落盘"，不立刻重写整本书。
           离开分节正文环节时（或页面隐藏时）才真正写入。 */
        window.__draftTouched = true;
        if (A.persistLight) A.persistLight();
        A.render();
        toast('已切到稿 ' + (i + 1));
      };
      tabs.appendChild(t);
    });
    wrap.appendChild(tabs);

    /* 管理入口：一直显示，超过 5 版时变黄色警告 */
    const isOver = PARTVER.needsTrim(part);
    const warn = el('div', 'pv-warn' + (isOver ? '' : ' quiet'));
    warn.appendChild(el('span', '',
      isOver ? `本节已有 ${n} 版历史，建议清理旧稿` : `共 ${n} 版历史`));
    const go = el('button', 'pv-clean', '管理');
    go.onclick = (ev) => { ev.stopPropagation(); openPartVersions(b, u, idx, part); };
    warn.appendChild(go);
    wrap.appendChild(warn);

    return wrap;
  }

  /* 版本管理弹窗 */
  function openPartVersions(b, u, idx, part) {
    PARTVER.ensure(part);
    const build = () => {
      let html = `<h2>第 ${idx + 1} 节 · 历史稿件<button class="close">×</button></h2>`;
      html += `<div class="hint">共 ${part.versions.length} 版。切换会把内容换成那一版，当前内容会自动存为新的一版。</div>`;
      html += '<div class="menu-list">';
      part.versions.forEach((v, i) => {
        const w = LEngine.cw(v.text);
        const note = v.note ? ' · ' + v.note : '';
        const when = v.at ? new Date(v.at).toLocaleString('zh-CN', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) : '';
        html += `<div class="pv-item">
          <div class="pv-item-t"><b>稿 ${i + 1}</b><span class="sub">${w} 字${note}</span><span class="sub">${when}</span></div>
          <div class="pv-item-ops">
            <button class="mini" data-pick="${i}">切到这一版</button>
            <button class="mini danger-t" data-del="${i}">删除</button>
          </div>
        </div>`;
      });
      html += '</div>';
      html += '<div class="sheet-acts">'
        + '<button class="ghost-btn" id="pvDedupe">去重（合并相同内容）</button>'
        + '<button class="ghost-btn" id="pvKeep5">只保留最近 5 版</button>'
        + '</div>';
      A.sheet(html, (root) => {
        root.querySelectorAll('[data-pick]').forEach(btn => {
          btn.onclick = () => {
            const i = +btn.dataset.pick;
            PARTVER.pick(part, i);
            A.persist(); A.closeSheet(); A.render();
            toast('已切到稿 ' + (i + 1));
          };
        });
        root.querySelectorAll('[data-del]').forEach(btn => {
          btn.onclick = () => {
            const i = +btn.dataset.del;
            if (!confirm('删除稿 ' + (i + 1) + '？删除后无法恢复。')) return;
            PARTVER.removeVersion(part, i);
            A.persist();
            A.closeSheet();
            openPartVersions(b, u, idx, part);
          };
        });
        const ded = root.querySelector('#pvDedupe');
        if (ded) ded.onclick = () => {
          const removed = PARTVER.dedupe(part);
          A.persist();
          A.closeSheet();
          if (removed) {
            toast('已合并 ' + removed + ' 条重复版本');
            openPartVersions(b, u, idx, part);
          } else {
            toast('没有重复版本');
            A.render();
          }
        };
        const keep = root.querySelector('#pvKeep5');
        if (keep) keep.onclick = () => {
          if (!confirm('只保留最近 5 版，更早的会被删除。继续？')) return;
          part.versions = part.versions.slice(-5);
          part.sel = -1;
          A.persist(); A.closeSheet(); A.render();
          toast('已清理');
        };
      });
    };
    build();
  }

  function editPart(b, u, idx, pre) {
    const d = u.steps.draft;
    const ta = el('textarea');
    ta.className = 'doc-edit';
    ta.value = d.parts[idx].body;
    pre.replaceWith(ta);
    ta.focus();
    const done = el('button', 'primary-btn', '保存');
    done.onclick = () => {
      const p = d.parts[idx];
      const txt = ta.value;
      p.body = txt;
      /* 手动编辑是"修"当前这一版，不产生新稿 */
      PARTVER.ensure(p);
      if (p.sel >= 0 && p.versions[p.sel]) {
        /* 当前有明确指向：就地更新那一版 */
        p.versions[p.sel].text = txt;
        p.versions[p.sel].at = Date.now();
      } else if (p.versions.length === 0) {
        /* 一个版本都没有：建一条 */
        p.versions.push({ text: txt, at: Date.now(), note: '手动编辑', manual: true });
        p.sel = 0;
      } else {
        /* sel 无效但有历史：按内容找，找不到就建一条新的 */
        const idx = p.versions.findIndex(v => v.text === txt);
        if (idx >= 0) p.sel = idx;
        else {
          p.versions.push({ text: txt, at: Date.now(), note: '手动编辑' });
          p.sel = p.versions.length - 1;
        }
      }
      p.issues = LCHECK.checkText(b, u, txt);
      A.persist(); A.render();
    };
    ta.after(done);
  }

  function showIssues(b, u, text) {
    const all = LCHECK.checkText(b, u, text).concat(LCHECK.checkUnitAgainstFacts(b, u));
    if (!all.length) { A.toast('没发现问题'); return; }
    let html = `<h2>校验结果<button class="close">×</button></h2><div class="issue-list">`;
    all.forEach(i => { html += `<div class="issue-row ${i.level === 'error' ? 'dense' : 'thin'}">${i.msg}</div>`; });
    html += '</div>';
    A.sheet(html);
  }

  /* ================= 调度：全书层 ================= */
  async function genBook(key) {
    const b = cur();
    const s = b.steps[key];
    if (A.busy) return;
    const ctrl = new AbortController();
    const label = '正在写' + LT.BOOK_STEP_NAME[key];
    A.setBusy({ ctrl, label, text: '', key });
    A.render();
    A.setStream('');
    try {
      const out = await LEngine.genBookStep(b, key, (d, full) => {
        A.setBusy(Object.assign({}, A.busy, { text: full }));
        A.setStream(full);
        A.updateDock();
      }, ctrl.signal);
      if (!out || !String(out).trim()) throw new Error('返回为空，可能被截断了');
      s.versions.push({ text: String(out).trim(), at: Date.now() });
      s.sel = s.versions.length - 1;
      s.status = 'ready';
      Books.save(b);
      A.setBusy(null);
      A.render();
      A.toast('已生成，读一遍再决定是否通过');
    } catch (e) {
      A.setBusy(null);
      A.endStream();
      A.render();
      if (e.name !== 'AbortError') alert('生成失败：' + e.message);
    }
  }

  async function reviseBook(key) {
    const b = cur();
    const s = b.steps[key];
    if (!A.docOf(s)) { A.toast('先生成'); return; }
    if (!(s.feedback || '').trim()) { A.toast('先写审核意见'); return; }
    const ctrl = new AbortController();
    A.setBusy({ ctrl, label: '正在按意见改', text: '', key });
    A.render();
    try {
      const out = await LEngine.genBookStep(b, key, (d, full) => {
        A.setBusy(Object.assign({}, A.busy, { text: full }));
        A.setStream(full); A.updateDock();
      }, ctrl.signal);
      s.versions.push({ text: String(out).trim(), at: Date.now() });
      s.sel = s.versions.length - 1;
      Books.save(b);
      A.setBusy(null); A.render();
      A.toast('已按意见改，旧稿还在「稿 N」里');
    } catch (e) {
      A.setBusy(null); A.endStream(); A.render();
      if (e.name !== 'AbortError') alert('失败：' + e.message);
    }
  }

  /* ================= 调度：单元层 ================= */
  async function genUnit(key) {
    const b = cur();
    const u = A.curUnit();
    if (!u || A.busy) return;
    const s = u.steps[key];
    const ctrl = new AbortController();
    A.setBusy({ ctrl, label: '正在写' + LT.UNIT_STEP_NAME[key], text: '', key, unitId: u.id });
    A.render();
    A.setStream('');
    try {
      const out = await LEngine.genUnitStep(b, u, key, (d, full) => {
        A.setBusy(Object.assign({}, A.busy, { text: full }));
        A.setStream(full); A.updateDock();
      }, ctrl.signal);
      if (!out || !String(out).trim()) throw new Error('返回为空，可能被截断了');
      const isFirstDraft = !(s.versions && s.versions.length);
      s.versions.push({ text: String(out).trim(), at: Date.now() });
      s.sel = s.versions.length - 1;
      s.status = 'ready';
      /* 重新生成上游：把下游标记成需重做（内容保留，不清空） */
      const touched = markDownstreamStale(u, key);
      Books.save(b);
      A.setBusy(null);
      A.render();
      A.toast(touched.length
        ? '已生成。下游「' + touched.join('、') + '」是旧的，建议重新生成'
        : '已生成');
    } catch (e) {
      A.setBusy(null); A.endStream(); A.render();
      if (e.name !== 'AbortError') alert('生成失败：' + e.message);
    }
  }

  async function reviseUnit(key) {
    const b = cur();
    const u = A.curUnit();
    const s = u.steps[key];
    if (!(s.feedback || '').trim()) { A.toast('先写审核意见'); return; }
    /* 复用生成，把意见作为反馈带入 */
    return genUnit(key);
  }

  /* ---- 单节 ---- */
  async function genOnePart(b, u, idx) {
    /* 先把编辑框里没存的内容落盘，避免被新生成的内容挤掉 */
    if (window.__flushPartEdit) { try { window.__flushPartEdit(); } catch (e) {} }
    const d = u.steps.draft;
    const ctrl = new AbortController();
    A.setBusy({ ctrl, label: '正在写第' + (idx + 1) + '节', text: '', mode: 'unit-draft', partIdx: idx });
    A.render();
    /* 生成 AI 稿时同样弹出构成要素悬浮框（render 之后再弹，避免被覆盖） */
    if (window.MATFLOAT) {
      try {
        MATFLOAT.attach(b, u, idx);
        MATFLOAT.show();
      } catch (e) {}
    }
    try {
      /* 带校验的生成：空返回 / 被截断 / 明显过短 都会自动重试一次，
         两次都不行就抛错，绝不拿残缺内容覆盖已有的正文 */
      const res = await LEngine.genPartSafe(b, u, idx, (dl, full) => {
        A.setBusy(Object.assign({}, A.busy, { text: full }));
        A.setStream(full); A.updateDock();
      }, ctrl.signal, { attempts: 2 });
      const out = res.text;
      const plan = LEngine.outlinePlan(LEngine.unitDoc(u, 'outline'));
      const title = (plan[idx] && plan[idx].title) || ('第' + (idx + 1) + '节');

      /* 保护：新稿比旧稿短一大截时先问一句（多半是出问题了） */
      const oldBody = d.parts[idx] ? String(d.parts[idx].body || '') : '';
      const oldChars = LEngine.cw(oldBody);
      const newChars = LEngine.cw(out);
      if (oldChars > 300 && newChars < oldChars * 0.5) {
        if (!confirm('新生成的这一节只有 ' + newChars + ' 字，原来有 ' + oldChars + ' 字。\n\n'
          + '要覆盖原来的吗？（选取消会保留原稿）')) {
          A.setBusy(null); A.endStream(); A.render();
          A.toast('已保留原稿');
          return;
        }
      }

      if (d.parts[idx]) {
        /* 保留历史版本 */
        d.parts[idx].title = title;
        PARTVER.write(d.parts[idx], String(out).trim(), '重新生成本节');
        d.parts[idx].issues = LCHECK.checkText(b, u, String(out));
      } else {
        d.parts[idx] = {
          title, body: String(out).trim(),
          versions: [], sel: -1,
          issues: LCHECK.checkText(b, u, String(out))
        };
      }
      d.status = 'ready';
      Books.save(b);
      A.setBusy(null); A.render();
    } catch (e) {
      A.setBusy(null); A.endStream(); A.render();
      if (e.name !== 'AbortError') alert('生成失败：' + e.message);
    }
  }

  /* ---------- 去 AI 味 ---------- */
  async function humanizePart(b, u, idx) {
    if (window.__flushPartEdit) { try { window.__flushPartEdit(); } catch (e) {} }
    const d = u.steps.draft;
    const part = (d.parts || [])[idx];
    const src = String(part ? part.body : '').trim();
    if (!src) { A.toast('这一节还是空的'); return; }

    const srcChars = LEngine.cw(src);
    const ctrl = new AbortController();
    A.setBusy({ ctrl, label: '正在去 AI 味', text: '', mode: 'unit-humanize', partIdx: idx });
    A.render();

    try {
      const out = await LEngine.genHumanize(b, u, idx, src, (dl, full) => {
        A.setBusy(Object.assign({}, A.busy, { text: full }));
        A.setStream(full); A.updateDock();
      }, ctrl.signal);

      const text = String(out || '').trim();
      /* 校验：空 / 被截断 / 掉字太多 都不接受 */
      if (!text) throw new Error('返回为空，可能被截断了');
      if (window.__lastTruncated) throw new Error('输出被截断，请重试');
      const newChars = LEngine.cw(text);
      if (srcChars > 300 && newChars < srcChars * 0.6) {
        throw new Error('改写后只剩 ' + newChars + ' 字（原 ' + srcChars + ' 字），丢掉太多内容，已放弃');
      }

      /* 存成新的一稿：AI 生成 + humanized 标记 */
      const last = part.versions[part.versions.length - 1];
      const same = last && String(last.text || '').trim() === text;
      if (!same) {
        part.versions.push({
          text, at: Date.now(),
          note: '去AI味', manual: false, humanized: true
        });
      }
      part.sel = part.versions.length - 1;
      part.body = text;
      part.issues = LCHECK.checkText(b, u, text);
      d.status = 'ready';
      Books.save(b);
      A.setBusy(null); A.render();
      A.toast('已生成「去AI味」稿（稿 ' + part.versions.length + '）');
    } catch (e) {
      A.setBusy(null); A.endStream(); A.render();
      if (e.name !== 'AbortError') alert('去 AI 味失败：' + e.message);
    }
  }

  async function autoWrite(b, u) {
    const d = u.steps.draft;
    const plan = LEngine.outlinePlan(LEngine.unitDoc(u, 'outline'));
    const total = plan.length || LEngine.tierOf(u).parts;
    let start = 0;
    while (start < total && d.parts[start]) start++;
    if (start >= total) { A.toast('所有节都写完了'); return; }

    const ctrl = new AbortController();
    let cancelled = false;
    ctrl.signal.addEventListener('abort', () => { cancelled = true; });
    A.setBusy({ ctrl, label: '正在写第' + (start + 1) + '节', text: '', mode: 'unit-draft', partIdx: start });
    A.render();
    /* 全自动续写时同样弹出构成要素悬浮框 */
    if (window.MATFLOAT) {
      try { MATFLOAT.attach(b, u, start); MATFLOAT.show(); } catch (e) {}
    }

    try {
      await LEngine.autoDraft(b, u, start, {
        signal: ctrl.signal,
        cancelled: () => cancelled,
        onDelta: (i, dl, full) => {
          A.setBusy(Object.assign({}, A.busy, { text: full, partIdx: i, label: '正在写第' + (i + 1) + '节' }));
          A.setStream(full); A.updateDock();
        },
        onPartDone: (i, uu) => {
          if (uu.steps.draft.parts[i]) {
            uu.steps.draft.parts[i].issues = LCHECK.checkText(b, uu, uu.steps.draft.parts[i].body);
          }
          Books.save(b);
          const nx = i + 1;
          A.setBusy(Object.assign({}, A.busy, { partIdx: Math.min(nx, total - 1), label: '正在写第' + (nx + 1) + '节', text: '' }));
          A.render();
        }
      });
      A.setBusy(null);
      A.render();
      A.toast('全部写完了');
    } catch (e) {
      A.setBusy(null);
      A.endStream();
      A.render();
      if (e.name !== 'AbortError' && e.message !== '已停止') alert('中断：' + e.message);
      else A.toast('已停止，已写的节都保留了');
    }
  }

  /* ---- 整篇润色 ---- */
  async function polishUnit(b, u) {
    if (window.__flushPartEdit) { try { window.__flushPartEdit(); } catch (e) {} }
    /* 已有内容时提示：润色会改写文字 */
    const ps = u.steps.polish;
    const hasText = ps && ps.versions && ps.versions.length && (ps.versions[ps.sel] || {}).text;
    const isJoined = ps && ps.versions && ps.versions[ps.sel] && ps.versions[ps.sel].note === '正文拼接';
    if (hasText) {
      const msg = isJoined
        ? '这一篇现在是「正文原样拼接」的初稿。\n\n润色会让 AI 改写文字，可能把原本过渡好的地方改差。\n\n大多数情况下直接「通过」就可以。确定要润色吗？'
        : '重新润色？\n\n当前内容会被新的一版替代（旧稿保留在「稿 N」里）。';
      if (!confirm(msg)) return;
    }
    const ctrl = new AbortController();
    let cancelled = false;
    ctrl.signal.addEventListener('abort', () => { cancelled = true; });
    A.setBusy({ ctrl, label: '正在分段润色', text: '' });
    A.render();
    try {
      const out = await LEngine.polishInChunks(b, u, {
        signal: ctrl.signal,
        cancelled: () => cancelled,
        onProgress: (i, n, acc) => {
          A.setBusy(Object.assign({}, A.busy, { label: '正在润色第' + (i + 1) + '/' + n + ' 段', text: acc }));
          A.setStream(acc); A.updateDock();
        }
      });
      const s = u.steps.polish;
      s.versions.push({ text: out, at: Date.now(), note: '润色' });
      s.sel = s.versions.length - 1;
      s.status = 'ready';
      Books.save(b);
      A.setBusy(null); A.render();
      A.toast('润色完成');
    } catch (e) {
      A.setBusy(null); A.endStream(); A.render();
      if (e.name !== 'AbortError') alert('润色失败：' + e.message);
    }
  }

  /* ---- 通过 ---- */
  function approve() {
    const b = cur();
    if (A.view === 'book') {
      const k = A.curStep;
      const s = b.steps[k];
      if (!A.docOf(s)) { A.toast('还没有内容'); return; }
      s.status = 'done';
      /* 人物总表通过 → 自动写入硬事实表 */
      if (k === 'cast') {
        const r = LEngine.parseCast(A.docOf(s));
        if (r.people.length) {
          b.facts.people = r.people;
          if (r.world.length) b.facts.world = r.world;
          b.steps.cast.status = 'done';
          A.toast('已自动导入 ' + r.people.length + ' 人到硬事实表');
        } else {
          A.toast('没解析出人物，检查格式是否用「｜」分隔');
        }
      }
      const i = LT.BOOK_STEPS.indexOf(k);
      if (i < LT.BOOK_STEPS.length - 1) A.setCurStep(LT.BOOK_STEPS[i + 1]);
      else {
        /* 推进表通过：按新推进表同步单元列表，然后进单元页 */
        const parsed = LEngine.parseSpine(A.docOf(s));
        if (parsed.length) {
          /* 与现有格子做 ID 比对：标题相同的复用原 id，避免单元失联 */
          b.spine = GRID.diffWithText(b, parsed);
          const report = LEngine.syncUnitsWithSpine(b);
          if (report.touched) {
            Books.pushHistory(b, '同步推进表',
              `更新 ${report.updated} 篇 · 新增 ${report.added} 篇 · 移除 ${report.removed} 篇${report.keptDone ? ' · 保留已完成 ' + report.keptDone + ' 篇' : ''}`);
            A.toast(`已同步：更新 ${report.updated} · 新增 ${report.added} · 移除 ${report.removed}`);
          } else {
            A.toast('推进表没有变化');
          }
        }
        /* 进可编辑的表格视图，而不是直接跳单元列表 */
        A.setView('grid');
      }
      Books.save(b); A.render();
      return;
    }
    if (A.view === 'unit') {
      const u = A.curUnit();
      const k = A.curUnitStep;
      const s = u.steps[k];
      if (k === 'draft') {
        const written = (s.parts || []).filter(Boolean).length;
        if (!written) { A.toast('先写正文'); return; }
        /* 机械拼接各节成整篇，作为润色环节的初稿（不调用 AI） */
        const joined = LEngine.joinDraft(u);
        const ps = u.steps.polish;
        if (!ps.versions) ps.versions = [];
        /* 总是追加一份新的拼接稿（旧稿保留） */
        const lastV = ps.versions[ps.versions.length - 1];
        if (!lastV || lastV.text !== joined) {
          ps.versions.push({ text: joined, at: Date.now(), note: '正文拼接' });
        }
        ps.sel = ps.versions.length - 1;
        ps.status = 'idle';   /* 等用户决定要不要润色 */
        s.versions = [{ text: joined, at: Date.now() }];
        s.sel = 0;
        s.status = 'done';
        A.setCurUnitStep('polish');
        Books.save(b); A.render();
        A.toast('已拼接成整篇，可以直接通过或润色');
        return;
      }
      if (!A.docOf(s)) { A.toast('还没有内容'); return; }
      s.status = 'done';
      /* 出场配置通过 → 自动把新增人物写入硬事实表 */
      if (k === 'setting') {
        const added = LEngine.parseNewPeople(A.docOf(s)).map(p => ({ name: p.name, gender: p.gender, age: p.age, role: p.role, voice: p.voice }));
        let n = 0;
        added.forEach(p => {
          if (!p.name) return;
          if ((b.facts.people || []).some(x => x.name === p.name)) return;
          b.facts.people.push({
            name: p.name, gender: p.gender, age: p.age, role: p.role,
            voice: p.voice, firstUnit: u.idx + 1, status: ''
          });
          n++;
        });
        if (n) A.toast('已自动写入 ' + n + ' 个新人物');
      }
      if (k === 'relay') {
        UNITUI2.applyRelayNow(b, u, A.docOf(s));
        return;
      }
      const order = LT.UNIT_STEPS;
      const i = order.indexOf(k);
      if (i < order.length - 1) A.setCurUnitStep(order[i + 1]);
      else {
        A.setView('units');
        A.toast('本篇完成');
      }
      Books.save(b); A.render();
    }
  }

  /* ================= 绑定按钮 ================= */
  const genBtn = document.getElementById('btnGen');
  const regenBtn = document.getElementById('btnRegen');
  const reviseBtn = document.getElementById('btnRevise');
  const approveBtn = document.getElementById('btnApprove');

  genBtn.onclick = () => {
    if (A.busy || !cur()) return;
    if (A.view === 'book') { genBook(A.curStep); return; }
    if (A.view === 'unit') {
      const u = A.curUnit();
      if (A.curUnitStep === 'draft') {
        genOnePart(cur(), u, u.steps.draft.partIdx || 0);
      } else if (A.curUnitStep === 'polish') {
        polishUnit(cur(), u);
      } else {
        genUnit(A.curUnitStep);
      }
    }
  };
  /* ↻ 重新生成：有意见就带着意见（不带原稿），没意见就纯重写 */
  regenBtn.onclick = () => {
    if (A.busy || !cur()) return;
    const b = cur();
    if (A.view === 'unit' && A.curUnitStep === 'polish') { polishUnit(b, A.curUnit()); return; }
    if (A.view === 'unit' && A.curUnitStep === 'draft') {
      const u = A.curUnit();
      const d = u.steps.draft;
      const idx = d.partIdx || 0;
      if ((d.feedback || '').trim()) { REVISEUI.partReviseFresh(b, u, idx); return; }
      genOnePart(b, u, idx);
      return;
    }
    const c = (A.view === 'unit') ? A.curUnit().steps[A.curUnitStep] : b.steps[A.curStep];
    if ((c.feedback || '').trim()) REVISEUI.reviseFresh();
    else REVISEUI.regen();
  };
  /* ✦ 要素：只拆解构成要素，不写正文 */
  const elementsBtn = document.getElementById('btnElements');
  if (elementsBtn) {
    elementsBtn.onclick = () => {
      if (A.busy || !cur()) return;
      if (A.view !== 'unit' || A.curUnitStep !== 'draft') {
        toast('只在「分节正文」环节可用');
        return;
      }
      const u = A.curUnit();
      MATFLOAT.attach(cur(), u, u.steps.draft.partIdx || 0);
      MATFLOAT.generate();
    };
  }

  /* ✎ 按意见改原稿：带原稿 + 意见，只改提到的地方 */
  reviseBtn.onclick = () => {
    if (A.busy || !cur()) return;
    const b = cur();
    if (A.view === 'unit' && A.curUnitStep === 'draft') {
      const u = A.curUnit();
      REVISEUI.partReviseKeep(b, u, u.steps.draft.partIdx || 0);
      return;
    }
    if (A.view === 'unit' && A.curUnitStep === 'polish') {
      REVISEUI.revisePolish(b, A.curUnit());
      return;
    }
    REVISEUI.reviseKeep();
  };
  approveBtn.onclick = () => { if (!A.busy) approve(); };

  /* 导出 */
  document.getElementById('btnExport').onclick = () => {
    const b = cur();
    if (!b) return;
    let html = `<h2>导出《${b.title}》<button class="close">×</button></h2>`;
    html += `<div class="hint">已定稿 ${b.units.filter(u => u.steps.polish.status === 'done').length} 篇</div>`;
    html += '<div class="menu-list">';
    html += '<button class="menu-item" data-a="body">正文全文（含未定稿）</button>';
    html += '<button class="menu-item" data-a="final">只导定稿</button>';
    html += '<button class="menu-item" data-a="outline">大纲合集</button>';
    html += '<button class="menu-item" data-a="relay">交棒单合集</button>';
    html += '<button class="menu-item" data-a="json">整本书数据（备份）</button>';
    html += '</div>';
    A.sheet(html, (root) => {
      root.querySelectorAll('.menu-item').forEach(btn => {
        btn.onclick = () => {
          const a = btn.dataset.a;
          let txt = '';
          if (a === 'json') txt = JSON.stringify(b, null, 2);
          else if (a === 'body' || a === 'final') {
            txt = b.units.filter(u => a === 'body' || u.steps.polish.status === 'done').map(u => {
              const body = LEngine.docOf(u.steps.polish) || LEngine.joinDraft(u);
              const ch = u.chapterLabel ? '第' + u.chapterLabel + '章 ' : '';
              return `${ch}${u.title}\n\n${body}`;
            }).join('\n\n\n');
          } else if (a === 'outline') {
            txt = b.units.map(u => `【第${u.idx + 1}篇】${u.title}\n${LEngine.docOf(u.steps.outline)}`).join('\n\n');
          } else if (a === 'relay') {
            txt = b.units.map(u => `【第${u.idx + 1}篇】${u.title}\n${LEngine.docOf(u.steps.relay)}`).join('\n\n');
          }
          if (!txt.trim()) { A.toast('没有内容'); return; }
          BOOKUI.copyText(txt);
          A.closeSheet();
        };
      });
    });
  };

  window.FLOW = { renderDraft, genBook, genUnit, genOnePart, humanizePart, autoWrite, polishUnit, approve };
})();
