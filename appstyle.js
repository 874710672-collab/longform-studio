/* appstyle.js — 文风规则管理
   正文生成提示词里的「第3/4/5条」要求，抽出来由作者自己管。
   · 存在 Store.cfg().styleRules（字符串数组）
   · 没配过就用 LP.DEFAULT_STYLE_RULES
   · 支持增 / 删 / 改 / 恢复默认 */
(function () {

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  function current() {
    const saved = (window.Store && Store.cfg().styleRules);
    if (Array.isArray(saved) && saved.length) {
      return saved.map(x => String(x || '').trim()).filter(Boolean);
    }
    return LP.DEFAULT_STYLE_RULES.slice();
  }

  function isDefault() {
    const saved = (window.Store && Store.cfg().styleRules);
    if (!Array.isArray(saved) || !saved.length) return true;
    const d = LP.DEFAULT_STYLE_RULES;
    if (saved.length !== d.length) return false;
    return saved.every((x, i) => String(x).trim() === d[i]);
  }

  function save(list) {
    const clean = list.map(x => String(x || '').trim()).filter(Boolean);
    Store.setCfg({ styleRules: clean });
  }

  /* ---------------- 弹窗 ---------------- */
  function open() {
    const host = document.createElement('div');
    host.className = 'mat-confirm-back';
    host.innerHTML =
      '<div class="mat-confirm-card style-card">'
      + '<h2>文风规则<button class="close">×</button></h2>'
      + '<div class="hint">这三条是写正文时附在提示词里的第 3/4/5 条要求。'
      + '你可以改、可以删、也可以加新的。改完点保存，之后生成的正文就会照着来。</div>'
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

    /* 每次改动都重画编号预览 */
    function renderPreview() {
      const items = [...listBox.querySelectorAll('.st-input')]
        .map(t => t.value.trim()).filter(Boolean);
      if (!items.length) {
        prev.textContent = '（没有规则）';
        return;
      }
      prev.textContent = items.map((r, i) => {
        const body = /[；;。.]\s*$/.test(r) ? r : (r + '；');
        return (3 + i) + '. ' + body;
      }).join('\n');
    }

    function addRow(text) {
      const row = el('div', 'st-row');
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

      row.appendChild(ta);
      row.appendChild(del);
      listBox.appendChild(row);
      renderPreview();
      return ta;
    }

    current().forEach(r => addRow(r));
    renderPreview();

    host.querySelector('#stAdd').onclick = () => {
      const ta = addRow('');
      ta.focus();
    };

    host.querySelector('#stReset').onclick = () => {
      if (!confirm('恢复成默认的三条？现在的修改会丢掉。')) return;
      listBox.innerHTML = '';
      LP.DEFAULT_STYLE_RULES.forEach(r => addRow(r));
      renderPreview();
    };

    const closeIt = () => host.remove();
    host.querySelector('.close').onclick = closeIt;
    host.querySelector('#stCancel').onclick = closeIt;
    host.onclick = (e) => { if (e.target === host) closeIt(); };

    host.querySelector('#stSave').onclick = () => {
      const items = [...listBox.querySelectorAll('.st-input')]
        .map(t => t.value.trim()).filter(Boolean);
      if (!items.length) {
        if (!confirm('一条规则都没有了，确定这样保存？\n\n正文生成时就不会再附这几条要求。')) return;
      }
      save(items);
      closeIt();
      if (window.APP && APP.toast) {
        APP.toast(isDefault() ? '已恢复默认文风规则' : ('已保存 ' + items.length + ' 条文风规则'));
      }
      window.__styleRulesChanged = true;
    };
  }

  window.STYLEUI = { open, current, save, isDefault };
})();
