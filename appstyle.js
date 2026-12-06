/* appstyle.js — 文风规则管理
   正文生成提示词里的「第3/4/5条」要求，抽出来由作者自己管。
   · 存在 Store.cfg().styleRules（可以是字符串数组，也可以是 {text, pinned} 对象数组）
   · 没配过就用 LP.DEFAULT_STYLE_RULES
   · 支持增 / 删 / 改 / 恢复默认
   · 标星（📌）的规则在「恢复默认」时会被保留 */
(function () {

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  /* ---------- 读取 ---------- */

  /* 把存储里的原始数组规整成 [{text, pinned}]，两种情况在代码里统一处理：
       ['a','b']              → 自动判重：不是默认三条的就算标星
       [{text:'a',pinned:true}] → 直接用 */
  function normalize(raw) {
    if (!Array.isArray(raw) || !raw.length) return null;
    const defs = LP.DEFAULT_STYLE_RULES.map(x => x.trim());
    return raw.map(item => {
      if (item && typeof item === 'object') {
        return { text: String(item.text || '').trim(), pinned: !!item.pinned };
      }
      const t = String(item || '').trim();
      /* 老数据（纯字符串）：默认三条之外的都视为用户自己加的，视为标星 */
      return { text: t, pinned: defs.indexOf(t) < 0 };
    }).filter(x => x.text);
  }

  function currentItems() {
    const saved = normalize((window.Store && Store.cfg().styleRules));
    if (saved && saved.length) return saved;
    return LP.DEFAULT_STYLE_RULES.map(t => ({ text: t, pinned: false }));
  }

  /* 供提示词用：只要文本 */
  function current() {
    return currentItems().map(x => x.text);
  }

  function pinnedTexts() {
    return currentItems().filter(x => x.pinned).map(x => x.text);
  }

  function isDefault() {
    const saved = normalize((window.Store && Store.cfg().styleRules));
    if (!saved) return true;
    const d = LP.DEFAULT_STYLE_RULES.map(x => x.trim());
    if (saved.length !== d.length) return false;
    return saved.every((x, i) => x.text === d[i] && !x.pinned);
  }

  /* 写入：统一存成对象数组（带 pinned） */
  function saveItems(items) {
    const clean = (items || [])
      .map(x => typeof x === 'string' ? { text: x.trim(), pinned: false } : x)
      .map(x => ({ text: String(x.text || '').trim(), pinned: !!x.pinned }))
      .filter(x => x.text);
    /* 全是默认三条、且没标星 → 干脆存空，表示"用默认" */
    const d = LP.DEFAULT_STYLE_RULES.map(x => x.trim());
    const plain = clean.length === d.length
      && clean.every((x, i) => x.text === d[i] && !x.pinned);
    Store.setCfg({ styleRules: plain ? [] : clean });
  }

  /* 兼容旧调用：传字符串数组 */
  function save(list) {
    saveItems((list || []).map(t => ({ text: t, pinned: false })));
  }

  /* ---------- 弹窗 ---------- */
  function open() {
    const host = document.createElement('div');
    host.className = 'mat-confirm-back';
    host.innerHTML =
      '<div class="mat-confirm-card style-card">'
      + '<h2>文风规则<button class="close">×</button></h2>'
      + '<div class="hint">这三条是写正文时附在提示词里的第 3/4/5 条要求。'
      + '你可以改、删、加新的。<b>点左边 ☆ 可以锁定一条</b>——锁定的规则在「恢复默认」时会被保留。</div>'
      + '<div class="style-list" id="stList"></div>'
      + '<button class="mini style-add" id="stAdd">＋ 增加一条</button>'
      + '<div class="exp-preview" id="stPrev"></div>'
      + '<div class="sheet-acts">'
      + '<button class="ghost-btn" id="stReset">恢复默认三条</button>'
      + '<button class="ghost-btn" id="stCancel">取消</button>'
      + '<button class="primary-btn" id="stSave">保存</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(host);

    const listBox = host.querySelector('#stList');
    const prev = host.querySelector('#stPrev');

    /* 收集当前所有行：{text, pinned, row} */
    function rows() {
      return [...listBox.querySelectorAll('.st-row')].map(r => ({
        text: r.querySelector('.st-input').value.trim(),
        pinned: r.querySelector('.st-pin').classList.contains('on'),
        row: r
      }));
    }

    /* 每次改动都重画编号预览 */
    function renderPreview() {
      const items = rows().map(x => x.text).filter(Boolean);
      if (!items.length) {
        prev.textContent = '（没有规则）';
        return;
      }
      prev.textContent = items.map((r, i) => {
        const body = /[；;。.]\s*$/.test(r) ? r : (r + '；');
        return (3 + i) + '. ' + body;
      }).join('\n');
    }

    function addRow(text, pinned) {
      const row = el('div', 'st-row' + (pinned ? ' pinned' : ''));

      /* 锁定按钮：☆ / ★ */
      const pin = el('button', 'mini st-pin' + (pinned ? ' on' : ''), pinned ? '★' : '☆');
      pin.title = pinned
        ? '已锁定：恢复默认时会保留这一条（点击取消）'
        : '点一下锁定这一条（恢复默认时不会被删掉）';
      pin.onclick = () => {
        const on = !pin.classList.contains('on');
        pin.classList.toggle('on', on);
        pin.textContent = on ? '★' : '☆';
        pin.title = on
          ? '已锁定：恢复默认时会保留这一条（点击取消）'
          : '点一下锁定这一条（恢复默认时不会被删掉）';
        row.classList.toggle('pinned', on);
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

      row.appendChild(pin);
      row.appendChild(ta);
      row.appendChild(del);
      listBox.appendChild(row);
      renderPreview();
      return ta;
    }

    currentItems().forEach(it => addRow(it.text, it.pinned));
    renderPreview();

    host.querySelector('#stAdd').onclick = () => {
      const ta = addRow('', false);
      ta.focus();
    };

    /* 恢复默认：保留所有标星的条目 */
    host.querySelector('#stReset').onclick = () => {
      const kept = rows().filter(x => x.pinned && x.text).map(x => x.text);
      const msg = kept.length
        ? ('恢复成默认的三条？\n\n改动会丢掉，但你锁定的 ' + kept.length + ' 条会保留：\n'
           + kept.map(t => '· ' + (t.length > 24 ? t.slice(0, 24) + '…' : t)).join('\n'))
        : '恢复成默认的三条？现在的修改会丢掉。';
      if (!confirm(msg)) return;
      listBox.innerHTML = '';
      LP.DEFAULT_STYLE_RULES.forEach(r => addRow(r, false));
      kept.forEach(t => addRow(t, true));
      renderPreview();
    };

    const closeIt = () => host.remove();
    host.querySelector('.close').onclick = closeIt;
    host.querySelector('#stCancel').onclick = closeIt;
    host.onclick = (e) => { if (e.target === host) closeIt(); };

    host.querySelector('#stSave').onclick = () => {
      const items = rows().filter(x => x.text);
      if (!items.length) {
        if (!confirm('一条规则都没有了，确定这样保存？\n\n正文生成时就不会再附这几条要求。')) return;
      }
      saveItems(items);
      closeIt();
      if (window.APP && APP.toast) {
        const nPinned = items.filter(x => x.pinned).length;
        APP.toast(isDefault()
          ? '已恢复默认文风规则'
          : ('已保存 ' + items.length + ' 条' + (nPinned ? '（' + nPinned + ' 条已锁定）' : '')));
      }
      window.__styleRulesChanged = true;
    };
  }

  window.STYLEUI = { open, current, currentItems, pinnedTexts, save, saveItems, isDefault };
})();
