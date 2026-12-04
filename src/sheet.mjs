// 纸面：急帖、结算、衣谱、暂停、终局报纸。
import {el, qs, reducedMotion} from './util';
import {CARDS, TEXT, SYNERGIES} from './data';
import {manifest} from './assets';

const asset = p => new URL('../assets/' + p, import.meta.url).href;
const sheet = () => qs('#sheet');

let sheetCleanup = null;

function runCleanup() {
  if (sheetCleanup) {
    sheetCleanup();
    sheetCleanup = null;
  }
}

function mount(node, extraClass = '') {
  runCleanup();
  const host = sheet();
  host.classList.remove('endpaper', 'is-order');
  if (extraClass) host.classList.add(extraClass);
  host.innerHTML = '';
  host.append(node);
  host.hidden = false;
  requestAnimationFrame(() => host.classList.add('on'));
  return host;
}

export function closeSheet() {
  runCleanup();
  const host = sheet();
  host.classList.remove('on', 'endpaper', 'is-order');
  host.hidden = true;
  host.innerHTML = '';
}

// ------------------------------------------------------------------ 急帖
const ORDER_META = {
  1: {
    heading: '戏班来单',
    code: '西草市 · 壹号单',
    vEra: '民国六年 · 丁巳冬月 · 西草市衣庄',
    tags: ['来客', '行头', '关窍'],
  },
  2: {
    heading: '无名戏单',
    code: '西草市 · 贰号单',
    vEra: '民国六年 · 丁巳冬月 · 黄昏来单',
    tags: ['剧目', '件数', '关窍'],
  },
};

function formatOrderLine(raw) {
  // 把全角空格分隔的两段整理为居中间隔点，保留原文一字不改
  const parts = String(raw).split(/\u3000+/).map(s => s.trim()).filter(Boolean);
  if (parts.length <= 1) return [el('span', {class: 'ol-main', text: raw})];
  const nodes = [];
  parts.forEach((p, idx) => {
    if (idx > 0) nodes.push(el('span', {class: 'ol-sep', text: '·', 'aria-hidden': 'true'}));
    nodes.push(el('span', {class: idx === parts.length - 1 ? 'ol-emph' : 'ol-main', text: p}));
  });
  return nodes;
}

export function showOrder({data, onAccept, dayLabel, chapter}) {
  const chNum = chapter ?? (data.title?.includes('无名') ? 2 : 1);
  const meta = ORDER_META[chNum] ?? ORDER_META[1];

  let accepted = false;
  let acceptTimer;
  const finishAccept = () => {
    closeSheet();
    onAccept?.();
  };
  const accept = () => {
    if (accepted) return;
    accepted = true;
    if (reducedMotion()) {
      finishAccept();
      return;
    }
    acceptBtn.classList.add('is-order-accepted');
    acceptTimer = window.setTimeout(finishAccept, 180);
  };

  // 左侧实体折叠急帖 + 铜镇纸（压在暗调案面上，保留视觉焦点）
  const prop = el('div', {class: 'order-prop', 'aria-hidden': 'true'},
    el('div', {class: 'order-prop-glow'}),
    el('img', {class: 'order-book', src: asset(manifest.props.order.file), alt: '急帖'}),
  );

  // 右侧暗墨鎏金戏单正文（无边框贴纸感，纯东方排版呼吸感）
  const rows = el('ul', {class: 'order-rows'});
  data.lines.forEach((line, i) => {
    const isKey = i === data.lines.length - 1;
    const li = el('li', {
      class: `order-row${isKey ? ' is-key' : ''}`,
      style: `--i: ${i}`,
    },
      el('span', {class: 'ol-tag', text: meta.tags[i] ?? '记'}),
      el('div', {class: 'ol-val'}, ...formatOrderLine(line)),
    );
    rows.append(li);
  });

  // 纤细古金菱钻渐隐饰线（CSS 渲染，杜绝零高 SVG 渐变不显问题）
  const divider = el('div', {class: 'order-divider', 'aria-hidden': 'true'},
    el('span', {class: 'od-diamond'}),
    el('span', {class: 'od-line'}),
  );

  // 右侧暗漆丝绸质感戏单卡（不重复出现「急」字）
  const slip = el('div', {class: 'order-slip'},
    el('div', {class: 'order-slip-glow', 'aria-hidden': 'true'}),
    el('div', {class: 'order-slip-inner'},
      el('div', {class: 'order-meta-bar'},
        el('p', {class: 'sheet-kicker', text: dayLabel ?? '柜台上的第一张'}),
        el('span', {class: 'order-code', text: meta.code}),
      ),
      el('div', {class: 'order-head'},
        el('h2', {text: meta.heading}),
        divider,
      ),
      rows,
      el('div', {class: 'order-bottom'},
        el('p', {class: 'order-foot'},
          el('span', {class: 'foot-mark', text: '◇', 'aria-hidden': 'true'}),
          el('span', {class: 'foot-text', text: data.foot}),
        ),
        el('p', {class: 'order-sign', text: '衣庄 收'}),
      ),
    ),
  );

  const acceptBtn = el('button', {
    class: 'btn primary order-cta',
    type: 'button',
    onclick: accept,
  },
    el('span', {class: 'cta-text', text: '收下此单'}),
    el('span', {class: 'order-cta-stub', 'aria-hidden': 'true'},
      el('span', {class: 'order-cta-stamp'}, el('span', {text: '收帖'})),
    ),
  );

  const card = el('div', {class: 'sheet-card order'},
    el('div', {class: 'order-frame', 'aria-hidden': 'true'}),
    el('div', {class: 'order-v-era', text: meta.vEra, 'aria-hidden': 'true'}),
    el('div', {class: 'order-stage'},
      el('div', {class: 'order-flex'}, prop, slip),
      el('div', {class: 'sheet-actions'},
        el('span', {class: 'order-kbd', text: '细看关窍，再动剪尺'}),
        acceptBtn,
      ),
    ),
  );

  mount(card, 'is-order');

  const onKey = (e) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      accept();
    }
  };
  window.addEventListener('keydown', onKey);
  sheetCleanup = () => {
    window.removeEventListener('keydown', onKey);
    clearTimeout(acceptTimer);
  };
}

// ------------------------------------------------------------------ 结算
export function showResult(args) {
  const {seal, title, body, grade, rows, clueCount, clueTotal, synergies = [], rhythmText = '', onNext, nextLabel, archive} = args;
  const stamp = el('div', {class: 'big-seal', text: seal});
  const list = el('ul', {class: 'verdicts'});
  for (const r of rows) {
    list.append(el('li', {class: r.ok ? 'ok' : 'no'},
      el('b', {text: r.label}),
      el('span', {text: r.text}),
      el('i', {class: 'mark', text: r.ok ? '合' : '未'})));
  }

  let synStrip = null;
  if (synergies.length || rhythmText) {
    synStrip = el('div', {class: 'result-syns'});
    for (const s of synergies) {
      synStrip.append(el('span', {class: `syn-badge tier-${s.tier}`, title: s.desc},
        el('i', {text: s.tier === 'crimson' ? '险' : '韵'}),
        el('b', {text: s.name}),
      ));
    }
    if (rhythmText) synStrip.append(el('span', {class: 'result-rhythm', text: rhythmText}));
  }

  const card = el('div', {class: 'sheet-card result'},
    el('div', {class: 'result-head'},
      stamp,
      el('div', {class: 'result-title'},
        el('p', {class: 'sheet-kicker', text: '这一单，到此为止'}),
        el('h2', {text: title}),
        el('p', {class: 'result-body', text: body})),
      el('div', {class: `grade-seal${grade === 'S+' ? ' is-legend' : ''}`, title: `评级 ${grade}`},
        el('em', {text: grade}), el('small', {text: grade === 'S+' ? '满堂' : '等' }))),
    synStrip,
    list,
    el('div', {class: 'sheet-actions'},
      el('p', {class: 'clue-count', text: `旧物拾遗 ${clueCount} / ${clueTotal}`}),
      el('button', {
        class: 'btn ghost',
        text: '翻开衣谱',
        onclick: () => { closeSheet(); archive?.(() => showResult(args)); },
      }),
      el('button', {class: 'btn primary', onclick: () => { closeSheet(); onNext?.(); }, text: nextLabel ?? '收工'})),
  );
  mount(card);
}

export function showArchive({found, cards, clues, synergies = [], onClose}) {
  const foundIds = Array.isArray(found) ? found : [...(found?.ch1 ?? []), ...(found?.ch2 ?? [])];
  const body = el('div', {class: 'archive-body'});
  const tabs = el('div', {class: 'tabs'});
  const views = {
    衣: () => {
      const wrap = el('div', {class: 'card-grid'});
      for (const c of CARDS) {
        const got = cards.includes(c.id);
        const item = el('article', {class: 'lore' + (got ? '' : ' locked')});
        if (got) {
          item.append(el('img', {src: asset(c.image), alt: c.title, class: c.fit === 'contain' ? 'contain' : c.fit === 'plate' ? 'plate' : ''}));
          item.append(el('h3', {text: c.title}));
          item.append(el('p', {class: 'fact', html: `<i>史</i>${c.facts}`}));
          item.append(el('p', {class: 'guess', html: `<i>推</i>${c.guess}`}));
          item.append(el('p', {class: 'fic', html: `<i>戏</i>${c.fiction}`}));
          if (c.source) item.append(el('small', {text: c.source}));
        } else {
          item.append(el('div', {class: 'locked-mark', text: '未录'}));
          item.append(el('p', {class: 'locked-hint', text: c.hint ?? '另寻一处'}));
        }
        wrap.append(item);
      }
      return wrap;
    },
    理: () => {
      const wrap = el('div', {class: 'syn-grid'});
      wrap.append(el('p', {class: 'syn-count', text: `已悟衣理词条 · ${synergies.length} / ${SYNERGIES.length}（在裁衣案尝试不同搭配即可点亮）`}));
      const grid = el('div', {class: 'syn-list'});
      for (const s of SYNERGIES) {
        const got = synergies.includes(s.id);
        const card = el('article', {class: `syn-card tier-${s.tier}${got ? '' : ' locked'}`});
        if (got) {
          card.append(
            el('div', {class: 'sc-head'},
              el('span', {class: 'sc-ch', text: s.chapter === 1 ? '官衣' : '舞衣'}),
              el('h3', {text: s.name}),
            ),
            el('p', {class: 'sc-recipe', text: s.recipe}),
            el('p', {class: 'sc-desc', text: s.desc}),
          );
        } else {
          card.append(
            el('div', {class: 'sc-head'},
              el('span', {class: 'sc-ch', text: s.chapter === 1 ? '官衣' : '舞衣'}),
              el('h3', {text: '未悟 · 秘理'}),
            ),
            el('p', {class: 'sc-desc', text: s.chapter === 1 ? '试配第一章布料、纸样、系法或帽翅。' : '试配第二章袖长、绸长、固定点与轻重。'}),
          );
        }
        grid.append(card);
      }
      wrap.append(grid);
      return wrap;
    },
    记: () => {
      const wrap = el('div', {class: 'note-list'});
      const all = [...(clues.ch1 ?? []), ...(clues.ch2 ?? [])];
      const got = all.filter(c => foundIds.includes(c.id));
      if (!got.length) wrap.append(el('p', {class: 'empty', text: '还没有找到什么。案上、帘后、布样背面，都值得看一眼。'}));
      for (const c of got) {
        const art = el('article', {class: 'note'});
        art.append(el('h3', {text: c.title}), el('p', {text: c.body}));
        for (const t of c.tags) art.append(el('p', {class: 'tag', html: `<i>${t.k}</i>${t.v}`}));
        art.append(el('p', {class: 'effect', text: c.effect}));
        wrap.append(art);
      }
      return wrap;
    },
    序: () => el('div', {class: 'note-list'}, el('p', {class: 'empty', text:
      '一九一七年冬，北京前门西草市。头两张急单，一张要过窄门，一张要过台口；开张之后，前门百戏急单更是接踵而至。\n\n衣是给身子让路的——这句话祖父说过，如今你才算真正听懂。'})),
  };
  const bodyHost = el('div', {class: 'archive-tab'});
  Object.keys(views).forEach((key, i) => {
    const b = el('button', {class: i === 0 ? 'on' : '', text: key});
    b.onclick = () => {
      tabs.querySelectorAll('button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      bodyHost.innerHTML = '';
      bodyHost.append(views[key]());
    };
    tabs.append(b);
  });
  bodyHost.append(views['衣']());
  body.append(tabs, bodyHost);

  const card = el('div', {class: 'sheet-card archive'},
    el('p', {class: 'sheet-kicker', text: '衣谱 · 随身账册'}),
    body,
    el('div', {class: 'sheet-actions'}, el('button', {class: 'btn primary', onclick: () => { closeSheet(); onClose?.(); }, text: '合上'})),
  );
  mount(card);
}

// ------------------------------------------------------------------ 暂停
export function showPause({sound = true, onToggleSound, onResume, onBack, backLabel, onRestart, onArchive}) {
  const soundBtn = el('button', {
    class: 'btn line',
    text: `声音 · ${sound ? '开' : '关'}`,
    onclick: () => { onToggleSound?.(); closeSheet(); showPause({sound: !sound, onToggleSound, onResume, onBack, backLabel, onRestart, onArchive}); },
  });
  const card = el('div', {class: 'sheet-card pause'},
    el('p', {class: 'sheet-kicker', text: '歇一歇'}),
    el('h2', {text: '锣还在等'}),
    el('div', {class: 'pause-actions'},
      el('button', {class: 'btn primary', text: '继续', onclick: () => { closeSheet(); onResume?.(); }}),
      el('button', {class: 'btn line', text: backLabel ?? '返回戏目', onclick: () => { closeSheet(); onBack?.(); }}),
      onRestart ? el('button', {class: 'btn line', text: '从卷首重来', onclick: () => { closeSheet(); onRestart?.(); }}) : null,
      onArchive ? el('button', {class: 'btn line', text: '翻开衣谱', onclick: () => { closeSheet(); onArchive?.(); }}) : null,
      soundBtn),
  );
  mount(card);
}

// ------------------------------------------------------------------ 终局报纸（整版）
export function showEnding(args) {
  const {headline, lead, date, grade, photo, onReveal, onArchive, onNext, onEndless} = args;
  const host = sheet();
  host.classList.add('endpaper');

  const frame = el('div', {class: 'news-photo'});
  frame.append(el('img', {src: photo ?? asset('stage4/beat2.webp'), alt: '天女散花 剧照'}));
  const veil = el('div', {class: 'veil'}, el('span', {text: TEXT.newspaper.reveal}));
  frame.append(veil);
  const caption = el('p', {class: 'news-caption', text: TEXT.newspaper.caption});

  let revealed = false;
  veil.onclick = () => {
    if (revealed) return;
    revealed = true;
    frame.classList.add('revealed');
    caption.classList.add('on');
    onReveal?.();
  };

  const page = el('div', {class: 'news-page'},
    el('img', {class: 'news-sheet', src: asset(manifest.newspaper.file), alt: '京华日报'}),
    el('div', {class: 'news-block'},
      el('p', {class: 'news-kicker', text: '本埠消息'}),
      el('h2', {class: 'news-headline', text: headline}),
      el('div', {class: 'news-rule'}),
      el('p', {class: 'news-lead', text: lead}),
      el('p', {class: 'news-byline', text: '本报访员　记'})),
    frame, caption,
  );

  const tools = el('div', {class: 'news-tools'},
    el('button', {class: 'btn ghost', type: 'button', text: '衣理档案', onclick: () => onArchive?.()}),
    el('button', {class: 'btn', type: 'button', text: '返回戏目', onclick: () => { closeSheet(); onNext?.(); }}),
    onEndless
      ? el('button', {class: 'btn ghost', type: 'button', text: '开启无尽模式', onclick: () => { closeSheet(); onEndless(); }})
      : null,
    el('p', {class: 'fine', text: `${date}　·　评级 ${grade}　·　戏中情节为创作，不作史料依据`}),
  );

  host.innerHTML = '';
  host.append(page, tools);
  host.hidden = false;
  requestAnimationFrame(() => host.classList.add('on'));
}
