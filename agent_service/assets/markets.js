const $ = s => document.querySelector(s),
  main = $('main');
const L = (zh, eng) => en ? eng : zh;
const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fmt = n => n.toLocaleString('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const briefs = new Map();
let en = false,
  dark = false,
  still = false,
  usd = true,
  days = 40,
  source = '',
  focusURL = '';
let feed,
  refreshing = false,
  streams = {},
  news = [],
  points = [],
  pending = true,
  error = false,
  lastFetch = 0;
function prefs(lang, night, stop) {
  if (feed && window.frameElement?.hidden !== true && Date.now() - lastFetch >= 900000) refresh();
  en = lang;
  dark = night;
  still = stop;
  document.documentElement.lang = en ? 'en' : 'zh';
  document.body.classList.toggle('dark', night);
  document.body.classList.toggle('still', stop);
  render();
}
function receiveBrief(url, summary) {
  briefs.set(url, summary);
  focusURL = url;
  source = '';
  render();
}
function transfer() {
  const item = news.find(e => e.url === focusURL);
  if (item) window.sendNote?.([item.title, item.excerpt].filter(Boolean).join('\n'), item.url);
}
async function refresh() {
  if (refreshing || pending && lastFetch) return;
  lastFetch = Date.now();
  pending = true;
  const reports = fetch('/market/headlines', {
    cache: 'no-store',
    signal: AbortSignal.timeout(20000)
  }).then(async r => {
    if (!r.ok) throw Error();
    streams = await r.json();
    error = false;
  }).catch(() => {
    error = true;
  }).finally(() => {
    pending = false;
    render();
  });
  await Promise.all([reports, fetchData(1)]);
}
setInterval(() => {
  if (!document.hidden && window.frameElement?.hidden !== true && Date.now() - lastFetch >= 900000) refresh();
}, 30000);
window.addEventListener('focus', () => {
  if (feed && Date.now() - lastFetch >= 900000) refresh();
});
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
function tag(e) {
  return e.source === 'FXStreet' ? L('快讯', 'News') : L('评论', 'Opinion');
}
function status(e) {
  return e.k >= 0 ? L('当日报价', 'Same date') : e.date > points.at(-1).d ? L('待报价', 'Pending') : L('无同日报价', 'No fixing');
}
function render() {
  if (!feed) return;
  const before = $('.feed')?.scrollTop || 0;
  const active = document.activeElement,
    restore = active?.classList.contains('item') ? active.dataset.url : null;
  points = feed.series.slice(-days).map(([d, p, r]) => ({
    d,
    v: usd ? p * 31.1034768 / r : p
  }));
  const last = points.at(-1),
    v = points.map(p => p.v),
    change = last.v - v[0],
    sign = change > 0 ? '+' : '';
  const all = Object.entries(streams).flatMap(([name, s]) => s.items.map(a => ({
    ...a,
    source: name
  }))).sort((a, b) => b.published.localeCompare(a.published));
  news = all.filter(a => (!source || a.source === source) && a.published.slice(0, 10) >= points[0].d).map(a => {
    const date = a.published.slice(0, 10);
    return {
      ...a,
      date,
      k: points.findIndex(p => p.d === date)
    };
  });
  const selected = news.find(e => e.url === focusURL) || news.find(e => e.k >= 0) || news[0];
  focusURL = selected?.url || '';
  const stale = Object.entries(streams).filter(([_, s]) => s.stale).map(([name]) => name);
  const stamp = Object.values(streams).map(s => s.checked).filter(Boolean).sort().at(-1);
  const note = pending ? L('同步中', 'Syncing') : error ? L('请求失败 · 保留缓存', 'Offline · cached') : stale.length ? stale.join(' / ') + L(' 暂不可用', ' unavailable') : L('每 15 分钟更新', '15 min updates');
  const unit = usd ? 'USD / troy oz' : 'PLN / g';
  main.innerHTML = `
  <header><div><div class="eyebrow"><i></i> FINBRIEF　/　METALS</div>
  <h1>${L('黄金市场', 'Gold market')}<span>AU</span></h1></div>
  <div class="right"><small>${note}<br>${stamp ? stamp.slice(0, 16).replace('T', ' ') + ' UTC' : ''}</small>
  <button class="refresh" onclick="refresh()" ${refreshing || pending ? 'disabled' : ''} aria-label="${L('刷新新闻与日价', 'Refresh feeds')}">↻</button></div></header>
  <div class="terminal">
    <section class="book">
      <div class="row"><div class="instrument"><i></i>${L('黄金参考价', 'Gold reference')} <small>NBP　·　${last.d}</small></div>
      <div class="tabs">${['USD', 'PLN'].map((u, i) => `<button aria-pressed="${usd === !i}" onclick="usd=${!i};render()">${u}</button>`).join('')}</div></div>
      <div class="quote">${fmt(last.v)} <small>${unit}</small></div>
      <div class="row"><span class="delta ${change >= 0 ? 'up' : 'down'}">${sign + fmt(change)}　${sign + (100 * change / v[0]).toFixed(2)}% <small>${L('区间', 'Period')}</small></span>
      <div class="tabs">${[20, 40, 60, 90].map(n => `<button aria-pressed="${n === days}" onclick="days=${n};render()">${n}</button>`).join('')}<small>${L('期', 'obs.')}</small></div></div>
      <div class="chart"></div>
      <div class="axis"><span>◆　${L('新闻发布日 · 点击定位', 'Publication dates · select a marker')}</span><span>${feed.state === 'ok' ? L('日价已核对', 'Daily series checked') : feed.state === 'error' ? L('刷新失败 · 缓存', 'Refresh failed · cached') : L('日价快照', 'Snapshot')}</span></div>
      <div class="stats">${[Math.max(...v), Math.min(...v), v.reduce((a, b) => a + b) / v.length].map((n, i) => `<div><small>${[L('区间高点', 'High'), L('区间低点', 'Low'), L('平均值', 'Average')][i]}</small><b>${fmt(n)}</b></div>`).join('')}</div>
    </section>
    <aside><div class="row"><h2>${L('市场动态', 'Market wire')} <small>${news.length}</small></h2>
      <select aria-label="${L('新闻来源', 'Publisher')}" onchange="source=this.value;focusURL='';render();$('.feed').scrollTop=0">${['', 'FXStreet', 'Gold-Eagle'].map(k => `<option value="${k}" ${k === source ? 'selected' : ''}>${k || L('全部来源', 'All sources')}</option>`).join('')}</select></div>
      <div class="feed">${news.map((a, i) => `<button class="item" data-url="${esc(a.url)}" aria-pressed="${a.url === focusURL}" onclick="choose(${i})"><small>${a.source}　·　${tag(a)}<time>${a.published.slice(5, 16).replace('T', ' ')}</time></small><strong lang="en">${esc(a.title)}</strong></button>`).join('') || `<p>${pending ? L('获取中…', 'Loading…') : L('当前没有可用快讯', 'No headlines available')}</p>`}</div>
    </aside>
    ${selected ? detail(selected) : ''}
  </div>
  <footer><span>${L('新闻时间为 UTC。日价仅按同日对齐，不代表因果。', 'UTC publication dates. Same-day alignment does not imply causation.')}</span>
  <a target="_blank" rel="noopener noreferrer" href="https://api.nbp.pl/en.html">NBP · ${L('美元价按同日汇率折算', 'USD converted at same-day rates')} ↗</a></footer>`;
  chart();
  $('.feed').scrollTop = before;
  if (restore) Array.from(document.querySelectorAll('.item')).find(el => el.dataset.url === restore)?.focus({
    preventScroll: true
  });
}
function detail(e) {
  const brief = briefs.get(e.url);
  return `<section class="detail"><article>
 <div class="meta"><span>${e.source}</span>　/　${e.published.slice(0, 16).replace('T', ' ')} UTC　·　${status(e)}</div>
 <h3 lang="en">${esc(e.title)}</h3><p lang="en">${esc(e.excerpt)}</p>
 <a target="_blank" rel="noopener noreferrer" href="${esc(e.url)}">${L('阅读原文', 'View source')} ↗</a></article>
 <div class="insight"><div class="meta">✧　FINBRIEF AI</div>
 ${brief ? `<p>${esc(brief)}</p>` : ''}<div class="prices">${[-1, 0, 1].map((j, i) => `<div><small>${[L('上一期', 'Previous'), L('发布日', 'Published'), L('下一期', 'Next')][i]}</small><b>${e.k >= 0 && points[e.k + j] ? fmt(points[e.k + j].v) : '—'}</b></div>`).join('')}</div>
 <div class="row"><small>${brief ? L('工作台分析结果', 'Workspace result') : L('仅传入标题与摘录，确认后分析', 'Review the headline and excerpt before submission')}</small><button class="primary" onclick="transfer()">${L('送至工作台', 'Analyze in desk')} ↗</button></div>
 </div></section>`;
}
function choose(i, fromPlot = false) {
  focusURL = news[i].url;
  render();
  const active = $('.item[aria-pressed=true]');
  active?.focus({
    preventScroll: true
  });
  if (active && (fromPlot || active.offsetTop < $('.feed').scrollTop || active.offsetTop + active.offsetHeight > $('.feed').scrollTop + $('.feed').clientHeight)) $('.feed').scrollTop = active.offsetTop - 20;
  if (innerWidth < 900 && !fromPlot) $('.detail').scrollIntoView({
    block: 'nearest',
    behavior: still ? 'instant' : 'smooth'
  });
}
function chart() {
  const box = $('.chart');
  if (!box || !box.clientWidth) return;
  const w = box.clientWidth,
    h = box.clientHeight - 58,
    W = w - 74,
    v = points.map(a => a.v),
    min = Math.min(...v),
    max = Math.max(...v);
  const x = i => 10 + W * i / (v.length - 1),
    y = i => h - 12 - (h - 38) * (v[i] - min) / (max - min || 1);
  const path = v.map((_, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(i)).join(' ');
  let svg = '<svg aria-hidden="true"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#779cff" stop-opacity=".32"/><stop offset="1" stop-color="#567aff" stop-opacity=".015"/></linearGradient><linearGradient id="line"><stop stop-color="#7acfff"/><stop offset=".62" stop-color="#96a9ff"/><stop offset="1" stop-color="#71deff"/></linearGradient></defs>';
  for (let i = 0; i < 5; i++) {
    const Y = h - 12 - (h - 38) * i / 4,
      j = Math.round((v.length - 1) * i / 4);
    svg += `<path stroke="var(--line)" stroke-dasharray="3 4" d="M10 ${Y}H${W + 14}"/><text x="${W + 20}" y="${Y + 4}">${(min + (max - min) * i / 4).toFixed(1)}</text><text x="${Math.max(1, x(j) - 14)}" y="${h + 47}">${points[j].d.slice(5)}</text>`;
  }
  svg += `<path d="${path} V${h} H10 Z" fill="url(#wash)"/><path class="priceLine" d="${path}" fill="none" stroke="url(#line)" stroke-width="2.2" stroke-linejoin="round"/>`;
  const selected = news.find(e => e.url === focusURL)?.k;
  let pins = '';
  for (const j of new Set(news.map(e => e.k).filter(k => k >= 0))) {
    const on = j === selected,
      rows = news.filter(e => e.k === j),
      next = rows[(rows.findIndex(e => e.url === focusURL) + 1) % rows.length],
      label = points[j].d + ' · ' + rows.length + ' ' + L('篇', 'articles');
    if (on) svg += `<path stroke="#9abffd" stroke-dasharray="3 4" d="M${x(j)} 10V${h + 12}"/><circle cx="${x(j)}" cy="${y(j)}" r="11" fill="#759bff50"/><circle cx="${x(j)}" cy="${y(j)}" r="4.5" fill="#c6edff" stroke="#477eff"/>`;
    pins += `<button style="left:${x(j)}px;top:${h + 13}px;--hit:${Math.min(25, W / (v.length - 1))}px" class="pin" title="${label}" aria-label="${label}" aria-pressed="${on}" onclick="choose(${news.indexOf(next)},true)"></button>`;
  }
  box.innerHTML = svg + '<path class="hair" stroke="var(--sub)" stroke-dasharray="3 4"/></svg>' + pins + '<span class=cursor hidden></span>';
  const hair = $('.hair'),
    tip = $('.cursor');
  box.onpointerleave = () => {
    tip.hidden = true;
    hair.removeAttribute('d');
  };
  box.onpointermove = e => {
    const j = Math.max(0, Math.min(v.length - 1, Math.round((e.clientX - box.getBoundingClientRect().left - 10) / W * (v.length - 1))));
    hair.setAttribute('d', `M${x(j)} 10V${h}M10 ${y(j)}H${W + 10}`);
    tip.textContent = points[j].d + '　' + fmt(v[j]);
    tip.hidden = false;
    tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x(j) + 10)) + 'px';
  };
}
onresize = chart;
$('.wave').innerHTML = '<svg viewBox="0 0 1600 380" preserveAspectRatio="none"><defs><linearGradient id="arc"><stop stop-color="#4f80ff" stop-opacity="0"/><stop offset=".58" stop-color="#a8e0ff"/><stop offset="1" stop-color="#a883ff" stop-opacity="0"/></linearGradient></defs>' + Array.from({
  length: 84
}, (_, i) => `<path d="M20 ${295 - i} Q530 ${318 - i * .9} 864 ${99 + i * .94} T1660 ${i * 1.72 - 64}" stroke="url(#arc)" opacity="${.12 + .34 * Math.pow(Math.sin(i * .085), 6)}" fill="none" stroke-width=".8"/>`).join('') + '</svg>';
fetchData().then(refresh);
