/* ==========================================================
   appidea.js —— 剧情发散（爽点方向建议）
   ----------------------------------------------------------
   设计约束：
     · 纯新增模块。不改动任何现有代码路径。
     · 只读：最近 3 格正文、未清债务、在场人物、不许碰。
     · 只写：不给正文写任何东西，只弹一个建议列表。

   入口：推进表格子卡片上的「✦ 发散」按钮（由本模块自己挂载）
   数据：不落盘，每次现算。唯一落地的是作者的「一句话方向」文本框，
         用 Store.cfg().ideaAim 存，缺省空串。
   ========================================================== */
(function () {
  const A = window.APP;
  if (!A) return;

  const AIM_KEY = 'ideaAim';

  /* ---------- 爽点参考表 ----------
     只作为提示词里的说明文字喂给 AI，不让它在界面上挑。
     编号与用户那份 45 条一致，方便以后扩展。 */
  const SPT = [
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
    { n: 38, name: '悬念揭晓', hint: '憋着的谜底打开' },
    { n: 40, name: '对称美感', hint: '伏笔呼应严丝合缝' },
    { n: 41, name: '被看见', hint: '默默付出被承认' },
    { n: 42, name: '被需要', hint: '成为不可替代者' },
    { n: 43, name: '留名', hint: '事迹被传颂' },
    { n: 44, name: '改变他人命运', hint: '一句话扭转别人人生' },
    { n: 45, name: '自我实现', hint: '成为想成为的人' }
  ];

  /* 绝不能由 AI 自主调度的三条：代价太大，只能作者手动定 */
  const FORBIDDEN = [9, 12, 16];

  /* ---------- 工具 ---------- */
  function el(tag, cls, txt) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (txt != null) d.textContent = txt;
    return d;
  }

  /* ---------- 一句话方向 ---------- */
  function aim() {
    const c = Store.cfg();
    return (c && c[AIM_KEY]) || '';
  }
  function setAim(v) {
    const patch = {};
    patch[AIM_KEY] = v || '';
    Store.setCfg(patch);
  }

  /* ---------- 读最近 n 格正文 ----------
     正文在单元里。一个格子对应一个单元（GRID.unitOfCell）。
     只读 body，不读大纲。 */
  function recentCells(b, n) {
    const cells = (b.spine || []).slice();
    const out = [];
    /* 找出「已有正文」的格子，取最后 n 个 */
    const written = [];
    cells.forEach(c => {
      const u = GRID.unitOfCell(b, c);
      if (!u) return;
      const body = (u.body || '').trim();
      if (!body) return;
      written.push({ cell: c, unit: u, body });
    });
    written.slice(-n).forEach(w => out.push(w));
    return out;
  }

  /* ---------- 提取债务 ----------
     从三个来源拼：
       · foreshadow[] 未回收
       · 最近几格正文里的「答应/欠/恨」类句子（粗筛，交给 AI 判断）
       · 事实表人物里带关系备注的（如果有）
     这里只做轻量结构化，不做 NLP。 */
  function debts(b, recent) {
    const L = [];
    (b.foreshadow || []).forEach(f => {
      if (f.status === 'open' || f.paidAt == null) {
        L.push('伏笔 ' + (f.id || '') + '：' + (f.desc || '') +
               '（第' + (f.plant || '?') + '格埋，计划第' + (f.planPay || '?') + '格收）');
      }
    });
    /* 从最近正文里捞债务线索：不加正则，全文交给 AI 读 */
    return L;
  }

  /* ---------- 在场人物 ----------
     从最近一格的正文里，用事实表人名做命中统计。
     这是"谁最近被写到过"，不是严格的"谁在场"，
     够用作发散提示了。 */
  function whoRecent(b, recent) {
    const people = (b.facts && b.facts.people) || [];
    if (!people.length || !recent.length) return [];
    const last = recent[recent.length - 1].body;
    const hit = [];
    people.forEach(p => {
      const nm = (p.name || '').trim();
      if (nm && nm.length >= 2 && last.indexOf(nm) >= 0) {
        hit.push(nm + (p.role ? '（' + p.role + '）' : ''));
      }
    });
    return hit;
  }

  /* ---------- 拼提示词 ---------- */
  function buildPrompt(b, recent) {
    const aimTxt = aim();
    const blocks = [];

    if (aimTxt) blocks.push('【作者的一句话方向】\n' + aimTxt);

    /* 最近正文：最后一格全文，前两格只给摘要 */
    if (recent.length) {
      const last = recent[recent.length - 1];
      blocks.push('【最近一格（第' + last.cell.step + '格）正文】\n' + last.body.slice(0, 2200));
      const prev = recent.slice(0, -1);
      if (prev.length) {
        blocks.push('【再往前几格】\n' + prev.map(w =>
          '第' + w.cell.step + '格「' + (w.cell.title || '') + '」：' + w.body.slice(0, 220)
        ).join('\n'));
      }
    }

    /* 最近的爽点密度提示：让 AI 知道该压还是该放 */
    const moodHint = moodLine(recent);
    if (moodHint) blocks.push('【近几格节奏】\n' + moodHint);

    const d = debts(b, recent);
    if (d.length) blocks.push('【未清的账】\n' + d.join('\n'));

    const who = whoRecent(b, recent);
    if (who.length) blocks.push('【最近在场的人】\n' + who.join('、'));

    /* 下一格的「不许碰」 */
    const cells = b.spine || [];
    const nextStep = recent.length ? recent[recent.length - 1].cell.step + 1 : 1;
    const nextCell = cells.find(c => c.step === nextStep) || cells[cells.length - 1];
    if (nextCell && nextCell.mustNot) {
      blocks.push('【下一格不许碰】\n' + nextCell.mustNot +
        '（发散时绝不能给出包含这些内容的方向）');
    }
    if (nextCell) {
      const n = '第' + nextCell.step + '格';
      const meta = [];
      if (nextCell.size) meta.push('档位：' + nextCell.size);
      if (nextCell.beats) meta.push('计划事件数：' + nextCell.beats);
      if (nextCell.promote) meta.push('这一格原本要推进：' + nextCell.promote);
      if (meta.length) blocks.push('【' + n + '的设定】\n' + meta.join('\n'));
    }

    return blocks.join('\n\n');
  }

  /* 判断最近几格偏"放"还是偏"压"——
     这里没有可靠的自动判据，用一个保守的启发式：
     数「关键词密度」（钱、打脸、惊、服、傻眼、傻、愣、怒、笑等等）。
     结果只作为"提示"，明确标注为推测，AI 自己判断。 */
  const REL_WORDS = ['万', '赚', '赢', '服', '震惊', '傻眼', '愣', '呆',
                     '下不来台', '打脸', '认错', '低头', '叹', '惊', '轰动',
                     '传开', '名声', '服气', '拍手', '得意', '炫耀'];
  const PRS_WORDS = ['受伤', '失败', '被骗', '亏', '丢脸', '被骂', '被赶',
                     '被抢', '陷', '危', '难', '怕', '哭', '痛', '失去',
                     '误会', '算计', '陷害'];

  function moodLine(recent) {
    if (!recent.length) return '';
    const lines = [];
    let rel = 0, prs = 0;
    recent.forEach(w => {
      let r = 0, p = 0;
      REL_WORDS.forEach(k => { r += (w.body.split(k).length - 1); });
      PRS_WORDS.forEach(k => { p += (w.body.split(k).length - 1); });
      rel += r; prs += p;
      lines.push('第' + w.cell.step + '格：释放词约 ' + r + ' 处，压抑词约 ' + p + ' 处');
    });
    const sum = '（以下为程序粗筛，仅供你参考，你可以不同意）\n' + lines.join('\n');
    /* 样本太少时不下判断——1:0 这种微弱差异说明不了任何问题，
       报"偏放"反而会误导 AI 把下一格错压。 */
    const total = rel + prs;
    if (recent.length < 2 || total < 6) {
      return sum + '\n→ 样本太少，判断不了节奏。下一格由你（AI）读正文自己定。';
    }
    if (rel > prs * 2 && rel >= 4) {
      return sum + '\n→ 看起来最近偏"放"（爽点密集），下一格建议以"压"或"积蓄"为主，不要再给爽点。';
    }
    if (prs > rel * 2 && prs >= 4) {
      return sum + '\n→ 看起来最近偏"压"（一直在憋），下一格适合给一次回报。';
    }
    return sum + '\n→ 最近节奏大致持平，下一格可以自由选择压或放。';
  }

  /* ---------- 调 AI ---------- */
  async function ask(b, recent) {
    const SPTLIST = SPT.map(s =>
      s.n + ' ' + s.name + '（' + s.hint + '）' + (FORBIDDEN.indexOf(s.n) >= 0 ? '【禁用】' : '')
    ).join('\n');

    const system =
      '你是一位常年写网文的作者，现在帮另一个作者想下一步写什么。\n' +
      '你的任务不是写剧情，而是给出"往哪走"的分岔口。\n\n' +
      '【你能用的爽点清单】\n' + SPTLIST + '\n\n' +
      '【你要做的】\n' +
      '读作者给的原料，给 5 条互不相同的方向。每条只说一件事，具体到"谁做了什么"。\n\n' +
      '【硬要求】\n' +
      '1. 每条必须是"一个动作"或"一次撞见"或"一个意外"，不要写成一整段剧情。\n' +
      '2. 必须完全服从【下一格不许碰】，出现这些内容的方向直接不要。\n' +
      '3. 不许用 9、12、16 这三条（代价太大，只由作者手动决定）。\n' +
      '4. 至少 1 条是"压"（不给主角好处，制造麻烦或损失），最多 4 条是"放"。\n' +
      '   如果【近几格节奏】显示最近已经偏"放"，就至少 2 条"压"，最多 2 条"放"。\n' +
      '5. 人名、地名必须用原料里出现过的，不要新造。\n' +
      '6. 每条要有具体的时间压力或具体的损失/收获，不要写"发生了一些事"。\n\n' +
      '【输出格式】严格按下面的格式，5 条，不要任何额外说明：\n\n' +
      '---\n' +
      '方向：一句话，不超过 40 字\n' +
      '爽点：编号 名称（压 = 不给主角好处时写「压」）\n' +
      '在场：谁必须在场\n' +
      '理由：为什么这条能接上前面，一句话\n' +
      '---\n' +
      '（重复 5 次）';

    const user = buildPrompt(b, recent) +
      '\n\n现在请给出 5 条方向。';

    const out = await API.chat({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      temperature: 0.95,
      maxTokens: 2000
    });
    return out || '';
  }

  /* ---------- 解析输出 ---------- */
  function parse(text) {
    const list = [];
    const chunks = String(text).split(/^---+\s*$/m);
    chunks.forEach(ch => {
      if (!ch || !ch.trim()) return;
      const g = (k) => {
        const m = ch.match(new RegExp('^\\s*' + k + '\\s*[:：]\\s*(.+)$', 'm'));
        return m ? m[1].trim() : '';
      };
      const dir = g('方向');
      if (!dir) return;
      list.push({
        dir: dir,
        sp: g('爽点'),
        who: g('在场'),
        why: g('理由')
      });
    });
    /* 兜底：如果格式没解析出来，按行扒 */
    if (!list.length) {
      String(text).split('\n').forEach(line => {
        const m = line.match(/^\s*(?:\d+[.、)]|[-*•])?\s*(.{6,})$/);
        if (m && /方向|→/.test(line) === false && m[1].length < 80) {
          list.push({ dir: m[1].trim(), sp: '', who: '', why: '' });
        }
      });
    }
    return list.slice(0, 6);
  }

  /* ---------- 界面 ---------- */
  let busy = false;

  function open(b, forced) {
    const recent = forced || recentCells(b, 3);

    const host = el('div', 'mat-confirm-back');
    const card = el('div', 'mat-confirm-card idea-card');
    card.innerHTML =
      '<h2>✦ 发散下一步' +
        '<button class="close">×</button>' +
      '</h2>';

    const hint = el('div', 'hint');
    hint.textContent = recent.length
      ? '读第 ' + recent.map(w => w.cell.step).join('、') + ' 格正文，给 5 条一句话方向。'
      : '还没有已写的格子，只能凭一句话方向发散。';
    card.appendChild(hint);

    /* 一句话方向 */
    const aimWrap = el('div', 'idea-aim');
    aimWrap.appendChild(el('div', 'idea-aim-lb', '一句话方向（可留空，随时改）'));
    const ta = el('textarea', 'idea-aim-in');
    ta.rows = 2;
    ta.placeholder = '例：主角要在漕运上站住脚，但每走一步都有人要拿掉他';
    ta.value = aim();
    ta.oninput = () => setAim(ta.value);
    aimWrap.appendChild(ta);
    card.appendChild(aimWrap);

    const body = el('div', 'idea-body');
    card.appendChild(body);

    const acts = el('div', 'sheet-acts');
    const go = el('button', 'primary-btn', '开始发散');
    const close2 = el('button', 'mini', '关闭');
    acts.appendChild(go);
    acts.appendChild(close2);
    card.appendChild(acts);

    host.appendChild(card);
    document.body.appendChild(host);

    const close = () => host.remove();
    card.querySelector('.close').onclick = close;
    close2.onclick = close;
    host.onclick = (e) => { if (e.target === host) close(); };

    go.onclick = async () => {
      if (busy) return;
      busy = true;
      go.disabled = true;
      go.textContent = '正在发散…';
      body.innerHTML = '';
      body.appendChild(el('div', 'idea-wait', 'AI 正在读你的正文…'));
      try {
        const raw = await ask(b, recent);
        const list = parse(raw);
        body.innerHTML = '';
        if (!list.length) {
          body.appendChild(el('div', 'idea-wait', 'AI 没给出可用的方向，可以再点一次。'));
        } else {
          list.forEach((it, i) => {
            const row = el('div', 'idea-row');
            const num = el('div', 'idea-n', String(i + 1));
            const main = el('div', 'idea-main');
            const d = el('div', 'idea-dir', it.dir);
            /* 方向可以直接点，复制到剪贴板方便粘到格子里 */
            d.title = '点击复制';
            d.onclick = () => {
              try {
                navigator.clipboard.writeText(it.dir);
                if (window.APP && A.toast) A.toast('已复制');
              } catch (e) {}
            };
            main.appendChild(d);
            const tags = el('div', 'idea-tags');
            if (it.sp) tags.appendChild(el('span',
              'idea-tag' + (/压/.test(it.sp) ? ' press' : ''), it.sp));
            if (it.who) tags.appendChild(el('span', 'idea-tag thin', '在场：' + it.who));
            if (tags.childNodes.length) main.appendChild(tags);
            if (it.why) main.appendChild(el('div', 'idea-why', it.why));
            row.appendChild(num);
            row.appendChild(main);
            body.appendChild(row);
          });
        }
      } catch (e) {
        body.innerHTML = '';
        body.appendChild(el('div', 'idea-wait', '失败：' + (e && e.message ? e.message : e)));
      }
      busy = false;
      go.disabled = false;
      go.textContent = '再来一批';
    };

    /* 有已写格子的话，直接开跑，省一次点击 */
    if (recent.length) go.click();
  }

  /* ---------- 挂载到格子卡片 ----------
     用 MutationObserver 被动观察，不改 appgrid.js 一行。
     每次格子列表重绘完成后，给每张卡片补一个「✦ 发散」按钮。 */
  const MARK = 'data-idea-btn';

  function injectBtns() {
    const b = A.cur;
    if (!b) return;
    document.querySelectorAll('.grid-card').forEach(card => {
      if (card.querySelector('[' + MARK + ']')) return;
      const ops = card.querySelector('.gc-ops');
      if (!ops) return;
      const step = parseInt(card.dataset.step || '0', 10);
      if (!step) return;
      const btn = el('button', 'mini idea-btn', '✦ 发散');
      btn.setAttribute(MARK, '1');
      btn.onclick = (e) => {
        e.stopPropagation();
        /* 发散的对象是「这一格之后」，所以先把这一格作锚点 */
        openFrom(b, step);
      };
      ops.appendChild(btn);
    });
  }

  /* 指定"从第 step 格的末尾开始发散"——
     做法：临时把 spines 里 step 之后的正文视为不可见。
     为了不污染数据，这里换个思路：直接构造一个裁剪过的副本，
     只给 recentCells 用。copy 是浅结构，正文是字符串引用，很便宜。 */
  function openFrom(b, step) {
    const recent = [];
    (b.spine || []).forEach(c => {
      if (c.step > step) return;
      const u = GRID.unitOfCell(b, c);
      if (!u) return;
      const body = (u.body || '').trim();
      if (!body) return;
      recent.push({ cell: c, unit: u, body });
    });
    open(b, recent.slice(-3));
  }

  /* ---------- 监听重绘 ---------- */
  function start() {
    const root = document.getElementById('stage') || document.body;
    const mo = new MutationObserver(() => {
      if (A.view === 'grid') injectBtns();
    });
    mo.observe(root, { childList: true, subtree: true });
    /* 首次也挂一次 */
    setTimeout(injectBtns, 600);
    /* 切到推进表时也挂 */
    const origRender = A.render;
    A.render = function () {
      const r = origRender.apply(this, arguments);
      if (A.view === 'grid') setTimeout(injectBtns, 30);
      return r;
    };
  }

  window.IDEA = { open: open, start: start, aim: aim, setAim: setAim };
  start();
})();
