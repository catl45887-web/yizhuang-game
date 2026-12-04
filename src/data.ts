// 规则、选项与文本。数值只是这出戏自己的尺子，不是史料尺寸。

export interface Costume1 {
  fabric: string; cut: string; wings: string; dye: string; fasten: string; stitch: string;
}
export interface Costume2 {
  sleeve: string; silk: string; tie: string; weight: string; turn: string;
}
export interface FoundClues { ch1: string[]; ch2: string[]; }
export interface ChapterProgress {
  started?: boolean; doing?: boolean; done?: boolean; grade?: string; best?: string;
  [key: string]: unknown;
}
export interface Synergy {
  id: string; name: string; desc: string; tier: string; chapter: number;
  bonus?: { doorMargin?: number; mark?: number; windowMs?: number; silkMargin?: number };
  [key: string]: unknown;
}
export interface Judge1Result {
  fit: boolean; door: boolean; turn: boolean; light: boolean;
  pull: number; span: number; swing: number; lightVal: number;
  doorLimit: number; mark: number; synergies: Synergy[];
}
export interface Params2 {
  radius: number; reach: number; mass: number; damp: number; margin: number;
  start: number; turnId: string; mark: number; synergies: Synergy[];
  windowBonus: number; silkMarginBonus: number;
}

export const OPTIONS = {
  // ── 第一关：一身官衣
  fabric: {
    brocade: {label: '厚缎', short: '缎', note: '沉，抬袖往下坠。', swatch: 'swatch/fabric_brocade.webp', stiff: 4, weight: 4, gloss: 2},
    twill: {label: '轻绫', short: '绫', note: '斜纹柔韧，走动有筋骨。', swatch: 'swatch/fabric_twill.webp', stiff: 2, weight: 2, gloss: 3},
    gauze: {label: '薄绢', short: '绢', note: '轻透随手，贴身处显褶。', swatch: 'swatch/fabric_gauze.webp', stiff: 1, weight: 1, gloss: 1},
  },
  cut: {
    mantle: {label: '阔身长袍', short: '阔身', note: '气派，衣身跟着手臂走。', swatch: 'swatch/cut_round.webp', bulk: 4, drape: 2},
    fitted: {label: '束腰袍', short: '束腰', note: '腰线收住，抬手牵得少。', swatch: 'swatch/cut_front.webp', bulk: 2, drape: 1},
    pleat: {label: '侧褶袍', short: '侧褶', note: '褶藏两侧，一抬便让开。', swatch: 'swatch/cut_pleat.webp', bulk: 1, drape: 1},
  },
  wings: {
    long: {label: '长翅', short: '长', note: '台口一眼认出，过门最险。', swatch: 'swatch/wings_long.webp', span: 96, mark: 3},
    mid: {label: '中翅', short: '中', note: '唱老生的常用尺寸。', swatch: 'swatch/wings_mid.webp', span: 72, mark: 2},
    short: {label: '短翅', short: '短', note: '收起一半威风，换一路顺当。', swatch: 'swatch/wings_short.webp', span: 50, mark: 1},
  },
  dye: {
    moon: {label: '月白', short: '月白', note: '冷白带青，灯下清。', swatch: 'swatch/dye_moon.webp', bright: 3},
    amber: {label: '琥珀', short: '琥珀', note: '薄暖，像陈年的蜜。', swatch: 'swatch/dye_amber.webp', bright: 2},
    indigo: {label: '石青', short: '石青', note: '沉得住，离灯就暗。', swatch: 'swatch/dye_indigo.webp', bright: 1},
  },
  fasten: {
    seam: {label: '肩缝固系', short: '肩系', note: '起势齐，回身拖住肩。', swatch: 'swatch/fasten_wrist.webp', slack: 3},
    waist: {label: '腰后收系', short: '腰系', note: '力收在腰，转得干净。', swatch: 'swatch/fasten_waist.webp', slack: 1},
    loop: {label: '活环连接', short: '活环', note: '活扣随人走，散场要检查。', swatch: 'swatch/fasten_ring.webp', slack: 0},
  },
  stitch: {
    dense: {label: '通身密绣', short: '密绣', note: '近看细密，远看糊成一片。', swatch: 'swatch/stitch_dense.webp', contrast: 3},
    cloud: {label: '云肩点绣', short: '点绣', note: '花只留肩头，衣身素着。', swatch: 'swatch/stitch_cloud.webp', contrast: 1},
    edge: {label: '沿边留白', short: '留白', note: '花脚收到边上，留一片空。', swatch: 'swatch/stitch_edge.webp', contrast: 0},
  },
  // ── 第二关：一身舞衣
  sleeve: {
    short: {label: '短水袖', short: '短袖', note: '利索，甩不出余韵。', swatch: 'swatch/sleeve_short.webp', reach: 1, mass: 0},
    mid: {label: '中水袖', short: '中袖', note: '一尺八，抬手刚过腕。', swatch: 'swatch/sleeve_mid.webp', reach: 2, mass: 1},
    long: {label: '长水袖', short: '长袖', note: '三尺，力道要送到指尖。', swatch: 'swatch/sleeve_long.webp', reach: 3, mass: 2},
  },
  silk: {
    one: {label: '一丈', short: '一丈', note: '绕身一周，收得回。', swatch: 'swatch/silk_short.webp', radius: 250, mark: 1},
    two: {label: '两丈', short: '二丈', note: '能过台口，要算步子。', swatch: 'swatch/silk_mid.webp', radius: 330, mark: 2},
    three: {label: '三丈', short: '三丈', note: '铺得满台，风一大就抢路。', swatch: 'swatch/silk_long.webp', radius: 410, mark: 3},
  },
  tie: {
    wrist: {label: '腕上系死', short: '腕系', note: '绸跟手走，最听话。', swatch: 'swatch/tie_wrist.webp', damp: 0, margin: 1},
    ring: {label: '指环活扣', short: '环扣', note: '可脱手，留一分从容。', swatch: 'swatch/tie_ring.webp', damp: 1, margin: 0},
    waist: {label: '腰后活结', short: '腰结', note: '借腰发力，回转更远。', swatch: 'swatch/tie_waist.webp', damp: 2, margin: -1},
  },
  weight: {
    light: {label: '轻纱', short: '轻', note: '飘得远，也飘得野。', swatch: 'swatch/weight_light.webp', weight: 1},
    mid: {label: '细布', short: '中', note: '垂得住，风里不慌。', swatch: 'swatch/weight_mid.webp', weight: 2},
    heavy: {label: '厚锦', short: '重', note: '压得住场，甩不出弧。', swatch: 'swatch/weight_heavy.webp', weight: 3},
  },
  turn: {
    front: {label: '正面起手', short: '正面', note: '对着台下，稳。', swatch: 'swatch/turn_front.webp', start: 0, dir: 1},
    left: {label: '向左回身', short: '左转', note: '先向台口，路长。', swatch: 'swatch/turn_left.webp', start: .22, dir: 1},
    right: {label: '向右回身', short: '右转', note: '先向花篮，要留神。', swatch: 'swatch/turn_right.webp', start: -.26, dir: 1},
  },
};

export const CH1_SLOTS = ['fabric', 'cut', 'wings', 'dye', 'fasten', 'stitch'];
export const CH2_SLOTS = ['sleeve', 'silk', 'tie', 'weight', 'turn'];

export const DEFAULT_CH1: Costume1 = {fabric: 'brocade', cut: 'mantle', wings: 'long', dye: 'moon', fasten: 'seam', stitch: 'dense'};
export const DEFAULT_CH2: Costume2 = {sleeve: 'short', silk: 'one', tie: 'waist', weight: 'heavy', turn: 'front'};

const o = (slot, id) => OPTIONS[slot][id];

// 工作台入口：热区贴着母图（1672×941）上的真实物什，逐个量过。
// card: 覆盖在案上的一张小样卡（用到 catalog / turn_beats 原图）。
export const SPOTS = {
  ch1: [
    {slot: 'fabric', label: '布样', hint: '架上三卷料', tag: 'in',
      at: [{x: .280, y: .040, w: .160, h: .130}, {x: .440, y: .035, w: .120, h: .125}, {x: .575, y: .035, w: .145, h: .135}]},
    {slot: 'cut', label: '纸样', hint: '案头三张版',
      at: [{x: .250, y: .180, w: .170, h: .170}, {x: .430, y: .180, w: .150, h: .170}, {x: .580, y: .180, w: .140, h: .170}]},
    {slot: 'wings', label: '帽翅', hint: '左边两顶幞头',
      at: [{x: .040, y: .380, w: .190, h: .110}, {x: .055, y: .510, w: .170, h: .110}]},
    {slot: 'dye', label: '配色', hint: '案角的色样册',
      at: [{x: .030, y: .800, w: .170, h: .110}], card: {file: 'prop/catalog.webp', ratio: 1.55}},
    {slot: 'fasten', label: '系法', hint: '案右三条绸带',
      at: [{x: .725, y: .380, w: .245, h: .140}, {x: .730, y: .535, w: .240, h: .125}, {x: .715, y: .660, w: .250, h: .160}]},
    {slot: 'stitch', label: '针脚', hint: '剪子与针插',
      at: [{x: .050, y: .660, w: .230, h: .140}]},
  ],
  ch2: [
    {slot: 'sleeve', label: '袖长', hint: '案头三张袖样',
      at: [{x: .275, y: .220, w: .155, h: .190}, {x: .440, y: .220, w: .145, h: .190}, {x: .595, y: .220, w: .150, h: .190}]},
    {slot: 'silk', label: '绸长', hint: '案右长绸',
      at: [{x: .730, y: .395, w: .235, h: .130}, {x: .730, y: .540, w: .225, h: .105}]},
    {slot: 'tie', label: '固定点', hint: '绸尾打的结',
      at: [{x: .730, y: .665, w: .245, h: .185}]},
    {slot: 'weight', label: '布料轻重', hint: '架上三卷料', tag: 'in',
      at: [{x: .280, y: .050, w: .150, h: .150}, {x: .435, y: .050, w: .145, h: .150}, {x: .595, y: .050, w: .155, h: .150}]},
    {slot: 'turn', label: '转身方向', hint: '案角的台口方位',
      at: [{x: .030, y: .800, w: .170, h: .110}], card: {file: 'prop/turn_stage_guide.webp', ratio: 1.55}},
  ],
};

// 一组热区的外接框（多个物什算一处入口）。
export function unionBox(list) {
  const x0 = Math.min(...list.map(r => r.x));
  const y0 = Math.min(...list.map(r => r.y));
  const x1 = Math.max(...list.map(r => r.x + r.w));
  const y1 = Math.max(...list.map(r => r.y + r.h));
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}

// 第一关：三处验，一处观 + 衣理词条协同。
export function judge1(c: Costume1, opts: {ruler?: boolean} = {}): Judge1Result {
  const f = o('fabric', c.fabric), cut = o('cut', c.cut), w = o('wings', c.wings);
  const fs = o('fasten', c.fasten), st = o('stitch', c.stitch), dy = o('dye', c.dye);
  const syn = matchSynergies(1, c);
  const doorBonus = syn.reduce((n, s) => n + (s.bonus?.doorMargin ?? 0), 0) + (opts.ruler ? 6 : 0);
  const pull = f.stiff + cut.bulk;                    // 抬臂牵力
  const span = 10 + w.span * .62 + cut.bulk * 1.4;    // 过门投影宽（寸）
  const swing = f.weight + fs.slack;                  // 回身拖带
  const light = st.contrast - dy.bright;              // 灯下花与衣的挤
  return {
    fit: pull <= 5,
    door: span <= 66 + doorBonus,
    turn: swing <= 5,
    light: light <= 0,
    pull, span, swing, lightVal: light,
    doorLimit: 66 + doorBonus,
    mark: w.mark + dy.bright + (f.gloss >= 3 ? 1 : 0) + syn.reduce((n, s) => n + (s.bonus?.mark ?? 0), 0),
    synergies: syn,
  };
}

// 第二关：把选择折成可玩的参数 + 衣理词条协同。
export function params2(c: Costume2): Params2 {
  const s = o('sleeve', c.sleeve), l = o('silk', c.silk), t = o('tie', c.tie);
  const w = o('weight', c.weight), tu = o('turn', c.turn);
  const syn = matchSynergies(2, c);
  return {
    radius: l.radius + (w.weight - 2) * 14,
    reach: s.reach,
    mass: w.weight + s.mass * .8,
    damp: t.damp,
    margin: t.margin,
    start: tu.start,
    turnId: c.turn,
    mark: l.mark + (w.weight === 2 ? 1 : 0) + syn.reduce((n, s) => n + (s.bonus?.mark ?? 0), 0),
    synergies: syn,
    windowBonus: syn.reduce((n, s) => n + (s.bonus?.windowMs ?? 0), 0),
    silkMarginBonus: syn.reduce((n, s) => n + (s.bonus?.silkMargin ?? 0), 0),
  };
}

// ------------------------------------------------------------------ 衣理词条（构筑协同系统）
export const SYNERGIES = [
  // 第一章：官衣六韵
  {
    id: 'flow_body', chapter: 1, name: '衣随身动', tier: 'gold',
    recipe: '轻绫 / 薄绢 + 侧褶袍 + 腰后收系',
    desc: '肩腰齐松，登台合鼓窗口放宽，回身如行云。',
    match: (c) => (c.fabric === 'twill' || c.fabric === 'gauze') && c.cut === 'pleat' && c.fasten === 'waist',
    bonus: {mark: 2, windowMs: 70, score: 22},
  },
  {
    id: 'lone_peak', chapter: 1, name: '灯下孤峰', tier: 'gold',
    recipe: '月白 + 云肩点绣 / 沿边留白',
    desc: '冷白托花，侧灯一打便层次分明，台口极显气度。',
    match: (c) => c.dye === 'moon' && (c.stitch === 'cloud' || c.stitch === 'edge'),
    bonus: {mark: 2, score: 18},
  },
  {
    id: 'narrow_miracle', chapter: 1, name: '惊鸿过门', tier: 'crimson',
    recipe: '长翅 + 侧褶袍 + 活环连接',
    desc: '【险招】敢留长翅威风！凭侧褶与活环借巧劲，过门余量+8寸，成则名动前门。',
    match: (c) => c.wings === 'long' && c.cut === 'pleat' && c.fasten === 'loop',
    bonus: {mark: 3, doorMargin: 8, score: 32, risk: true},
  },
  {
    id: 'amber_warmth', chapter: 1, name: '旧蜜暖灯', tier: 'jade',
    recipe: '琥珀 + 轻绫 + 云肩点绣',
    desc: '暖色斜纹吃住煤油灯，老生身段温润厚重。',
    match: (c) => c.dye === 'amber' && c.fabric === 'twill' && c.stitch === 'cloud',
    bonus: {mark: 1, windowMs: 40, score: 16},
  },
  {
    id: 'quick_release', chapter: 1, name: '活扣应机', tier: 'jade',
    recipe: '活环连接 + 束腰袍 / 侧褶袍',
    desc: '临场遇风掀帘时，活扣可自动卸力化解一次险情。',
    match: (c) => c.fasten === 'loop' && (c.cut === 'fitted' || c.cut === 'pleat'),
    bonus: {crisisSave: true, score: 15},
  },
  {
    id: 'heavy_armor', chapter: 1, name: '重甲压台', tier: 'crimson',
    recipe: '厚缎 + 长翅 + 沿边留白',
    desc: '【险招】重料压场、气派非凡，虽沉手却最受老戏迷追捧。',
    match: (c) => c.fabric === 'brocade' && c.wings === 'long' && c.stitch === 'edge',
    bonus: {mark: 2, score: 25, risk: true},
  },
  // 第二章：舞衣六韵
  {
    id: 'cloud_wind', chapter: 2, name: '云起风生', tier: 'gold',
    recipe: '两丈长绸 + 细布 + 指环活扣',
    desc: '垂坠与飘逸兼得，拖绸安全余量提升，登台合鼓更从容。',
    match: (c) => c.silk === 'two' && c.weight === 'mid' && c.tie === 'ring',
    bonus: {mark: 2, windowMs: 70, silkMargin: 0.012, score: 24},
  },
  {
    id: 'dragon_lamp', chapter: 2, name: '游龙绕灯', tier: 'crimson',
    recipe: '三丈长绸 + 轻纱 + 向左回身',
    desc: '【险招】满台飞雪般的长绸！极易扫灯，但若稳过便是惊世绝活。',
    match: (c) => c.silk === 'three' && c.weight === 'light' && c.turn === 'left',
    bonus: {mark: 3, score: 34, risk: true},
  },
  {
    id: 'long_echo', chapter: 2, name: '三尺留韵', tier: 'gold',
    recipe: '长水袖 + 两丈 / 三丈长绸',
    desc: '袖带绸走、绸续袖势，四拍连击喝彩倍增。',
    match: (c) => c.sleeve === 'long' && (c.silk === 'two' || c.silk === 'three'),
    bonus: {mark: 2, score: 20},
  },
  {
    id: 'steady_hand', chapter: 2, name: '听手如臂', tier: 'jade',
    recipe: '腕上系死 + 细布',
    desc: '绸随腕转最听话，临场花篮偏位时自动留出避让余地。',
    match: (c) => c.tie === 'wrist' && c.weight === 'mid',
    bonus: {crisisSave: true, silkMargin: 0.010, windowMs: 45, score: 16},
  },
  {
    id: 'swallow_skim', chapter: 2, name: '轻燕点水', tier: 'jade',
    recipe: '中水袖 + 轻纱 + 指环活扣',
    desc: '轻巧灵动，脱手收势毫不拖泥带水。',
    match: (c) => c.sleeve === 'mid' && c.weight === 'light' && c.tie === 'ring',
    bonus: {mark: 1, windowMs: 55, score: 18},
  },
  {
    id: 'waist_whirl', chapter: 2, name: '借腰旋风', tier: 'crimson',
    recipe: '腰后活结 + 向右回身',
    desc: '【险招】反身借腰甩向花篮一侧，险中藏奇，成则满堂惊呼。',
    match: (c) => c.tie === 'waist' && c.turn === 'right',
    bonus: {mark: 2, score: 26, risk: true},
  },
];

export function matchSynergies(chapter, costume) {
  return SYNERGIES.filter((s) => s.chapter === chapter && s.match(costume));
}

// ------------------------------------------------------------------ 探微辨症（后台/暗室前置推理）
export const INSPECT_SPOTS = {
  ch1: [
    {
      id: 'door_frame', label: '量一量窄门', at: {x: 1084, y: 450},
      who: '阿喜',
      text: '拿尺卡了一下：广和楼这道上场门实打实只有二尺七。普通长翅硬闯准挂帘，要么换短中翅，要么用侧褶配活环借巧劲侧过去。',
      note: '门幅二尺七：过宽必挂帘（短/中翅稳妥，长翅须借侧褶+活环）。',
      focus: {cx: 1084, cy: 460, zoom: 1.24},
    },
    {
      id: 'old_trunk', label: '摸一摸旧官衣', at: {x: 1410, y: 690},
      who: '周师傅',
      text: '你看这袖根都磨起毛边了——料子太厚太硬，又是阔身长袍，我一抬臂整件袍子往上揪，回身下摆还慢半拍。',
      note: '旧衣症结：厚缎+阔身锁死袖根；肩缝固系拖慢回身。',
      focus: {cx: 1320, cy: 610, zoom: 1.22},
    },
    {
      id: 'side_lamp', label: '瞧一瞧台口侧灯', at: {x: 340, y: 390},
      who: '阿喜',
      text: '后台侧灯是老煤油灯，光从斜里打过来。衣色太暗又通身密绣的话，台下看着准糊成一团，得亮色托花或者留白。',
      note: '侧灯暗沉：密绣配深色易发糊，宜用月白/点绣/留白。',
      focus: {cx: 520, cy: 430, zoom: 1.20},
    },
  ],
  ch2: [
    {
      id: 'dusk_scroll', label: '细看飞天画卷', at: {x: 420, y: 420},
      who: '来客',
      text: '这幅敦煌残卷上，飞天的飘带不是死垂着的——人先转，风后到。绸太短铺不满台口，太长又怕扫着台口灯。',
      note: '绸长关窍：一丈太局促，两丈居中，三丈极险但最具气势。',
      focus: {cx: 540, cy: 450, zoom: 1.20},
    },
    {
      id: 'dusk_silk', label: '拈一拈长绸旧结', at: {x: 1180, y: 580},
      who: '阿喜',
      text: '原先的绸尾死系在腰后，料子又重，一甩就抢路扫花篮。换细布或指环活扣，手腕带得住，收放才听话。',
      note: '系法与轻重：重锦甩不开，轻纱易飘野，细布/活扣最易控场。',
      focus: {cx: 1120, cy: 520, zoom: 1.22},
    },
  ],
};

// ------------------------------------------------------------------ 关键剧情态度抉择
export const CHOICES = {
  ch1: {
    prompt: '周师傅看着催场的伙计，压低声音问你：',
    options: [
      {
        id: 'steady', label: '「稳字当头，今晚绝不误场」',
        sub: '匠心求稳 · 多留一次返工工时',
        reply: {who: '周师傅', text: '好！听掌柜的，先保住头场不出错，再图台上的光彩。'},
        effect: {extraTries: 1, style: 'steady'},
      },
      {
        id: 'bold', label: '「既要过门，更要满堂喝彩」',
        sub: '险中求绝 · 登台合拍得分加成',
        reply: {who: '周师傅', text: '哈！有你祖父当年的胆气！那今晚咱爷俩就在台口亮一回绝活！'},
        effect: {scoreMult: 1.15, style: 'bold'},
      },
    ],
  },
  ch2: {
    prompt: '帘外风雪渐紧，来客轻声试探：',
    options: [
      {
        id: 'craft', label: '「只认衣理，不问客从何来」',
        sub: '守诺克制 · 排演鼓点窗口略宽',
        reply: {who: '来客', text: '西草市果然懂规矩。外头守旧派都等着看笑话，今晚这身衣裳，就托付给掌柜了。'},
        effect: {windowBonus: 40, style: 'craft'},
      },
      {
        id: 'innovate', label: '「旧规矩挡了身段，该破就破」',
        sub: '革新锐气 · 触发词条额外加分',
        reply: {who: '来客', text: '说得好！古装新戏本就要让衣裳跟着身子飞起来——咱们这就上案。'},
        effect: {synergyBonus: 10, style: 'innovate'},
      },
    ],
  },
};

// 匠人能听懂的反馈，不出现开发数值。
export const FEED1 = {
  fit: {ok: '袖口压在虎口上，正合适。', no: '袖根还紧，手抬不到眉。'},
  door: {ok: '侧身过门，翅尖离门框还有余量。', no: '帽翅过门太险，会挂住帘子。'},
  turn: {ok: '回身时下摆跟着收回来了。', no: '下摆回身慢了半拍。'},
  light: {ok: '灯从侧面来，花一层层退得开。', no: '灯下纹样和衣身挤在一起。'},
};

export const VERDICT1 = {
  fit: {label: '抬臂', ok: '手到眉，袖口不牵', no: '袖根牵住，抬不到眉'},
  door: {label: '侧过门', ok: '侧身过去，翅不碰帘', no: '翅尖撞门'},
  turn: {label: '小转身', ok: '下摆跟脚收住', no: '下摆慢半拍'},
  light: {label: '灯下站定', ok: '纹样退得开', no: '灯下花挤成一片'},
};

export const VERDICT2 = {
  shi: {label: '势', ok: '绸走得够满', no: '绸没铺开'},
  jing: {label: '净', ok: '绕开了花篮', no: '搭上了花篮'},
  xian: {label: '险', ok: '没擦到台口的灯', no: '差一点扫到灯'},
  drum: {label: '合鼓', ok: '松手正合鼓点', no: '松手早了半拍'},
};

export function grade(points, total = 100) {
  const r = points / total;
  if (r >= .9) return 'S';
  if (r >= .74) return 'A';
  if (r >= .5) return 'B';
  return 'C';
}

// ------------------------------------------------------------------ 章节
export const CHAPTERS = [
  {
    id: 'ch1', no: '第一章', title: '一单急帖',
    line: '周师傅的官衣卡在后台窄门口。',
    slots: CH1_SLOTS, clues: 2,
  },
  {
    id: 'ch2', no: '第二章', title: '一袭生风',
    line: '匿名客人要一条能在云里走的绸。',
    slots: CH2_SLOTS, clues: 2,
  },
  {
    id: 'ch3', no: '第三章', title: '百戏急单',
    line: '岁末封箱前，西草市百戏来投。接单、改衣、登台、置办行头——看看你的衣庄能撑几日。',
    slots: CH1_SLOTS, clues: 0, endless: true,
  },
];

// ------------------------------------------------------------------ 文本
export const TEXT = {
  title: {
    name: '衣庄：西草市',
    sub: '1917年冬 · 北京前门西草市',
  },
  ch1: {
    head: '第一章 · 一单急帖',
    enter: [
      {who: '阿喜', text: '掌柜的，周师傅又卡在后台门口了。帽翅太长，袖子一抬也不利索。'},
      {who: '周师傅', text: '今晚是头场，来不及重做。你看看怎么改，既要过得了门，也别丢了台上的样子。'},
      {who: '阿喜', text: '单子在这儿。咱们先量门，再动衣服。'},
    ],
    order: {
      title: '急帖',
      lines: ['戏班　周师傅', '《天官赐福》　宋官行头', '戌时开锣　后台窄门二尺七'],
      foot: '衣料自备，针脚照旧。误场包赔。',
    },
    bench: {
      title: '改衣',
      hint: '案上六处：布、纸样、帽翅、配色、系法、针脚。点一处，换一样。',
      primary: '请周师傅试身',
    },
    tests: [
      {key: 'fit', label: '抬臂', who: '周师傅', pose: 'raise',
        ok: '手到眉了，袖口不揪。', no: '袖根还是压手，再收一点。'},
      {key: 'door', label: '侧过门', who: '阿喜', pose: 'side',
        ok: '过去了，翅没碰到帘子。', no: '帽翅碰帘了，换短一档试试。'},
      {key: 'turn', label: '小转身', who: '周师傅', pose: 'turn',
        ok: '这回跟得上，下摆自己回来了。', no: '下摆慢了一拍，把系法改在腰后。'},
      {key: 'light', label: '灯下站定', who: '阿喜', pose: 'stand',
        ok: '灯从侧面来，花一层层退得开。', no: '灯下纹样和衣身挤成一片，换个绣法。'},
    ],
    show: {
      title: '送他登台',
      beats: ['从右侧入台', '抬臂亮相', '侧身回转', '袍摆归位', '定格'],
    },
    result: {
      best: {title: '过门', body: '官衣交回戏班。周师傅上台时，帽翅在灯下先亮了一下。'},
      normal: {title: '过门', body: '总算是过去了。台下没看出这身官衣是赶出来的。'},
      bad: {title: '误场', body: '帘子挂住了帽翅，人在门口多停了两息。台下有人笑。'},
    },
  },
  ch2: {
    head: '第二章 · 一袭生风',
    enter: [
      {who: '来客', voice: '来客:掌柜的，我家先生今晚试演新戏，嘱我带画卷和白绸来。一回身，绸尾总慢半拍，还会扫到右边的花篮，劳烦把长度和固定点调一下。', text: '掌柜的，我家先生今晚试演新戏，嘱我带画卷和白绸来。一回身，绸尾总慢半拍，还会扫到右边的花篮，劳烦把长度和固定点调一下。'},
      {who: '阿喜', voice: '阿喜:原来是替名角递的无名急帖。先在案上试一遍，再去台口看轨迹。', text: '原来是替名角递的无名急帖。先在案上试一遍，再去台口看轨迹。'},
    ],
    order: {
      title: '无名急帖',
      lines: ['《天女散花》　试演', '长绸一副　水袖一副', '台口右首有花篮，绕不过去'],
      foot: '绸要过台口，不许扫灯。',
    },
    bench: {
      title: '改舞衣',
      hint: '袖长、绸长、固定点、布料轻重、转身方向。定好再上台看。',
      primary: '去台口看她走一遍',
    },
    rehearse: {
      hint: '拖住光点，替她写一条回身的路。听鼓松手。',
      drum: '听鼓。鼓一收，松手。',
      retry: '再走一遍',
      go: '就这样上台',
      back: '回案上',
    },
    show: {title: '上台', beats: ['抬袖', '回身', '绸起', '收势']},
    result: {
      best: {title: '一袭生风', body: '绸先到，人后到。它绕开花篮，从灯下过去。'},
      normal: {title: '稳稳落地', body: '走完了，路子稳，只是没有那一口气。'},
      bad: {title: '出险', body: '绸缠住花篮，鼓点骤停。台上静了一息。'},
    },
  },
  newspaper: {
    head: '京华日报',
    legend: {head: '满堂喝彩！西草市一剪定乾坤', body: '新排古装戏《天女散花》昨夜首演惊艳四座，长绸凌风绕灯而过，满场叫好不绝。闻其行头乃前门西草市衣庄急改，京城梨园一时竞相传颂。'},
    best: {head: '长绸如云，满堂喝彩', body: '新排古装戏《天女散花》昨夜首演，长绸过处，灯影随之。台下连呼再唱。'},
    normal: {head: '新式古装初试舞台', body: '新排古装戏昨夜试演，衣饰一新，观者议论纷纷，谓古装戏另开一路。'},
    bad: {head: '新衣出险，幸未误戏', body: '新排古装戏昨夜首演，绸带偶缠花篮，鼓点一停即续，未误全出。'},
    cut: '剪下存查',
    reveal: '擦净照片',
    caption: '梅兰芳　新排古装戏《天女散花》',
  },
  archiveTitle: '衣理档案',
};

// 彩蛋：藏在场景里，点中只提醒，并立即改玩法。
export const CLUES = {
  ch1: [
    {
      id: 'ruler', label: '旧木尺', scene: 'shop', at: {x: 340, y: 650}, r: 54,
      title: '旧木尺的缺口',
      body: '尺头缺了一角，是祖父量门框时磕的。他常说：量衣先量门。',
      tags: [{k: '史实', v: '传统裁衣以门幅、身长为先，尺是匠人的随身物。'}, {k: '推断', v: '窄门的余量应当先于花纹考虑。'}],
      effect: '过门时多出一条门幅余量线。',
    },
    {
      id: 'playbill', label: '帘后戏单', scene: 'shop', at: {x: 1320, y: 310}, r: 60,
      title: '帘后折角戏单',
      body: '一张旧戏单折了两折塞在帘后。背面有人用炭笔写：衣要跟着人走，不要人跟着衣走。',
      tags: [{k: '史实', v: '清末民初戏班确有以戏单夹带场记的习惯。'}, {k: '虚构', v: '此单为游戏所作。'}],
      effect: '给你一次免费返工。',
    },
  ],
  ch2: [
    {
      id: 'fragment', label: '黑飞天残片', scene: 'dusk', at: {x: 380, y: 340}, r: 58,
      title: '黑飞天残片',
      body: '布样背面压着一角旧画：黑底上一条白绸，绕了三折。',
      tags: [{k: '史实', v: '敦煌壁画中的飞天多以身姿与飘带指示风向。'}, {k: '推断', v: '残片仅作姿态与飘带研究的参照。'}],
      effect: '排演时多一条更轻的外轨。',
    },
    {
      id: 'knot', label: '旧绸结', scene: 'stage', at: {x: 1280, y: 640}, r: 58,
      title: '旧绸结',
      body: '花篮底下压着一枚旧结，打的回针，二十年没散。',
      tags: [{k: '推断', v: '长绸的固定点决定它听不听话。'}],
      effect: '外轨多出一点安全余量。',
    },
  ],
};

// 档案卡：结算时收入衣谱，标清史实 / 推断 / 戏说。
export const CARDS = [
  {
    id: 'hat', title: '展角幞头', kind: 'ch1',
    image: 'prop/hat_plate.webp', fit: 'plate',
    hint: '头一关过手即录',
    facts: '宋代官员的幞头两侧有展角，长度随身份与场合变化；戏曲沿用并夸张，为的是台口一眼认出角色。',
    guess: '游戏把「翅宽」折成一个可测的数，用两尺七的门去卡它。',
    fiction: '具体尺寸与《天官赐福》的这身行头均为虚构。',
  },
  {
    id: 'silk', title: '长绸与回身', kind: 'ch2',
    image: 'stage4/beat3.webp',
    hint: '第二关演出后录',
    facts: '戏曲的水袖与长绸靠手腕与肩背的次序发力；绸尾总比人慢半拍，这半拍就是「余韵」。',
    guess: '游戏用三条不同延迟的轨迹表示身、袖、绸。',
    fiction: '四拍编舞与鼓点位置为游戏设计。',
  },
  {
    id: 'met', title: '大都会藏戏衣', kind: 'archive',
    image: 'prop/robe_met.webp',
    hint: '灯下不生挤时录',
    facts: '一件十九世纪戏衣，绣凤与花，袖口接彩条。大都会艺术博物馆藏，公版。',
    guess: '「衣随人走」的做工，在实物上看得见：袖根留量，摆角收针。',
    fiction: '游戏中的衣样不复制此件。',
    source: '美国大都会艺术博物馆 · 公版藏品',
  },
];
