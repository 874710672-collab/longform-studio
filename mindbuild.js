/* ==========================================================
   mindbuild.js —— 人物心智提示词拼装（纯函数，无副作用）
   ----------------------------------------------------------
   三个块：
     1. mindBlock      —— 人物经历
     2. sceneCardBlock —— 这一场的牌面（谁知道什么）
     3. guardBlock     —— 风格守卫（有内容时才出）

   硬约束：
     · 所有块"有则注入，无则返回空串"
     · 调用方用 if (x) 判断，空串不推入提示词
     · 不读写任何全局状态
   ========================================================== */
(function () {
  const M = {};

  /* ---------- 开关 ----------
     缺省（老数据没有 mindCfg）= 关闭。
     unitOverride 里显式 true/false 优先。 */
  /* 单元没有 id 字段，用 idx 作键（idx 在书内唯一且稳定） */
  function keyOf(unit) {
    if (!unit) return null;
    if (unit.id) return String(unit.id);
    if (typeof unit.idx === 'number') return 'idx' + unit.idx;
    return null;
  }

  function on(book, unit) {
    const cfg = book && book.mindCfg;
    const k = keyOf(unit);
    const ov = (cfg && cfg.unitOverride) || {};
    if (k && Object.prototype.hasOwnProperty.call(ov, k)) {
      return ov[k] === true;
    }
    return !!(cfg && cfg.on);
  }

  /* ---------- 块 1：人物经历 ----------
     注入条件：只要 what / left / show 任意一项有内容就注入。
     "没有表现"不再被排除——开关是安全网，不需要在这里自我压制。 */
  function mindBlock(book, unit) {
    const people = (book && book.facts && book.facts.people) || [];
    const lines = [];
    people.forEach(p => {
      const past = (p.past || []).filter(e => e && (
        String(e.what || '').trim() ||
        String(e.left || '').trim() ||
        String(e.show || '').trim()
      ));
      if (!past.length) return;
      lines.push('');
      lines.push('■ ' + (p.name || '无名'));
      past.forEach(e => {
        const when = String(e.when || '').trim();
        const what = String(e.what || '').trim();
        const left = String(e.left || '').trim();
        const show = String(e.show || '').trim();
        let s = '· ' + (when ? '[' + when + '] ' : '') + (what || '（未填）');
        if (left) s += ' → ' + left;
        lines.push(s);
        /* 表现允许多条（换行或分号分隔），写成"可能"而不是"一定" */
        if (show) {
          const items = show.split(/[\n；;]/).map(x => x.trim()).filter(Boolean);
          items.forEach(t => lines.push('  可能：' + t));
        }
      });
    });
    if (!lines.length) return '';
    return '【人物心智】下面是这些人物的底子，只可以依据这些，不要发明新的过往。\n'
      + lines.join('\n').replace(/^\n/, '')
      + '\n\n'
      + '【心智使用原则】\n'
      + '· 这些是人物为什么这么做的底子，不是素材。不要把它写成背景介绍。\n'
      + '· 写这个人的选择、语气、反应时，可以依据它——但不要说出来，也不要解释。\n'
      + '· 它可以在一节里出现多次，但每次都要短，藏在动作、停顿、半句话里。\n'
      + '· "可能"只是可能，不是每次都要做。同一条不要在同一节里重复用同一个动作。\n'
      + '· 不写"她想起那年……"这类完整段落，不写回忆，不解释因果\n'
      + '  （不写"因为被抛弃过，所以她不敢信"）。让读者自己联想。\n'
      + '· 如果一段里已经出现过两次经历的痕迹，第二次删掉——重复同一道伤口会显得刻意。';
  }

  /* ---------- 块 2：这一场的牌面 ---------- */
  function sceneCardBlock(unit) {
    const cards = ((unit && unit.sceneCards) || []).filter(c => c && c.who &&
      (((c.knows || []).filter(x => String(x).trim()).length) ||
       ((c.notKnow || []).filter(x => String(x).trim()).length)));
    if (!cards.length) return '';
    const lines = [];
    cards.forEach(c => {
      const knows = (c.knows || []).filter(x => String(x).trim());
      const notKnow = (c.notKnow || []).filter(x => String(x).trim());
      lines.push('');
      lines.push('■ ' + c.who);
      if (knows.length) {
        lines.push('  知道：');
        knows.forEach(k => lines.push('   · ' + k));
      }
      if (notKnow.length) {
        lines.push('  不知道（关键）：');
        notKnow.forEach(k => lines.push('   · ' + k));
      }
    });
    return '【这一场的牌面】谁手上有什么信息，是算计的依据。\n'
      + lines.join('\n').replace(/^\n/, '')
      + '\n\n'
      + '【牌面使用原则】\n'
      + '· 角色只能依据"他知道的"做判断，不许说出他不可能知道的事。\n'
      + '· 信息差是算计的来源。谁的牌多，谁就能预判；谁的牌少，谁就会算错。\n'
      + '· 不要直接说明"谁不知道什么"，让它体现在角色的话、停顿和动作里。\n'
      + '· "不知道"的东西可以成为人物的盲区，但不是每一节都要动用。';
  }

  /* ---------- 块 3：风格守卫 ----------
     只有前两块至少有一个有内容时才出。 */
  function guardBlock(hasMind, hasCard) {
    if (!hasMind && !hasCard) return '';
    return '【风格守卫】\n'
      + '心智内容只影响"人物为什么这样做"，不影响"叙述的速度"。\n'
      + '正文的叙述速度必须和不该用这些内容时一致：句子长度、段落密度、动作频率都不变。\n'
      + '如果一段文字因为加入了心理而变慢，删掉心理。\n'
      + '不许写大段心理独白。心理必须藏在动作、停顿、半句话里。';
  }

  /* ---------- 合并成一个字符串（给 lengine 用） ---------- */
  function build(book, unit) {
    if (!on(book, unit)) return '';
    const a = mindBlock(book, unit);
    const c = sceneCardBlock(unit);
    if (!a && !c) return '';
    const g = guardBlock(!!a, !!c);
    return [a, c, g].filter(Boolean).join('\n\n');
  }

  /* ---------- 统计（给开关面板做"会注入多少"的预览） ---------- */
  function stats(book, unit) {
    const people = (book && book.facts && book.facts.people) || [];
    let ppl = 0, items = 0;
    people.forEach(p => {
      const n = (p.past || []).filter(e => e && e.show && String(e.show).trim()).length;
      if (n) { ppl++; items += n; }
    });
    const cards = ((unit && unit.sceneCards) || []).filter(c => c && c.who &&
      (((c.knows || []).filter(x => String(x).trim()).length) ||
       ((c.notKnow || []).filter(x => String(x).trim()).length)));
    return {
      people: ppl,
      past: items,
      cards: cards.length,
      pending: people.reduce((s, p) => s + ((p.pastPending || []).length), 0),
      empty: (ppl === 0 && cards.length === 0)
    };
  }

  window.MIND = { on, keyOf, build, mindBlock, sceneCardBlock, guardBlock, stats };
})();
