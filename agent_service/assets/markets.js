const $ = q => document.querySelector(q),
  main = $('main'),
  L = (a, b) => en ? b : a,
  fmt = v => v.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
let en = false,
  dark = false,
  still = matchMedia('(prefers-reduced-motion: reduce)').matches,
  days = 60,
  usd = true,
  chosen = 0,
  feed,
  points,
  news,
  refreshing = false;
const notes = [['中国黄金批发需求走强，ETF 转为流出', 'China: wholesale demand rises as ETFs see outflows', '11 月批发需求为近五年同期最高，但黄金 ETF 结束连续四个月净流入。实物采购和基金资金流向出现分化，不能用批发需求代替整体投资情绪。', 'November wholesale demand reached a five-year seasonal high while gold ETFs ended four months of inflows. Physical buying and fund flows point in different directions.'], ['金价反弹，利率与中国需求受到关注', 'Gold rebounds as rates and China come into focus', '协会播客回顾了 11 月底回落后的反弹。利率预期与中国需求是两个观察角度，单日价格不足以区分各自影响。', 'The podcast reviews the recovery after the late-November drop. One daily fixing cannot separate the effects of rates and Chinese demand.'], ['美国就业低于预期，科技股承压', 'US jobs miss expectations amid tech selling', '周报同时提到就业低于预期与科技股抛售。风险偏好和利率预期可能同时变化，需结合后续数据核对。', 'The weekly review covers softer payrolls and a tech sell-off. Risk appetite and rate expectations can move together.'], ['央行购金延续，各国操作分化', 'Central bank purchases mask divergent flows', '10 月央行购金总量掩盖了部分经济体的反向操作。这里标记的是统计发布日，实际交易发生在更早的月份。', 'October buying masked sales in some countries. The marker shows publication, not when reserves changed.'], ['印度节庆消费提振黄金需求', 'Festive buying supports Indian demand', '报道提到较低价格带动首饰、金条和金币购买。需求可能对价格作出反应，不能简单倒推价格方向。', 'Lower prices encouraged jewellery, bar and coin purchases. Demand may be responding to price rather than driving it.'], ['矿企成本上升，利润空间收窄', 'Higher mining costs squeeze margins', '二季度采矿成本上升叠加金价走低，压缩生产商利润。黄金价格无法直接代表矿企盈利表现。', 'Rising costs and lower prices squeezed second-quarter margins. Bullion alone cannot measure producer profitability.']];
function stats(labels, values) {
  return '<div class=stats>' + labels.map((n, i) => '<div><small>' + n + '</small><b>' + values[i] + '</b></div>').join('') + '</div>';
}
async function fetchData(refresh = 0) {
  if (refreshing) return;
  refreshing = true;
  if (feed) render();
  try {
    if (!refresh) feed = await (await fetch('gold.json')).json();else {
      const get = async path => {
        const response = await fetch('https://api.nbp.pl/api/' + path + '/last/93/?format=json', {
          referrerPolicy: 'no-referrer',
          credentials: 'omit',
          signal: AbortSignal.timeout(12000)
        });
        if (!response.ok) throw Error();
        return response.json();
      };
      const [gold, rates] = await Promise.all([get('cenyzlota'), get('exchangerates/rates/a/usd')]);
      const fx = new Map(rates.rates.map(r => [r.effectiveDate, r.mid]));
      const series = gold.filter(r => fx.has(r.data)).map(r => [r.data, r.cena, fx.get(r.data)]);
      if (series.length < 90 || series.at(-1)[0] < feed.series.at(-1)[0] || series.some(([d, v, r], i) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || !(Number.isFinite(v) && v > 0 && Number.isFinite(r) && r > 0) || i && d <= series[i - 1][0])) throw Error();
      feed = {
        ...feed,
        series,
        state: 'ok'
      };
    }
  } catch {
    if (feed) feed.state = 'error';else main.textContent = L('数据不可用，请刷新', 'Data unavailable. Reload to retry.');
  }
  refreshing = false;
  if (feed) render();
}
function transfer() {
  const e = news.find(item => item.i === chosen);
  if (e) window.sendNote?.([notes[e.i][1], notes[e.i][3], 'World Gold Council | ' + e.date + ' | ' + e.url].join('\n'));
}
function render() {
  if (!feed) return;
  // NBP publishes PLN per gram. Convert only on matched fixing dates.
  let all = feed.series.map(([d, p, r]) => ({
    d,
    v: usd ? p * 31.1034768 / r : p
  }));
  points = all.slice(-days);
  news = feed.events.map(([t, url], i) => ({
    date: t.slice(0, 10),
    time: t.slice(11),
    i,
    url,
    k: points.findIndex(p => p.d === t.slice(0, 10))
  })).filter(e => e.k >= 0);
  let ev = news.find(e => e.i === chosen) || news[0];
  chosen = ev?.i;
  let last = points.at(-1),
    delta = last.v - points[0].v,
    vs = points.map(p => p.v),
    sign = delta > 0 ? '+' : '',
    unit = usd ? 'USD / troy oz' : 'PLN / g';
  main.innerHTML = `<header><div><div class=tag>—　PRECIOUS METALS　 /　 AU</div><h1>${L('黄金市场概览', 'Gold market overview')}</h1></div><button class=primary onclick="fetchData(1)" ${refreshing ? 'disabled' : ''}>↻　${refreshing ? L('更新中', 'Updating') : L('刷新日价', 'Refresh')}</button></header>
<div class=grid><div class=panel><div class=flex><section><b class=gold>Au</b><div><h2>${L('黄金参考价', 'Gold reference')}</h2><small>NBP　/　${last.d}</small></div></section><div class=tabs>${[true, false].map(x => '<button class="' + (usd === x ? 'on' : '') + '" onclick="usd=' + x + ';render()">' + (x ? 'USD / oz' : 'PLN / g') + '</button>').join('')}</div></div>
<div class=quote><span class=price>${fmt(last.v)}</span><small>${unit}</small><b style="color:var(--${delta >= 0 ? 'up' : 'down'})">${sign + fmt(delta)}　${sign + (100 * delta / vs[0]).toFixed(2)}%</b><small>${L('区间变化', 'Period change')}</small></div>
<div class=flex><small>${L('日频 · ', 'Daily · ')}${usd ? L('同日汇率折算', 'FX converted') : L('央行原值', 'Original series')} · ${feed.state === 'error' ? L('刷新失败，保留旧值', 'Update failed · cached') : feed.state === 'ok' ? L('已核对', 'Checked') : L('缓存快照', 'Cached')}</small><div class=tabs>${[20, 40, 60, 90].map(n => '<button class="' + (n === days ? 'on' : '') + '" onclick="days=' + n + ';render()">' + n + '</button>').join('')}<small style="padding:5px">${L('期', 'obs.')}</small></div></div>
<div class=chart></div>${stats([L('区间最高', 'High'), L('区间最低', 'Low'), L('区间均值', 'Mean')], [Math.max(...vs), Math.min(...vs), vs.reduce((a, b) => a + b) / vs.length].map(fmt))}</div>
<div class=panel><section><h2>${L('黄金研究动态', 'Gold research')}</h2><small>${news.length}　/　UTC</small></section><div class=feed>${news.map(e => '<button class="item ' + (chosen === e.i ? 'sel' : '') + '" aria-pressed="' + (chosen === e.i) + '" onclick="selectEvent(' + e.i + ')"><b class=num>' + (e.i + 1) + '</b><span><small>' + e.date.slice(5) + '　' + e.time + ' · WGC</small>' + notes[e.i][+en] + '</span></button>').join('') || L('区间内暂无选编文章', 'No selected articles in range')}</div></div></div>
${ev ? `<div class="panel bottom anim"><div><div class=tag>AI　/　${L('预先整理的新闻解读', 'PREPARED NEWS NOTES')}　·　${ev.date}</div><h2>${notes[chosen][+en]}</h2><p>${notes[chosen][2 + Number(en)]}</p></div><div>${stats([L('上一报价日', 'Previous'), L('发布日', 'Published'), L('下一报价日', 'Next')].map((s, i) => s + ' ' + (points[ev.k + i - 1]?.d.slice(5) || '')), [-1, 0, 1].map(j => points[ev.k + j] ? fmt(points[ev.k + j].v) : '—'))}<div class=split><a href="${ev.url}" target=_blank rel=noopener>${L('协会原文', 'WGC source')} ↗</a><button class=primary onclick="transfer()">${L('送至工作台', 'Open in desk')} →</button></div></div></div>` : ''}
<div class=foot><a target=_blank href="https://api.nbp.pl/en.html">Narodowy Bank Polski ↗</a>　${L('黄金兹罗提克价 × 31.1034768 ÷ 同日美元汇率。仅为日度参考，不是实时现货。', 'PLN/g × 31.1034768 ÷ same-day PLN per USD. Daily reference, not live spot.')}<br>${L('文章由世界黄金协会发布，选编截至 2026-12-14。按 UTC 发布日对齐，不代表因果。送至工作台仅填入英文解读，需自行确认分析。', 'Selected World Gold Council coverage through 14 Dec 2026. UTC dates indicate timing only. Transfer prefills English notes without submitting.')}　</div>`;
  chart();
}
function selectEvent(i) {
  const selector = document.activeElement?.classList.contains('pin') ? '.pin.sel' : '.item.sel';
  chosen = i;
  render();
  $(selector)?.focus({
    preventScroll: true
  });
  if (innerWidth < 981) $('.bottom').scrollIntoView({
    behavior: still ? 'instant' : 'smooth',
    block: 'center'
  });
}
function chart() {
  let c = $('.chart');
  if (!c) return;
  let w = c.clientWidth,
    h = c.clientHeight - 34,
    W = w - 74,
    v = points.map(p => p.v),
    lo = Math.min(...v),
    hi = Math.max(...v),
    x = i => 10 + W * i / (v.length - 1),
    y = i => h - 24 - (h - 70) * (v[i] - lo) / (hi - lo || 1),
    path = v.map((_, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(i)).join(' '),
    k = news.find(e => e.i === chosen)?.k;
  let s = '<svg><defs><linearGradient id="ice" x2="0" y2="1"><stop stop-color="#348bff" stop-opacity=".36"/><stop offset="1" stop-color="#428bff" stop-opacity="0"/></linearGradient></defs>';
  for (let i = 0; i < 5; i++) {
    let Y = h - 24 - (h - 70) * i / 4,
      j = Math.round((v.length - 1) * i / 4);
    s += '<path stroke="var(--line)" stroke-dasharray="4 4" d="M10 ' + Y + 'H' + (W + 15) + '"/><text x="' + (W + 19) + '" y="' + (Y + 4) + '">' + (lo + (hi - lo) * i / 4).toFixed(1) + '</text><text x="' + Math.max(1, x(j) - 14) + '" y="' + (h + 18) + '">' + points[j].d.slice(5) + '</text>';
  }
  s += '<path d="' + path + ' V' + h + ' H10 Z" fill="url(#ice)"/><path d="' + path + '" stroke="var(--blue)" fill="none" stroke-width="2.6" stroke-linejoin="round"/>';
  let pins = '',
    prev = Infinity,
    lane = 0;
  for (let e of news) {
    let j = e.k,
      X = x(j);
    lane = prev - X < 31 ? (lane + 1) % 4 : 0;
    prev = X;
    let Y = 16 + lane * 31;
    s += '<path d="M' + X + ' ' + Y + 'V' + y(j) + '" stroke="var(--blue)" stroke-dasharray="3 3"/><circle cx="' + X + '" cy="' + y(j) + '" r="' + (j === k ? 6 : 4) + '" fill="var(--blue)" stroke="white" stroke-width="2"/>';
    pins += '<button aria-label="' + notes[e.i][+en] + '" class="pin ' + (j === k ? 'sel' : '') + '" style="left:' + X + 'px;top:' + Y + 'px" aria-pressed="' + (chosen === e.i) + '" onclick="selectEvent(' + e.i + ')">' + (1 + e.i) + '</button>';
  }
  c.innerHTML = s + '<path id="cross" stroke="var(--sub)" stroke-dasharray="3 4"/></svg>' + pins + '<span class=cursor hidden></span>';
  const cross = c.querySelector("#cross");
  let tip = c.querySelector('.cursor');
  c.onpointerleave = () => {
    tip.hidden = true;
    cross.removeAttribute('d');
  };
  c.onpointermove = e => {
    if (e.target.closest('button')) return c.onpointerleave();
    let j = Math.max(0, Math.min(v.length - 1, Math.round((e.clientX - c.getBoundingClientRect().left - 10) / W * (v.length - 1))));
    cross.setAttribute('d', 'M' + x(j) + ' 12V' + h + 'M10 ' + y(j) + 'H' + (W + 10));
    tip.textContent = points[j].d + '　' + fmt(v[j]);
    tip.hidden = false;
    tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x(j) + 6)) + 'px';
  };
}
$('.wave').innerHTML = '<svg viewBox="0 0 1400 300" preserveAspectRatio="none">' + Array.from({
  length: 42
}, (_, i) => '<path d="M140 230 Q450 ' + (150 - i * 3) + ' 650 ' + (66 + i) + ' T1000 ' + (30 + i * 2) + ' T1450 125" fill="none" stroke="#298cff" opacity=".21"/>').join('') + '</svg>';
onresize = chart;
function prefs(lang, night, stop) {
  const languageChanged = lang !== en;
  en = lang;
  dark = night;
  still = stop;
  document.documentElement.lang = en ? 'en' : 'zh';
  document.body.classList.toggle('dark', night);
  document.body.classList.toggle('still', stop);
  if (feed && languageChanged) render();
}
fetchData();
