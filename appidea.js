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
  /* 事件型爽点（编号 1-45）—— 原有一批 */
  const SPT_DEFAULT = [
    { n: 1, name: '先抑后扬', hint: '压抑拉到满格再释放', kind: 'event' },
    { n: 2, name: '身份揭晓', hint: '信息差被公开', kind: 'event' },
    { n: 3, name: '今昔对比', hint: '曾经的我 vs 现在的我，爽在时间维度的自我超越', kind: 'event' },
    { n: 4, name: '降维打击', hint: '层级碾压，但用完容易单薄', kind: 'event' },
    { n: 5, name: '第三方背书', hint: '权威/外人认可', kind: 'event' },
    { n: 6, name: '旁观者震惊', hint: '围观反应放大价值', kind: 'event' },
    { n: 7, name: '敌手叹服', hint: '连对手都服', kind: 'event' },
    { n: 8, name: '跨圈层传播', hint: '小圈子的事破圈', kind: 'event' },
    { n: 9, name: '打破不公规则', hint: '危险，用多会削弱世界', kind: 'event' },
    { n: 10, name: '以彼之道还施彼身', hint: '用对手手段击败对手', kind: 'event' },
    { n: 11, name: '特权为我服务', hint: '规则对别人有效对我无效', kind: 'event' },
    { n: 12, name: '掀桌子', hint: '危险，只用于大节点', kind: 'event' },
    { n: 13, name: '恶有恶报', hint: '对手活该，无需负罪感', kind: 'event' },
    { n: 14, name: '先手正义', hint: '被迫反击占道德高地', kind: 'event' },
    { n: 15, name: '双标合理化', hint: '同样的行为，主角做是正义，对手做是邪恶，靠叙事立场豁免', kind: 'event' },
    { n: 16, name: '替天行道', hint: '危险，代理执行', kind: 'event' },
    { n: 17, name: '信息全知', hint: '读者/主角知道别人不知道的', kind: 'event' },
    { n: 18, name: '剧本在手', hint: '预知类，消除不确定', kind: 'event' },
    { n: 19, name: '即时反馈', hint: '付出立刻兑现', kind: 'event' },
    { n: 20, name: '必赢预期', hint: '爽在怎么赢', kind: 'event' },
    { n: 21, name: '层层加码', hint: '以为到顶还有底牌', kind: 'event' },
    { n: 22, name: '同类共鸣', hint: '主角替某个群体发声/出气，读者代入群体身份', kind: 'event' },
    { n: 23, name: '集体荣誉', hint: '所属群体被外部认可，身份自豪感被激活', kind: 'event' },
    { n: 24, name: '找到组织', hint: '孤独个体发现同类，爽在被理解、不孤单', kind: 'event' },
    { n: 25, name: '传承延续', hint: '某种技艺/精神被继承发扬，爽在“没断”', kind: 'event' },
    { n: 26, name: '从零到一', hint: '白手起家', kind: 'event' },
    { n: 27, name: '复利滚雪球', hint: '资源越滚越大', kind: 'event' },
    { n: 28, name: '技能精通', hint: '从笨拙到炉火纯青', kind: 'event' },
    { n: 29, name: '收集完成', hint: '集齐，圆满闭合', kind: 'event' },
    { n: 30, name: '解锁新地图', hint: '世界变大', kind: 'event' },
    { n: 31, name: '被争夺', hint: '多方争抢', kind: 'event' },
    { n: 32, name: '征服', hint: '高傲者臣服', kind: 'event' },
    { n: 33, name: '守护成功', hint: '保住了想保的人', kind: 'event' },
    { n: 34, name: '识破伪装', hint: '看穿算计并反制', kind: 'event' },
    { n: 35, name: '以弱胜强', hint: '资源劣势靠智谋', kind: 'event' },
    { n: 36, name: '节奏轰炸', hint: '高频爽点密集投放', kind: 'event' },
    { n: 37, name: '重复变奏', hint: '同一爽点换皮反复出现', kind: 'event' },
    { n: 38, name: '悬念揭晓', hint: '憋着的谜底打开', kind: 'event' },
    { n: 39, name: '极致简洁', hint: '一句话/一个动作解决复杂问题', kind: 'event' },
    { n: 40, name: '对称美感', hint: '伏笔呼应严丝合缝', kind: 'event' },
    { n: 41, name: '被看见', hint: '默默付出被承认', kind: 'event' },
    { n: 42, name: '被需要', hint: '成为不可替代者', kind: 'event' },
    { n: 43, name: '留名', hint: '事迹被传颂', kind: 'event' },
    { n: 44, name: '改变他人命运', hint: '一句话扭转别人人生', kind: 'event' },
    { n: 45, name: '自我实现', hint: '成为想成为的人', kind: 'event' }
  ];

  /* 人设型爽点（编号 101-150）—— 人物碰撞类，与事件型分开管 */
  const PERSONA_DEFAULT = [
    /* 一、位阶碰撞类 */
    { n: 101, name: '低位者反压高位者', hint: '身份低的人用能力/信息让高位者哑口无言，爽在位阶秩序被打破', kind: 'persona' },
    { n: 102, name: '高位者主动低头', hint: '原本俯视主角的人主动放低姿态，爽在对方自愿让渡位阶', kind: 'persona' },
    { n: 103, name: '平级暗中较劲', hint: '同级别的人互相试探，一方突然亮底牌压过另一方，爽在“原来你不如我”', kind: 'persona' },
    { n: 104, name: '越级挑战成功', hint: '跳过中间层级直接挑战更高位者并赢下，爽在规则被跳过', kind: 'persona' },
    { n: 105, name: '高位者之间为低位者争抢', hint: '多个高位者争夺一个低位者，爽在“我比你们都值钱”', kind: 'persona' },
    /* 二、性格对撞类 */
    { n: 106, name: '冷面 vs 热场', hint: '一方沉默寡言、一方聒噪外向，冷面者一开口就定乾坤，爽在反差', kind: 'persona' },
    { n: 107, name: '较真 vs 敷衍', hint: '所有人都糊弄，主角偏要认真，最后认真赢了敷衍，爽在“较真有用”', kind: 'persona' },
    { n: 108, name: '直球 vs 弯绕', hint: '别人都在绕弯子算计，主角一句话捅破窗户纸，爽在效率', kind: 'persona' },
    { n: 109, name: '莽 vs 稳', hint: '莽的人冲上去吃亏，稳的人后发制人，爽在节奏差', kind: 'persona' },
    { n: 110, name: '毒舌 vs 厚脸皮', hint: '毒舌者句句扎心，厚脸皮者不接招反而更气人，爽在攻防错位', kind: 'persona' },
    /* 三、信息差碰撞类 */
    { n: 111, name: '知道 vs 不知道', hint: '一方掌握信息，一方蒙在鼓里，信息揭晓时爽在“我早知道了”', kind: 'persona' },
    { n: 112, name: '装不知道 vs 真不知道', hint: '主角装傻，对手真以为他傻，爽在钓鱼成功', kind: 'persona' },
    { n: 113, name: '两方都不知道对方知道', hint: '双重信息差，揭晓时爽在“原来你也在演”', kind: 'persona' },
    { n: 114, name: '旁观者知道 vs 当事人不知道', hint: '读者/配角知道真相，主角被误会，爽在替主角憋屈后反转', kind: 'persona' },
    { n: 115, name: '对手以为知道其实不知道', hint: '对手自信满满用错信息，爽在自作聪明被打脸', kind: 'persona' },
    /* 四、立场碰撞类 */
    { n: 116, name: '恩 vs 仇', hint: '一方施恩一方记仇，立场错位导致反转，爽在“我帮了你你反而害我，那我不客气了”', kind: 'persona' },
    { n: 117, name: '忠 vs 叛', hint: '忠诚者被怀疑、背叛者被信任，真相揭晓时爽在站队清算', kind: 'persona' },
    { n: 118, name: '公 vs 私', hint: '公事上对立、私底下有情，碰撞时爽在撕裂感和最终选择', kind: 'persona' },
    { n: 119, name: '旧情 vs 新局', hint: '过去的恩情/交情在当下成为阻碍或助力，爽在旧账新算', kind: 'persona' },
    { n: 120, name: '同门 vs 异路', hint: '同出一门却走不同路，重逢时对比鲜明，爽在“当初一样起点，现在天差地别”', kind: 'persona' },
    /* 五、能力对撞类 */
    { n: 121, name: '同能力不同用法', hint: '两人能力相同，用法高下立判，爽在“同样的牌我打得比你好”', kind: 'persona' },
    { n: 122, name: '克制关系', hint: '一方能力天然克制另一方，爽在“你再强也怕我”', kind: 'persona' },
    { n: 123, name: '反克制', hint: '被克制的一方找到破解法反杀，爽在“你以为吃定我了”', kind: 'persona' },
    { n: 124, name: '互补型对撞', hint: '两人能力互补但性格不合，被迫合作后威力倍增，爽在“吵归吵，合起来无敌”', kind: 'persona' },
    { n: 125, name: '隐藏能力 vs 显性能力', hint: '一方能力外露、一方藏而不露，藏者亮牌时爽在“我留了一手”', kind: 'persona' },
    /* 六、情感张力类 */
    { n: 126, name: '傲娇 vs 直球', hint: '一方嘴硬心软，一方直接戳破，爽在傲娇破防', kind: 'persona' },
    { n: 127, name: '强者示弱 vs 弱者逞强', hint: '强者在特定人面前示弱、弱者硬撑，碰撞时爽在反差萌或反差虐', kind: 'persona' },
    { n: 128, name: '误会 vs 真相', hint: '误会积累到临界点，真相揭晓时爽在释放', kind: 'persona' },
    { n: 129, name: '吃醋 vs 无所谓', hint: '一方吃醋、一方装作无所谓，最后无所谓者先破功，爽在攻守逆转', kind: 'persona' },
    { n: 130, name: '守护 vs 被守护', hint: '一方拼命守护、一方不知情，知情时爽在情感兑现', kind: 'persona' },
    /* 七、身份错位类 */
    { n: 131, name: '伪装身份被识破', hint: '主角伪装成低身份，被识破瞬间爽在“不装了”', kind: 'persona' },
    { n: 132, name: '对方伪装被主角识破', hint: '对手装高人，主角一眼看穿，爽在拆穿', kind: 'persona' },
    { n: 133, name: '双重伪装互揭', hint: '两人都在装，互相揭底，爽在“原来你也不是省油的灯”', kind: 'persona' },
    { n: 134, name: '身份互换体验', hint: '高位者体验低位、低位者体验高位，碰撞时爽在换位后的认知颠覆', kind: 'persona' },
    { n: 135, name: '本来身份 vs 被误认身份', hint: '主角被误认成更厉害的人，他将错就错，爽在借势', kind: 'persona' },
    /* 八、对话交锋类 */
    { n: 136, name: '一句话噎死对方', hint: '长篇大论不如一句精准反击，爽在语言效率', kind: 'persona' },
    { n: 137, name: '以子之矛攻子之盾', hint: '用对方的话/逻辑回击对方，爽在逻辑闭环', kind: 'persona' },
    { n: 138, name: '沉默压制', hint: '不说话比说话更有压迫感，爽在留白', kind: 'persona' },
    { n: 139, name: '层层递进逼问', hint: '一句接一句把对方逼到墙角，爽在节奏控制', kind: 'persona' },
    { n: 140, name: '幽默化解敌意', hint: '对方来势汹汹，主角一句玩笑卸掉力道，爽在四两拨千斤', kind: 'persona' },
    /* 九、群体碰撞类 */
    { n: 141, name: '一个人 vs 一群人', hint: '主角单挑群体压力，爽在孤勇', kind: 'persona' },
    { n: 142, name: '小团体 vs 大团体', hint: '弱势团体靠默契赢强势团体，爽在团队配合', kind: 'persona' },
    { n: 143, name: '内部派系碰撞', hint: '同一阵营内两派互斗，主角站队或渔利，爽在站对边', kind: 'persona' },
    { n: 144, name: '外来者 vs 地头蛇', hint: '新人打破本地格局，爽在“强龙压过地头蛇”', kind: 'persona' },
    { n: 145, name: '旧势力 vs 新势力', hint: '老牌靠资历、新牌靠能力，碰撞时爽在时代更替', kind: 'persona' },
    /* 十、反差人设类 */
    { n: 146, name: '外表 vs 内在', hint: '看起来软实际硬、看起来凶实际怂，碰撞时爽在反差兑现', kind: 'persona' },
    { n: 147, name: '职业 vs 性格', hint: '严肃职业配跳脱性格、随性职业配严谨性格，爽在错位感', kind: 'persona' },
    { n: 148, name: '年龄 vs 老练', hint: '年轻却老成、年长却天真，碰撞时爽在预期违背', kind: 'persona' },
    { n: 149, name: '出身 vs 修养', hint: '出身低但修养高、出身高但素质低，对比时爽在“出身不代表一切”', kind: 'persona' },
    { n: 150, name: '名声 vs 真人', hint: '传闻中的人设和真人反差巨大，见面时爽在“原来你是这样的人”', kind: 'persona' }
  ];

  /* 全部默认（两类合在一起） */
  const SP_ALL_DEFAULT = SPT_DEFAULT.concat(PERSONA_DEFAULT);

  /* 全部可选了（不再硬禁）—— 作者自己选 */
  const FORBIDDEN = [];

  /* 可编辑的爽点表 —— 优先取 Store.cfg().spList，缺省用默认
     老数据没有 kind 字段 → 当作 'event'（兼容） */
  /* spList 版本：v2 = 加了人设型 50 条（101-150）。
     老用户第一次读到时，把 101-150 补进去（只补一次，用 cfg.spListVer 记） */
  const SP_VER = 3;   /* v3：补齐事件型 3/15/22/23/24/25 */

  function spList() {
    let raw = null;
    let ver = 0;
    try {
      const c = Store.cfg();
      if (c && Array.isArray(c.spList) && c.spList.length) raw = c.spList;
      ver = (c && Number(c.spListVer)) || 0;
    } catch (e) {}

    /* 没改过 → 用默认（已是两类全量） */
    if (!raw) return SP_ALL_DEFAULT;

    let list = raw.map(x => Object.assign({}, x, {
      kind: (x.kind === 'persona') ? 'persona' : 'event'
    }));

    /* 迁移 */
    if (ver < SP_VER) {
      const usedN = new Set(list.map(x => Number(x.n) || 0));
      let changed = false;

      /* v2：没有 persona → 补 101-150 */
      if (!list.some(x => x.kind === 'persona')) {
        PERSONA_DEFAULT.forEach(p => {
          if (!usedN.has(p.n)) { list.push({ n: p.n, name: p.name, hint: p.hint, kind: 'persona' }); usedN.add(p.n); changed = true; }
        });
      }

      /* v3：只补 v3 新增的这 6 条（3/15/22-25）——不要动用户自己删过别的 */
      const V3_NEW = [3, 15, 22, 23, 24, 25];
      if (ver < 3) {
        V3_NEW.forEach(n => {
          if (usedN.has(n)) return;
          const e = SPT_DEFAULT.find(x => x.n === n);
          if (!e) return;
          list.push({ n: e.n, name: e.name, hint: e.hint, kind: 'event' });
          usedN.add(n);
          changed = true;
        });
      }

      if (changed) list.sort((a, b) => a.n - b.n);
      try { Store.setCfg(changed ? { spList: list, spListVer: SP_VER } : { spListVer: SP_VER }); } catch (e) {}
    }
    return list;
  }
  function saveSpList(list) {
    Store.setCfg({ spList: list, spListVer: SP_VER });
  }
  /* 按编号查一个爽点（可能被作者改过名字） */
  function spOf(n) {
    return spList().find(x => x.n === n) || null;
  }
  /* 按类别取：'event' | 'persona' */
  function spByKind(k) {
    return spList().filter(x => x.kind === k);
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

  /* ---------- 全书总纲文本 ---------- */
  function bookDocText(b) {
    try {
      const s = b && b.steps && b.steps.book;
      if (!s || !s.versions) return '';
      const v = s.versions[s.sel];
      return v ? String(v.text || '').trim() : '';
    } catch (e) { return ''; }
  }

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
    sel = { sp: new Set(), who: new Set(), refs: new Set(), idea: '', busy: false, bookDoc: false };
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

    /* 全书总纲（若勾选） */
    if (sel.bookDoc) {
      const bd = bookDocText(b);
      if (bd) blocks.push('【全书总纲·参考】（作者勾选了这一项）\n' + bd.slice(0, 6000));
    }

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

    /* ---- 爽点选择（事件型 / 人设型 分开两块） ---- */
    const spTitleRow = el('div', 'idea-sec-row');
    spTitleRow.appendChild(el('div', 'idea-sec-t', '爽点（可多选，两类可同时选）' + (sel.sp.size ? ' · 已选 ' + sel.sp.size : '')));
    const spMgr = el('button', 'mini', '管理爽点');
    spMgr.onclick = () => openSpManager();
    spTitleRow.appendChild(spMgr);
    wrap.appendChild(spTitleRow);

    /* 一组 chip */
    const chipBlock = (title, kind) => {
      const list = spByKind(kind);
      if (!list.length) return;
      const head = el('div', 'idea-kind-t');
      const picked = list.filter(x => sel.sp.has(x.n)).length;
      head.textContent = title + '（' + list.length + '）' + (picked ? ' · 已选 ' + picked : '');
      wrap.appendChild(head);
      const box = el('div', 'idea-chips');
      list.forEach(s => {
        const c = el('button', 'idea-chip' + (sel.sp.has(s.n) ? ' on' : ''));
        c.appendChild(el('span', '', s.n + ' ' + s.name));
        if (s.hint) c.appendChild(el('span', 'idea-chip-hint', s.hint));
        c.title = s.hint || '';
        c.onclick = () => {
          if (sel.sp.has(s.n)) sel.sp.delete(s.n); else sel.sp.add(s.n);
          render();
        };
        box.appendChild(c);
      });
      wrap.appendChild(box);
    };
    chipBlock('事件型爽点', 'event');
    chipBlock('人设型爽点', 'persona');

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
    if (written.length || bookDocText(b)) {
    wrap.appendChild(el('div', 'idea-sec-t', '参考哪些剧情（勾选）'));
    const refBox = el('div', 'idea-refs');
    /* 全书总纲 */
    {
      const bd = bookDocText(b);
      if (bd) {
        const lab = el('label', 'idea-ref-row idea-ref-book');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!sel.bookDoc;
        cb.onchange = () => {
          sel.bookDoc = cb.checked;
          render();
        };
        lab.appendChild(cb);
        lab.appendChild(el('span', '', '全书总纲 · ' + bd.length + ' 字'));
        refBox.appendChild(lab);
      }
    }
    /* 各格正文 */
    {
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
    }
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
    if (sel.sp.size || sel.who.size || sel.refs.size || (sel.idea || '').trim()) {
      const clr = el('button', 'mini', '清空选择');
      clr.onclick = () => {
        sel.sp.clear();
        sel.who.clear();
        sel.refs.clear();
        sel.idea = '';
        sel.bookDoc = false;
        render();
      };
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
    let work = spList().map(x => ({ n: x.n, name: x.name || '', hint: x.hint || '', kind: x.kind }));

    const host = el('div', 'mat-confirm-back');
    const card = el('div', 'mat-confirm-card sp-mgr-card');
    card.innerHTML =
      '<h2>爽点列表<button class="close">×</button></h2>'
      + '<div class="hint">编号、名称、说明都可以改。分两类：事件型（1-45）、人设型（101-150）。改完点「保存」。</div>'
      + '<div class="sp-mgr-list"></div>'
      + '<div class="sp-mgr-addrow">'
      + '<button class="mini sp-mgr-add" id="spMgrAddEvent">＋ 新增事件型</button>'
      + '<button class="mini sp-mgr-add" id="spMgrAddPersona">＋ 新增人设型</button>'
      + '</div>'
      + '<div class="sheet-acts">'
      + '<button class="ghost-btn" id="spMgrReset">恢复默认列表</button>'
      + '<button class="ghost-btn" id="spMgrCancel">取消</button>'
      + '<button class="primary-btn" id="spMgrSave">保存</button>'
      + '</div>';

    const listBox = card.querySelector('.sp-mgr-list');

    function paint() {
      listBox.innerHTML = '';
      ['event', 'persona'].forEach(kind => {
        const rows = work.filter(x => x.kind === kind);
        const head = el('div', 'sp-mgr-head', kind === 'event' ? '事件型爽点' : '人设型爽点');
        listBox.appendChild(head);
        rows.forEach(it => {
          const i = work.indexOf(it);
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
      });
    }

    paint();

    /* 新增：给一个不重复编号（事件型从 1 开始找最大，人设型从 101 开始） */
    const addItem = (kind) => {
      const nums = work.filter(x => x.kind === kind).map(x => Number(x.n) || 0);
      const base = kind === 'persona' ? 100 : 0;
      let nn = (kind === 'persona' ? 101 : 1);
      if (nums.length) nn = Math.max(...nums) + 1;
      work.push({ n: nn, name: '', hint: '', kind });
      paint();
      setTimeout(() => {
        listBox.scrollTop = listBox.scrollHeight;
        const all = listBox.querySelectorAll('.sp-mgr-in');
        const last = all[all.length - 2];
        if (last) last.focus();
      }, 60);
    };
    card.querySelector('#spMgrAddEvent').onclick = () => addItem('event');
    card.querySelector('#spMgrAddPersona').onclick = () => addItem('persona');

    card.querySelector('#spMgrReset').onclick = () => {
      work = SP_ALL_DEFAULT.map(x => ({ n: x.n, name: x.name, hint: x.hint, kind: x.kind }));
      paint();
    };

    card.querySelector('#spMgrCancel').onclick = () => host.remove();
    card.querySelector('#spMgrSave').onclick = () => {
      /* 清理空条，按编号排序 */
      const out = work
        .filter(x => (x.name || '').trim())
        .map(x => ({ n: Number(x.n) || 0, name: x.name.trim(), hint: (x.hint || '').trim(), kind: x.kind === 'persona' ? 'persona' : 'event' }))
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

  function ideaCard(b, it) {
    const card = el('div', 'idea-item' + (it.used ? ' used' : ''));

    const top = el('div', 'idea-item-top');
    const meta = [];
    if (it.sp && it.sp.length) meta.push(it.sp.map(n => { const s = spOf(n); return s ? n + ' ' + s.name : n; }).join(' · '));
    if (it.who && it.who.length) meta.push(it.who.join('、'));
    top.appendChild(el('span', 'idea-item-time', fmtTime(it.at)));
    if (meta.length) top.appendChild(el('span', 'idea-item-meta', meta.join(' ｜ ')));
    card.appendChild(top);

    if (it.idea) card.appendChild(el('div', 'idea-item-thought', '想法：' + it.idea));

    /* 常驻可编辑：像分节正文那样，点进去就改，自动保存 + 自动撑高（不滚动） */
    const ta = el('textarea', 'idea-item-text idea-live');
    ta.value = it.text || '';
    ta.placeholder = '直接点这里改，改动会自动保存';
    card.appendChild(ta);
    if (window.AUTOFIT) { try { AUTOFIT.attach(ta, { min: 60 }); } catch (e) {} }

    let timer = null;
    const save = () => {
      const v = ta.value;
      if (it.text === v) return;
      it.text = v;
      A.persist();
    };
    ta.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(save, 600);
    });
    ta.addEventListener('blur', () => { clearTimeout(timer); save(); });

    const ops = el('div', 'idea-item-ops');
    const useBtn = el('button', 'mini' + (it.used ? ' on' : ''), it.used ? '✓ 已用' : '标为已用');
    useBtn.onclick = () => { it.used = !it.used; A.persist(); render(); };
    ops.appendChild(useBtn);

    const copy = el('button', 'mini', '复制');
    copy.onclick = () => {
      try {
        const t = ta.value || '';
        if (window.BOOKUI && BOOKUI.copyText) BOOKUI.copyText(t);
        else navigator.clipboard && navigator.clipboard.writeText(t);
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
