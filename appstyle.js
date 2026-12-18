/* appstyle.js — 文风规则管理
   正文生成提示词里的「第3/4/5条」要求，抽出来由作者自己管。
   · 存在 Store.cfg().styleRules（字符串数组，或 {text, pinned, enabled} 对象数组）
   · 没配过就用 LP.DEFAULT_STYLE_RULES
   · 支持增 / 删 / 改 / 恢复默认
   · ★ 锁定（pinned）：恢复默认时不被删掉
   · ✓ 生效（enabled）：取消生效的规则仍留在列表里，但不进提示词 */
(function () {

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  /* ---------- 读取 ---------- */

  /* 把存储里的原始数组规整成 [{text, pinned, enabled}]
       ['a','b'] → 老数据：不是默认三条的算标星；全部视为生效
       [{text,pinned,enabled}] → 直接用（缺 enabled 视为 true） */
  function normalize(raw) {
    if (!Array.isArray(raw) || !raw.length) return null;
    const defs = LP.DEFAULT_STYLE_RULES.map(x => x.trim());
    return raw.map(item => {
      if (item && typeof item === 'object') {
        return {
          text: String(item.text || '').trim(),
          pinned: !!item.pinned,
          enabled: item.enabled !== false
        };
      }
      const t = String(item || '').trim();
      return { text: t, pinned: defs.indexOf(t) < 0, enabled: true };
    }).filter(x => x.text);
  }

  function currentItems() {
    const saved = normalize((window.Store && Store.cfg().styleRules));
    if (saved && saved.length) return saved;
    return LP.DEFAULT_STYLE_RULES.map(t => ({ text: t, pinned: false, enabled: true }));
  }

  /* 供提示词用：只要生效的 */
  function current() {
    return currentItems().filter(x => x.enabled).map(x => x.text);
  }

  function pinnedTexts() {
    return currentItems().filter(x => x.pinned).map(x => x.text);
  }

  function isDefault() {
    const saved = normalize((window.Store && Store.cfg().styleRules));
    if (!saved) return true;
    const d = LP.DEFAULT_STYLE_RULES.map(x => x.trim());
    if (saved.length !== d.length) return false;
    return saved.every((x, i) => x.text === d[i] && !x.pinned && x.enabled);
  }

  /* 写入：统一存成对象数组 */
  function saveItems(items) {
    const clean = (items || [])
      .map(x => typeof x === 'string' ? { text: x.trim(), pinned: false, enabled: true } : x)
      .map(x => ({
        text: String(x.text || '').trim(),
        pinned: !!x.pinned,
        enabled: x.enabled !== false
      }))
      .filter(x => x.text);

    /* 全是默认三条、全部生效、没有锁定 → 存空表示"用默认" */
    const d = LP.DEFAULT_STYLE_RULES.map(x => x.trim());
    const plain = clean.length === d.length
      && clean.every((x, i) => x.text === d[i] && !x.pinned && x.enabled);
    Store.setCfg({ styleRules: plain ? [] : clean });
  }

  /* 兼容旧调用：传字符串数组 */
  function save(list) {
    saveItems((list || []).map(t => ({ text: t, pinned: false, enabled: true })));
  }

  /* ---------- 弹窗 ---------- */
  /* ---------- 细腻描写预设：可编辑 ---------- */
  function openDeepEditor() {
    if (!window.DEEPSTYLE) return;
    const h = document.createElement('div');
    h.className = 'mat-confirm-back';
    h.innerHTML =
      '<div class="mat-confirm-card deep-view-card">'
      + '<h2>细腻描写预设<button class="close">×</button></h2>'
      + '<div class="hint">可以直接改。改完点「保存」，开启时会把这份文本附在正文生成的 system 后面。</div>'
      + '<div class="deep-view-tabs">'
      + '<button class="mini deep-tab on" data-k="use">使用中</button>'
      + '<button class="mini deep-tab" data-k="raw">中转站原文</button>'
      + '</div>'
      + '<textarea class="deep-edit" id="deepEditTa" rows="12"></textarea>'
      + '<div class="deep-edit-meta" id="deepEditMeta"></div>'
      + '<div class="sheet-acts deep-edit-acts">'
      + '<button class="ghost-btn" id="deepReset">恢复默认</button>'
      + '<button class="ghost-btn" id="deepCancel">取消</button>'
      + '<button class="primary-btn" id="deepSave">保存</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(h);

    const ta = h.querySelector('#deepEditTa');
    const meta = h.querySelector('#deepEditMeta');
    let cur = 'use';

    function paint() {
      if (cur === 'raw') {
        ta.value = window.DEEPSTYLE_RAW || '（无原文）';
        ta.readOnly = true;
        ta.classList.add('raw');
        meta.textContent = '中转站原文（只读对照）';
      } else {
        ta.value = DEEPSTYLE.getText();
        ta.readOnly = false;
        ta.classList.remove('raw');
        meta.textContent = DEEPSTYLE.isCustom()
          ? '已自定义 · ' + ta.value.length + ' 字'
          : '默认文本 · ' + ta.value.length + ' 字';
      }
    }

    h.querySelectorAll('.deep-tab').forEach(t => {
      t.onclick = () => {
        h.querySelectorAll('.deep-tab').forEach(x => x.classList.remove('on'));
        t.classList.add('on');
        cur = t.dataset.k;
        paint();
      };
    });

    ta.oninput = () => {
      if (cur !== 'use') return;
      meta.textContent = (DEEPSTYLE.isCustom() ? '已自定义' : '默认文本') + ' · ' + ta.value.length + ' 字（未保存）';
    };

    h.querySelector('#deepSave').onclick = () => {
      if (cur !== 'use') { (window.APP && APP.toast) && APP.toast('这是原文对照，切回「使用中」再改'); return; }
      DEEPSTYLE.setText(ta.value);
      if (window.APP && APP.toast) APP.toast('已保存');
      h.remove();
      /* 如果文风面板还开着，刷新一下它的状态 */
      if (window.STYLEUI && STYLEUI.refresh) { try { STYLEUI.refresh(); } catch (e) {} }
    };

    h.querySelector('#deepReset').onclick = () => {
      if (!confirm('恢复默认文本？你改过的内容会被丢掉。')) return;
      DEEPSTYLE.setText('');
      cur = 'use';
      h.querySelectorAll('.deep-tab').forEach(x => x.classList.remove('on'));
      const useT = h.querySelector('.deep-tab[data-k="use"]');
      if (useT) useT.classList.add('on');
      paint();
      if (window.APP && APP.toast) APP.toast('已恢复默认');
    };

    const close = () => h.remove();
    h.querySelector('.close').onclick = close;
    h.querySelector('#deepCancel').onclick = close;
    h.onclick = (e) => { if (e.target === h) close(); };

    paint();
  }

  function open() {
    const host = document.createElement('div');
    host.className = 'mat-confirm-back';
    host.innerHTML =
      '<div class="mat-confirm-card style-card">'
      + '<h2>文风规则<button class="close">×</button></h2>'
      + '<div class="hint">写正文时附在提示词里的要求，你可以改、删、加新的。<br>'
      + '<b>✓</b> 控制这一条是否生效（关掉后仍留在列表里，但不进提示词）；<br>'
      + '<b>☆</b> 锁定这一条，「恢复默认」时不会被删掉。</div>'
      + '<div class="style-list" id="stList"></div>'
      + '<button class="mini style-add" id="stAdd">＋ 增加一条</button>'
      + '<div class="deep-switch">'
      + '<div class="deep-row">'
      + '<button class="deep-btn" id="dsToggle"></button>'
      + '<span class="deep-lbl">细腻描写预设</span>'
      + '<button class="mini deep-view" id="dsView">编辑</button>'
      + '</div>'
      + '<div class="deep-hint">来自中转站的内置提示词，开启后会附在正文生成的 system 后面。可以点「编辑」改它。</div>'
      + '</div>'
      + '<div class="exp-preview" id="stPrev"></div>'
      + '<div class="sheet-acts">'
      + '<button class="ghost-btn" id="stReset">恢复默认三条</button>'
      + '<button class="ghost-btn" id="stCancel">取消</button>'
      + '<button class="primary-btn" id="stSave">保存</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(host);

    const listBox = host.querySelector('#stList');
    /* 细腻描写开关 */
    (function () {
      const tg = host.querySelector('#dsToggle');
      const vw = host.querySelector('#dsView');
      const paint = () => {
        const on = window.DEEPSTYLE && DEEPSTYLE.on();
        tg.textContent = on ? '开' : '关';
        tg.classList.toggle('on', !!on);
      };
      paint();
      tg.onclick = () => {
        if (!window.DEEPSTYLE) return;
        DEEPSTYLE.set(!DEEPSTYLE.on());
        paint();
      };
      vw.onclick = () => openDeepEditor();

    })();

    const prev = host.querySelector('#stPrev');

    /* 收集当前所有行 */
    function rows() {
      return [...listBox.querySelectorAll('.st-row')].map(r => ({
        text: r.querySelector('.st-input').value.trim(),
        pinned: r.querySelector('.st-pin').classList.contains('on'),
        enabled: r.querySelector('.st-on').classList.contains('on'),
        row: r
      }));
    }

    /* 预览：只列生效的，编号连续 */
    function renderPreview() {
      const items = rows().filter(x => x.enabled).map(x => x.text).filter(Boolean);
      const off = rows().filter(x => !x.enabled && x.text).length;
      if (!items.length) {
        prev.textContent = '（没有生效的规则）' + (off ? '\n另有 ' + off + ' 条已关闭' : '');
        return;
      }
      let s = items.map((r, i) => {
        const body = /[；;。.]\s*$/.test(r) ? r : (r + '；');
        return (3 + i) + '. ' + body;
      }).join('\n');
      if (off) s += '\n\n（另有 ' + off + ' 条已关闭，不进提示词）';
      prev.textContent = s;
    }

    function addRow(text, pinned, enabled) {
      const row = el('div', 'st-row'
        + (pinned ? ' pinned' : '')
        + (enabled === false ? ' disabled' : ''));

      /* 生效开关 */
      const on = el('button', 'mini st-on' + (enabled !== false ? ' on' : ''),
        enabled !== false ? '✓' : '○');
      on.title = enabled !== false
        ? '正在生效（点击关闭）'
        : '已关闭，不进提示词（点击启用）';
      on.onclick = () => {
        const next = !on.classList.contains('on');
        on.classList.toggle('on', next);
        on.textContent = next ? '✓' : '○';
        on.title = next ? '正在生效（点击关闭）' : '已关闭，不进提示词（点击启用）';
        row.classList.toggle('disabled', !next);
        renderPreview();
      };

      /* 锁定星 */
      const pin = el('button', 'mini st-pin' + (pinned ? ' on' : ''), pinned ? '★' : '☆');
      pin.title = pinned
        ? '已锁定：恢复默认时会保留这一条（点击取消）'
        : '点一下锁定这一条（恢复默认时不会被删掉）';
      pin.onclick = () => {
        const nx = !pin.classList.contains('on');
        pin.classList.toggle('on', nx);
        pin.textContent = nx ? '★' : '☆';
        pin.title = nx
          ? '已锁定：恢复默认时会保留这一条（点击取消）'
          : '点一下锁定这一条（恢复默认时不会被删掉）';
        row.classList.toggle('pinned', nx);
      };

      const ta = el('textarea');
      ta.className = 'st-input';
      ta.rows = 2;
      ta.value = text || '';
      ta.placeholder = '例如：段落短，3-5 行一段，多用对白推进，少写景物';
      ta.oninput = renderPreview;

      const del = el('button', 'mini st-del', '×');
      del.title = '删除这一条';
      del.onclick = () => {
        row.remove();
        renderPreview();
      };

      row.appendChild(on);
      row.appendChild(pin);
      row.appendChild(ta);
      row.appendChild(del);
      listBox.appendChild(row);
      renderPreview();
      return ta;
    }

    currentItems().forEach(it => addRow(it.text, it.pinned, it.enabled));
    renderPreview();

    host.querySelector('#stAdd').onclick = () => {
      const ta = addRow('', false, true);
      ta.focus();
    };

    /* 恢复默认：保留所有标星的条目（连同它的生效状态） */
    host.querySelector('#stReset').onclick = () => {
      const kept = rows().filter(x => x.pinned && x.text);
      const msg = kept.length
        ? ('恢复成默认的三条？\n\n改动会丢掉，但你锁定的 ' + kept.length + ' 条会保留：\n'
           + kept.map(x => '· ' + (x.text.length > 24 ? x.text.slice(0, 24) + '…' : x.text)
               + (x.enabled ? '' : '（已关闭）')).join('\n'))
        : '恢复成默认的三条？现在的修改会丢掉。';
      if (!confirm(msg)) return;
      listBox.innerHTML = '';
      LP.DEFAULT_STYLE_RULES.forEach(r => addRow(r, false, true));
      kept.forEach(x => addRow(x.text, true, x.enabled));
      renderPreview();
    };

    const closeIt = () => host.remove();
    host.querySelector('.close').onclick = closeIt;
    host.querySelector('#stCancel').onclick = closeIt;
    host.onclick = (e) => { if (e.target === host) closeIt(); };

    host.querySelector('#stSave').onclick = () => {
      const all = rows().filter(x => x.text);
      const live = all.filter(x => x.enabled);
      if (!live.length) {
        if (!confirm('没有一条是生效的，确定这样保存？\n\n正文生成时就不会再附这几条要求。')) return;
      }
      saveItems(all);
      closeIt();
      if (window.APP && APP.toast) {
        const off = all.length - live.length;
        APP.toast(isDefault()
          ? '已恢复默认文风规则'
          : ('已保存 ' + all.length + ' 条，' + live.length + ' 条生效'
             + (off ? '（' + off + ' 条已关闭）' : '')));
      }
      window.__styleRulesChanged = true;
    };
  }

  window.STYLEUI = { open, current, currentItems, pinnedTexts, save, saveItems, isDefault };
})();
