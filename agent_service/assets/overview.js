let demo = {
  demo: true,
  name: '—',
  evidence: []
};
let imports = [],
  saved = [],
  docs = [],
  active = [],
  skipped = 0,
  offline = false,
  en = false,
  readError = false;
const tr = (a, b) => en ? b : a;
function valid(d) {
  return d && typeof d === 'object' && Array.isArray(d.evidence) && d.evidence.length && d.evidence.every(x => typeof x?.id === 'string' && typeof x?.text === 'string' && Array.isArray(x.analysis) && x.analysis.every(y => y && typeof y.task === 'string' && (!y.result || ['entities', 'triples'].every(k => !y.result[k] || Array.isArray(y.result[k]) && y.result[k].every(v => v && typeof v === 'object')))));
}
function key(d) {
  return d.evidence.map(x => x.text).join(' ').trim().replace(/\s+/g, ' ');
}
let sequence = 0;
async function loadHistory(items) {
  const version = ++sequence,
    reports = [];
  source.textContent = tr('正在读取历史报告…', 'Loading saved reports…');
  let excluded = 0,
    failed = !items;
  const read = async id => {
    const response = await fetch('/downloads/' + id + '/json', {
      cache: 'no-store'
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    return result.snapshot || result;
  };
  for (const item of items || []) {
    if (version !== sequence) return;
    try {
      if (!/^[a-f0-9]{64}$/.test(item.key)) throw Error();
      const d = await read(item.key);
      if (valid(d) && !simulated(d)) reports.push({
        ...d,
        name: item.name
      });else excluded++;
    } catch {
      failed = true;
    }
  }
  if (!reports.length && !demo.evidence.length) {
    try {
      demo = await read('demo');
    } catch {
      failed = true;
    }
  }
  if (version !== sequence) return;
  saved = reports;
  skipped = excluded;
  readError = failed;
  combine();
}
function simulated(d) {
  return d.demo || d.evidence.some(x => x.analysis.some(y => y.mode === 'mock'));
}
// Deduplicate normalized source text and retain the last imported snapshot.
function combine() {
  let prev = scope.selectedIndex > 0 ? docs[scope.selectedIndex - 1] : null;
  docs = [...new Map([...saved, ...imports].filter(valid).map(d => [key(d), d])).values()];
  offline = !docs.length;
  if (offline && demo.evidence.length) docs = [demo];
  scope.replaceChildren(new Option(tr('全部文档', 'All reports')), ...docs.map((d, i) => new Option('D' + (i + 1) + ' · ' + d.name)));
  scope.selectedIndex = prev ? docs.findIndex(d => key(d) === key(prev)) + 1 : 0;
  scope.onchange = aggregate;
  aggregate();
}
// Scope evidence IDs to a single document before folding repeated triples.
function showMethod(){
  popup(tr('统计口径','Methodology'),tr(
    '按原文去重，实体按原名合并。相同的主体、关系和客体合并为一条关系。每段只计首个有效情绪标签。D 表示文档，S 表示原文片段。',
    'Reports are deduplicated by source text. Names and relationship triples use exact matches. Each passage contributes its first valid sentiment. D identifies a document and S a passage.'));
}
function aggregate() {
  active = scope.selectedIndex > 0 ? [docs[scope.selectedIndex - 1]] : docs;
  loadReport({
    evidence: active.flatMap(d => d.evidence.map(x => ({
      ...x,
      doc: d,
      id: 'D' + (docs.indexOf(d) + 1) + '·' + x.id
    })))
  });
  source.innerHTML = '<span class="pill">' + (!docs.length ? tr('暂无记录', 'No reports') : offline ? tr('模拟示例', 'Demo data') : tr('本地汇总', 'Local reports')) + '</span>' + (skipped ? ' · ' + skipped + tr(' 篇模拟或旧记录已排除', ' mock or legacy reports excluded') : '') + (readError ? tr(' · 历史读取失败', ' · History unavailable') : '');
  info.innerHTML = '<button class="link" onclick="showMethod()">'+tr('统计口径','Methodology')+'</button>'+
    (imports.length ? tr('仅本页有效','This tab only')+' <button class="link" onclick="imports=[];combine()">'+tr('清除导入','Clear imports')+'</button>' : '');
  bar.innerHTML = active.map(d => '<button class="link" onclick="brief(' + docs.indexOf(d) + ')">D' + (docs.indexOf(d) + 1) + ' · ' + esc(d.name) + ' ↗</button>').join('');
}
function showBrief() {
  if (active.length === 1) return brief(docs.indexOf(active[0]));
  popup(tr('文档与简报', 'Research briefs'), bar.innerHTML);
}
function brief(i) {
  let d = docs[i];
  popup(d.heading || d.name, (Array.isArray(d.sections) ? d.sections : []).filter(Array.isArray).map(([h, t]) => '<article><b>' + esc(h) + '</b><p>' + esc(t).replace(/\[(S\d+)\]/g, (v, id) => {
    let j = data.findIndex(x => x.id === 'D' + (i + 1) + '·' + id);
    return j < 0 ? v : '<button class="link" onclick="one(' + j + ')">' + id + '</button>';
  }) + '</p></article>').join('') || tr('没有结构化简报', 'No structured brief'));
}
let data,
  entities,
  edges,
  page = 0;
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  moods = ['positive', 'neutral', 'negative'],
  names = ['正面', '中性', '负面'],
  colors = ['#0aa79a', '#6098ed', '#ed6379'],
  rel = s => ({
    founded_by: tr('创始人', 'Founder'),
    headquarters_location: tr('总部所在地', 'Headquarters'),
    subsidiary: tr('子公司', 'Subsidiary')
  })[s] || s;
function popup(t, s) {
  titleBox.textContent = t;
  details.innerHTML = s;
  modal.showModal();
  modal.scrollTop = 0;
}
function showRows(t, a) {
  popup(t, a.map(x => '<article><span class="pill">' + esc(x.id) + '</span>' + esc(x.doc.name) + ' · ' + esc(x.source) + '<p>' + esc(x.text) + '</p>' + esc(names[moods.indexOf(x.m)] || tr('未分类', 'Unclassified')) + ' · ' + esc(x.e.join(' / ') || '未提取主体') + x.r.map(z => '<div>' + esc([z.head, rel(z.relation), z.tail].join(' → ')) + '</div>').join('') + '</article>').join('') || tr('暂无相关证据', 'No evidence'));
}
function one(i) {
  showRows(data[i].name || tr('原文证据', 'Source evidence'), [data[i]]);
}
function listEntities() {
  popup(tr('主体追踪 · 涉及文档', 'Entities · Report count'), entities.map((e, i) => '<button class="row" style="width:100%" onclick="entity(' + i + ')">' + esc(e) + '<b>' + new Set(data.filter(x => x.e.includes(e)).map(x => x.doc)).size + ' ↗</b></button>').join('') || tr('暂无主体', 'No entities'));
}
function entity(i) {
  showRows(entities[i], data.filter(x => x.e.includes(entities[i])));
}
function edge(i) {
  let z = edges[i];
  showRows([z.head, rel(z.relation), z.tail].join(' → '), z.refs);
}
function loadReport(d) {
  const a = d.evidence.map(x => {
    let get = k => x.analysis.filter(r => r.task === k && r.status === 'success').map(r => r.result);
    return {
      ...x,
      m: get('sentiment').find(v => moods.includes(v?.label))?.label,
      e: get('ner').flatMap(v => v?.entities || []).map(v => v.text).filter(v => typeof v === 'string' && v),
      r: get('finred').flatMap(v => v?.triples || []).filter(z => [z.head, z.tail, z.relation].every(v => typeof v === 'string' && v))
    };
  });
  let map = new Map();
  for (let x of a) for (let z of x.r) {
    let k = JSON.stringify([z.head, z.relation, z.tail]);
    if (!map.has(k)) map.set(k, {
      ...z,
      refs: []
    });
    let refs = map.get(k).refs;
    if (!refs.includes(x)) refs.push(x);
  }
  data = a;
  edges = [...map.values()];
  entities = [...new Set(data.flatMap(x => x.e))];
  let paths = ['M5 3H15L20 8V21H5ZM14 3V9H20M8 13H17M8 17H15', 'M3 21H21M5 21V5L14 3V21M14 9H19V21M8 8H11M8 12H11M8 16H11', 'M6 10L16 5M6 14L16 19M6 12a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M22 5a3 3 0 1 1-6 0a3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0a3 3 0 1 1 6 0', 'M4 3H18V10M4 3V21H11M7 8H15M7 12H11M12 17L15 20L22 12'];
  metrics.innerHTML = [tr('文档', 'Documents'), tr('实体', 'Entities'), tr('关系', 'Relations'), tr('证据', 'Evidence')].map((n, i) => '<button>' + n + '<strong>' + [active.length, entities.length, edges.length, a.length][i] + '</strong><svg viewBox="0 0 24 24"><path d="' + paths[i] + '"/></svg></button>').join('');
  [...metrics.children].forEach((b, i) => b.onclick = [showBrief, listEntities, () => showRows(tr('金融关系', 'Relationships'), data.filter(x => x.r.length)), () => showRows(tr('全部原文', 'All evidence'), data)][i]);
  heads.replaceChildren(...[...new Set(edges.map(z => z.head))].map(h => new Option(h, h)));
  heads.hidden = !edges.length;
  heads.onchange = () => graph(0);
  graph(0);
  let n = data.filter(x => x.m).length,
    at = 0,
    stops = [],
    buttons = moods.map((m, i) => {
      let c = a.filter(x => x.m === m).length,
        v = n ? 100 * c / n : 0;
      stops.push(colors[i] + ' ' + at + '% ' + (at += v) + '%');
      return '<button class="mood" ' + (!c ? 'disabled' : '') + ' onclick="pick(' + i + ')"><i style="background:' + colors[i] + '"></i>' + names[i] + '<b>' + c + '</b><small>' + (n ? Math.round(v) + '%' : '—') + '</small></button>';
    }).join('');
  sent.innerHTML = '<div class="sent"><div class="ring" style="background:' + (n ? 'conic-gradient(' + stops.join(',') + ')' : 'var(--line)') + '"><div><b>' + n + '</b><small>' + tr('已分类片段', 'Classified') + '</small></div></div><div>' + buttons + '</div></div><div class="foot">' + tr('按片段统计', 'By passage') + '<button class="link" onclick="pick(-1)">' + tr('全部片段', 'All') + ' ↘</button></div>';
  filter.replaceChildren(...[tr('全部情绪', 'All sentiments'), ...names].map(x => new Option(x)));
  filter.onchange = ledger;
  ledger();
}
function graph(p) {
  page = p;
  let a = edges.filter(z => z.head === heads.value),
    b = a.slice(p * 3, p * 3 + 3);
  if (!a.length) {
    network.textContent = tr('本篇暂无已提取关系', 'No relationships found');
    return;
  }
  let ys = b.map((_, i) => 100 * (i + .5) / b.length);
  network.innerHTML = '<div class="map" style="height:205px"><svg viewBox="0 0 100 100" preserveAspectRatio="none">' + ys.map(y => ['', ' trace'].map(c => '<path class="wire' + c + '" d="M30 50 C46 50 44 ' + y + ' 60 ' + y + '"/>').join('')).join('') + '</svg><button class="node" onclick="showRows(heads.value,data.filter(x=>x.r.some(z=>z.head===heads.value)))"><small>SUBJECT</small>' + esc(heads.value) + '</button>' + b.map((z, i) => '<button class="edge" style="top:' + ys[i] + '%" onclick="edge(' + edges.indexOf(z) + ')"><span><small>' + esc(rel(z.relation)) + ' →</small>' + esc(z.tail) + '</span><em>' + esc(z.refs[0].id) + (z.refs.length > 1 ? ' +' + (z.refs.length - 1) : '') + '</em></button>').join('') + '</div><div class="foot">' + a.length + '' + tr(' 条关系', a.length===1?' link':' links') + '' + (a.length > 3 ? '<button class="link" onclick="graph((page+1)%' + Math.ceil(a.length / 3) + ')">' + tr('切换分组', 'Next') + ' →</button>' : '<button class="link" onclick="listEntities()">' + tr('主体追踪', 'Entities') + ' ↗</button>') + '</div>';
}
function pick(i) {
  filter.selectedIndex = i + 1;
  ledger();
  rows.scrollIntoView({
    behavior: paused ? 'instant' : 'smooth',
    block: 'center'
  });
}
function ledger() {
  rows.innerHTML = data.map((x, i) => filter.selectedIndex && x.m !== moods[filter.selectedIndex - 1] ? '' : '<button class="record" onclick="one(' + i + ')"><b style="color:var(--blue)">' + esc(x.id) + '</b><span>' + esc(x.doc.name) + ' · ' + esc(x.name || x.source) + '</span><span>' + esc(x.text) + '</span><b style="color:' + ({
    positive: 'var(--green)',
    negative: 'var(--red)'
  }[x.m] || 'var(--mut)') + '">' + (names[moods.indexOf(x.m)] || tr('未分类', 'Unclassified')) + '</b>↗</button>').join('') || tr('暂无匹配片段', 'No matching passages');
}
file.onchange = async () => {
  let bad = 0;
  for (let f of file.files) {
    try {
      let j = JSON.parse(await f.text()),
        d = j.snapshot || j;
      if (!valid(d) || simulated(d)) throw Error();
      imports.push({
        ...d,
        name: d.name || f.name
      });
    } catch {
      bad++;
    }
  }
  file.value = '';
  scope.selectedIndex = 0;
  combine();
  if (bad) popup(tr('已跳过', 'Skipped') + ' ' + bad, tr('模拟数据或缺少结构化证据的文件未合并。', 'Simulated or unsupported reports were excluded.'));
};
modal.onclick = e => {
  if (e.target === modal) modal.close();
};
const cv = document.querySelector('canvas'),
  ctx = cv.getContext('2d');
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches,
  t = 0,
  last = 0;
function paint() {
  let w = cv.width,
    h = cv.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w / 1450, h / 330);
  let g = ctx.createLinearGradient(380, 0, 1450, 0);
  ['#358afa00', '#58b3ff4a', '#1474f996', '#479eff66'].forEach((c, i) => g.addColorStop(i / 3, c));
  ctx.strokeStyle = g;
  for (let k = 0; k < 57; k++) {
    ctx.beginPath();
    for (let x = 360; x < 1460; x += 5) {
      let y = 215 - .105 * (x - 360) + Math.sin(x * .012 + t + k * .019) * 36 + Math.sin(x * .006 - t * .7) * 42 + k * .87 - 40;
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = k === 6 ? 2 : .72;
    ctx.stroke();
  }
  ctx.globalAlpha = .24;
  for (let i = 0; i < 38; i++) {
    ctx.beginPath();
    ctx.moveTo(500 + i * 32, 0);
    ctx.lineTo(400 + i * 32, 260);
    ctx.stroke();
  }
  ctx.restore();
}
function resize() {
  cv.width = cv.offsetWidth * Math.min(devicePixelRatio, 1.5);
  cv.height = cv.offsetHeight * Math.min(devicePixelRatio, 1.5);
  paint();
}
let raf;
function tick(now) {
  if (!paused && now - last > 44) {
    t += Math.min(now - last, 60) * .00044;
    last = now;
    paint();
  }
  if (!paused) raf = requestAnimationFrame(tick);
}
function state() {
  cancelAnimationFrame(raf);
  document.body.classList.toggle('still', paused);
  if (!paused) raf = requestAnimationFrame(tick);
}
resize();
state();
combine();
function prefs(lang, night, stop) {
  const changed = en !== lang;
  en = lang;
  document.documentElement.lang = en ? 'en' : 'zh';
  document.body.classList.toggle('dark', night);
  if (stop !== paused) {
    paused = stop;
    state();
  }
  names.splice(0, 3, ...(en ? ['Positive', 'Neutral', 'Negative'] : ['正面', '中性', '负面']));
  const q = s => document.querySelector(s);
  filter.setAttribute('aria-label', tr('情绪筛选', 'Filter by sentiment'));
  heads.setAttribute('aria-label', tr('关系主体', 'Relationship subject'));
  modal.querySelector('button').setAttribute('aria-label', tr('关闭', 'Close'));
  q('h1').textContent = tr('研究概览', 'Research overview');
  q('.primary').textContent = tr('↑　导入 JSON', '↑ Import JSON files');
  q('.actions button:last-child').textContent = tr('阅读简报', 'Read briefs');
  q('.grid .link').textContent = tr('溯源', 'Sources');
  document.querySelectorAll('main h2').forEach((h, i) => h.innerHTML = (en ? ['Entity network', 'Sentiment', 'Research evidence'] : ['关系网络<small>Entity Network</small>', '情绪分布<small>Sentiment</small>', '研究证据<small>Evidence Ledger</small>'])[i]);
  if (changed) combine();
  resize();
}
addEventListener('resize', resize);
