// Gradio HTML supplies element, props, watch, upload and trigger.
// Interpolate only escaped plain text. Identifiers sent by the UI are numeric indexes.
const root = element.querySelector('#icefin');
const $ = selector => root.querySelector(selector);
const all = selector => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const print = v => esc(JSON.stringify(v, null, 2));
const button = (attr, label, cls='neutral') => '<button class="'+cls+'" '+attr+'>'+label+'</button>';
const opt = (v, label) => '<option value="'+esc(v)+'">'+esc(label)+'</option>';
const dialog = $('.popup');
const docInput = $('#fb-file');
const txt = $('#fb-text');
const title = $('#fb-title');
const attr = $('#fb-attr');
const labels = {headline:'黄金标题',sentiment:'金融情绪',ner:'关键主体',finred:'金融关系'};
const statusName = {success:'成功',not_applicable:'不适用',invalid_input:'输入无效',error:'失败'};
const moods = {positive:'正向',neutral:'中性',negative:'负向'};
const kinds = {person:'人物',organization:'机构',location:'地点'};
const rel = {
  product_or_material_produced:'生产的产品或材料', manufacturer:'制造商', distributed_by:'分销商',
  industry:'所属行业',position_held:'担任职务',original_broadcaster:'原始播出机构', owned_by:'归属',
  founded_by:'创始人',distribution_format:'发行形式',headquarters_location:'总部所在地',stock_exchange:'交易所',
  currency:'货币',parent_organization:'母组织',chief_executive_officer:'首席执行官',
  'director_/_manager':'主管或经理',owner_of:'拥有',operator:'运营方',member_of:'所属组织',
  employer:'雇主',chairperson:'主席',platform:'平台',subsidiary:'子公司',legal_form:'法律形式',
  publisher:'出版商',developer:'开发方',brand:'品牌',business_division:'业务部门',
  location_of_formation:'成立地点',creator:'创建者'
};
let mode='file', file=null, inspection=null, busy=false, request=0, doc=null, tab=0, ix=0;
let selected=null, filter='', mainEntity='', warning='', cached=false;
let rows=[], edges=[], entities=[], segments=[], index=new Map();
drawOptics($);
attr.value='price_up';
function theme(t) {
  root.dataset.tone=t;
  all('[data-tonepick]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tonepick===t)));
  document.documentElement.dataset.finbrief=t;
  try {localStorage.setItem('finbrief.color',t);} catch {}
}

try {theme(localStorage.getItem('finbrief.color')==='night'?'night':'day');} catch {theme('day');}

function popup(name,html) {
  $('#icefin-dialog').textContent=name;
  $('.popcopy').innerHTML=html;
  if(!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
}
function message(text,error=false) {
  $('.feedback').textContent=text;
  $('.feedback').classList.toggle('error',error);
}
function controls() {
  const saved=inspection?.saved;
  $('.submit').disabled=busy || !(file || txt.value.trim());
  $('.submit').textContent=!inspection?'检查材料':saved?'重新生成':'分析并生成简报';
  $('.reopen').hidden=!saved;
  $('.back').hidden=!doc;
  root.classList.toggle('busy',busy);
  for(const b of all('.welcome button:not(.submit),.welcome input,.welcome select,.welcome textarea,nav button,[data-open="record"]')) b.disabled=busy;
}
function invalidate() {inspection=null;message('');controls();}
function changeMode(next) {
  mode=next;file=null;docInput.value='';txt.value='';title.value='';attr.value='price_up';
  all('[data-input]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.input===mode)));
  $('.drop').hidden=mode!=='file';$('.paste').hidden=mode!=='text';
  $('.drop strong').textContent='拖入文档，或点击选择';
  invalidate();
}
function pick(f) {
  if(!f||busy)return;
  changeMode('file');
  if(!/\.(pdf|docx)$/i.test(f.name)){message('只支持文字版 PDF 或 DOCX。',true);return;}
  file=f;
  $('.drop strong').textContent=f.name;controls();
}
const archive=$('.archive'), searchBox=$('.archive input[type=search]');
let library=[], visibleReports=[];
function historyMode(on){
  archive.hidden=!on;
  for(const b of all('nav [data-open]')){
    if(b.dataset.open===(on?'recent':'desk'))b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }
}
function selection(){
  const picked=all('.entries input:checked').map(c=>visibleReports[+c.value]);
  const every=$('[data-every]');
  every.checked=!!picked.length&&picked.length===visibleReports.length;
  every.indeterminate=!!picked.length&&!every.checked;
  every.disabled=!visibleReports.length;
  $('[data-bulk]').disabled=!picked.length;
  $('.total').textContent='显示 '+visibleReports.length+' / '+library.length+' 篇　已选 '+picked.length+' 篇';
  return picked;
}
function filterReports(){
  const words=searchBox.value.trim().toLowerCase().split(/\s+/);
  visibleReports=library.filter(r=>words.every(w=>r.heading.toLowerCase().includes(w)));
  $('.entries').innerHTML=visibleReports.map((r,i)=>
    '<div class="entry"><input type="checkbox" aria-label="选择 '+esc(r.heading)+'" value="'+i+'">'+
    '<div><strong>'+esc(r.heading)+'</strong><small>'+esc(r.stamp)+'　'+esc(r.name)+'</small></div>'+
    '<div class="archivebar">'+button('data-key="'+esc(r.key)+'"','在线浏览','neutral')+
    button('data-get="'+i+'"','下载','neutral')+button('data-remove="'+i+'"','删除','neutral danger')+'</div></div>'
  ).join('')||'<p>'+(library.length?'未找到匹配的报告，请更换关键词。':'还没有保存的报告。')+'</p>';
  selection();
}
searchBox.addEventListener('input',filterReports);
archive.addEventListener('change',e=>{
  if(e.target.matches('[data-every]'))for(const c of all('.entries input'))c.checked=e.target.checked;
  selection();
});
function showHistory(data){
  if(data.removed.includes(doc?.key)){doc=null;segments=[];rows=[];edges=[];entities=[];$('.page').replaceChildren();$('.proof').replaceChildren();}
  if(data.removed.includes(inspection?.key))inspection=null;
  controls();historyMode(true);
  $('.welcome').hidden=$('.bench').hidden=$('.orbitkeys').hidden=$('[data-open="record"]').hidden=true;
  $('.tagline').textContent='FINBRIEF　/　REPORT LIBRARY';
  $('.mast h1').textContent='历史记录';
  $('.smallline').textContent='按生成时间排列 · 每篇文章保留最新报告';
  $('.footstatus').textContent='本机缓存 · 浏览与下载无需调用模型';
  library=data.items;
  filterReports();
  if(data.removed.length)$('.total').textContent+='　已删除 '+data.removed.length+' 篇';
}
function inputView() {
  historyMode(false);
  $('.welcome').hidden=false;$('.bench').hidden=true;
  $('.orbitkeys').hidden=true;$('.tagline').innerHTML='<span></span>FINBRIEF　/　RESEARCH DESK';
  $('.mast h1').innerHTML='读懂金融原文，<em>核对每条结论</em>';
  $('.smallline').textContent='英文文档　/　四维分析　/　中文研究简报';
  $('.footstatus').textContent='仅本地导入 · 模型连接未检查';
  $('[data-open="record"]').hidden=true;controls();
}
function send(action, data={}) {
  busy=true;controls();
  trigger('submit',{...data,action,request:++request});
}
async function submit() {
  if(busy)return;
  const prev=inspection?.saved;
  if(prev && !confirm('这会重新调用专业模型和 DeepSeek，可能产生费用。成功后替换旧报告，继续吗？'))return;
  busy=true;controls();
  try {
    message(inspection?'正在核对本机缓存…':'正在本地检查材料…');
    const path=file?(inspection?.path || (await upload(file)).path):null;
    if(file&&!path)throw Error();
    const action=!inspection?'inspect':prev?'regenerate':'analyze';
    if(path)filePath=path;
    send(action,{text:txt.value,path,title:title.value,attribute:attr.value,
                 key:inspection?.key,previous:prev?.updated});
  } catch {
    busy=false;controls();message('文件上传失败，请检查本地连接后重选文档。',true);
  }
}
let filePath=null;
watch('value',()=>{
  if(!props.value)return;
  const data=JSON.parse(props.value);
  if(data.request!=null && data.request!==request)return;
  if(data.kind==='progress'){message(data.message);return;}
  busy=false;controls();
  if(data.kind==='error'){
    if($('.welcome').hidden)popup('未能完成操作','<p>'+esc(data.message)+'</p>');
    else {inspection=null;controls();message(data.message,true);}
    return;
  }
  if(data.kind==='inspect'){
    inspection={...data,path:file?filePath:null};controls();
    const saved=data.saved;
    const info=(data.pages?data.pages+' 页 · ':'')+data.count+' 个片段。'+(data.first?'首行符合黄金标题规则。':'');
    message(info+(saved?' 命中 '+saved.updated+' 保存的「'+saved.source+'」，属性 '+saved.attribute+'。原报告使用原文件位置，修改标题或属性后请重新生成。':' 可开始分析，提交将调用真实模型及 DeepSeek。'));
  } else if(data.kind==='library'){
    showHistory(data);
  } else if(data.kind==='report'){
    message('');
    doc=data.doc;warning=data.warning||'';cached=!!data.cached;tab=0;
    ix=doc.demo?1:0;filter='';selected=null;mainEntity='';
    if(!doc.demo && !cached)inspection=null;
    prepare();renderReport();
  }
});
function prepare(){
  segments=doc.evidence||[];
  index=new Map(segments.map((s,i)=>[s.id,i]));
  rows=segments.flatMap((s,i)=>s.analysis.map(r=>({...r,i})));
  const entityMap=new Map(),edgeMap=new Map();
  function add(map, key, item, i) {
    if(!map.has(key))map.set(key,{...item,refs:[]});
    const refs=map.get(key).refs;if(!refs.includes(i))refs.push(i);
  }
  for(const r of rows) {
    if(r.status!=='success')continue;
    for(const e of r.result.entities||[])add(entityMap,JSON.stringify([e.text,e.type]),e,r.i);
    for(const t of r.result.triples||[])add(edgeMap,JSON.stringify([t.head,t.relation,t.tail]),t,r.i);
  }
  entities=[...entityMap.values()];edges=[...edgeMap.values()];
}
const ref = (i,extra='')=>button('data-s="'+i+'" '+extra,esc(segments[i].id),'ref');
const refs = (item,extra='')=>item.refs.map(i=>ref(i,extra)).join(' ');
function inline(text){
  return String(text).split(/(\[S\d+\]|\d+(?:\.\d+)?%)/g).map(v=>{
    if(/^\[S\d+\]$/.test(v)){
      const i=index.get(v.slice(1,-1));
      if(doc.legacy)return esc(v);
      return i===undefined?'<span class="badref">'+esc(v)+' 编号不存在</span>':ref(i);
    }
    return v.endsWith('%')?'<span class="highlight">'+esc(v)+'</span>':esc(v);
  }).join('');
}
function showDocument(){
  const credit=doc.demo||rows.some(r=>r.mode==='mock')?'离线模拟 · 未调用任何模型':cached?'本机缓存 · '+doc.updated:'DeepSeek 综合 · 关键结论请核实';
  if(!doc.sections.length)return '<p>简报未生成。可查看已经返回的四维结果及证据。</p>';
  return doc.sections.map(([name,body],i)=>'<section class="story"><div class="linehead"><span>'+
    String(i+1).padStart(2,'0')+'</span><h3>'+esc(name)+'</h3></div><p>'+inline(body)+'</p></section>').join('')+
    '<div class="credit">'+esc(credit)+'</div>';
}
function describe(r) {
  if(r.status!=='success')return (statusName[r.status]||'未返回')+' · '+(r.error?.message||r.error?.code||'');
  const d=r.result;
  if(r.task==='headline')return (Array.from(attr.options).find(o=>o.value===d.attribute)?.text||d.attribute)+'？ '+(d.value==='yes'?'是':'否');
  if(r.task==='sentiment')return moods[d.label]+' · '+d.label;
  if(r.task==='ner')return d.entities.map(e=>e.text+'（'+kinds[e.type]+'）').join('、')||'已完成，未提取到实体';
  return d.triples.map(t=>t.head+' → '+(rel[t.relation]||t.relation)+' → '+t.tail).join('；')||'已完成，未提取到关系';
}
function analysis(){
  const by=t=>rows.filter(r=>r.task===t);
  const count=t=>by(t).filter(r=>r.status==='success').length;
  const h=by('headline')[0];
  const sentiment=Object.entries(moods).map(([id,name])=>{
    const hits=by('sentiment').filter(r=>r.result?.label===id);
    return '<div class="mood"><strong>'+name+' '+hits.length+'</strong><span>'+hits.map(r=>ref(r.i)).join(' ')+'</span></div>';
  }).join('');
  return '<h3>黄金标题</h3><p>'+(h?esc(describe(h))+(h.status==='success'?ref(h.i):''):'未收到记录')+
    '</p><h3>情绪研判</h3><small>按成功文本段计数，含重试子段</small>'+sentiment+
    '<h3>关键主体 · '+entities.length+'</h3><div class="entitylist">'+(entities.map((e,j)=>
      '<div><strong>'+esc(e.text)+'</strong> <small>'+kinds[e.type]+'</small> '+refs(e,'data-entity="'+j+'"')+'</div>').join('')||
      (count('ner')?'成功片段未提取到实体':'没有成功的实体分析'))+
    '</div><h3>金融关联</h3>'+button('data-tab="2"','查看 '+edges.length+' 条有向关系 ↗','link')+
    (doc.errors?'<p>有 '+Number(doc.errors)+' 项失败，详见处理记录。</p>':'');
}
function graph(){
  if(!edges.length)return '<p>'+(rows.some(r=>r.task==='finred'&&r.status==='success')?
    '已完成的片段未提取到关系。':'关系分析未成功或缺少数据。')+'</p>';
  const matching=edges.filter(e=>filter===''||e.refs.includes(Number(filter)));
  const heads=[...new Set(matching.map(e=>e.head))];
  if(!heads.includes(mainEntity))mainEntity=heads[0]||'';
  const adjacent=matching.filter(e=>e.head===mainEntity);
  const filters='<div class="filters"><label>证据<select id="filter">'+opt('','全部片段')+
    segments.map((s,i)=>opt(i,s.id)).join('')+'</select></label><label>主体<select id="head">'+
    heads.map(v=>opt(v,v)).join('')+'</select></label></div>';
  if(!matching.length)return filters+'<p>此片段没有可展示的三元组。请查看该片段的任务状态。</p>';
  return filters+'<small>主体 → 关系 → 客体　·　'+matching.length+' 条关系</small>'+
    '<div class="network"><svg class="wires" aria-hidden="true"></svg><div class="company"><strong>'+esc(mainEntity)+'</strong></div><div class="edges">'+
    adjacent.map(e=>'<div class="branch">'+button('data-edge="'+edges.indexOf(e)+'"','<small>'+
      esc(rel[e.relation]||e.relation)+' →</small>'+esc(e.tail),'target')+
      '<div>'+refs(e,'data-edge="'+edges.indexOf(e)+'"')+'</div></div>').join('')+'</div></div>'+
    '<details><summary>关系清单 · 保留全部来源</summary>'+matching.map(e=>'<p>'+esc(e.head+' → '+e.relation+' → '+e.tail)+' '+refs(e,'data-edge="'+edges.indexOf(e)+'"')+'</p>').join('')+'</details>';
}
// Longest match wins at the same offset. Never interpolate model markup.
function highlight(text,terms) {
  const names=[...new Set(terms.filter(Boolean))].sort((a,b)=>b.length-a.length);
  let output='',pos=0;
  while(pos<text.length){
    let match='',next=text.length;
    for(const n of names){const at=text.indexOf(n,pos);if(at!==-1&&at<next){match=n;next=at;}}
    output+=esc(text.slice(pos,next));
    if(!match)break;
    output+='<mark>'+esc(match)+'</mark>';pos=next+match.length;
  }
  return output;
}
function routeEdges(){
  const svg=$('.wires');if(!svg)return;
  const host=$('.network').getBoundingClientRect(), hub=$('.company').getBoundingClientRect();
  const x=hub.right-host.left, y=hub.top+hub.height/2-host.top;
  svg.setAttribute('width',host.width);svg.setAttribute('height',host.height);
  svg.innerHTML='<defs><marker id="edge-tip" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="var(--accent)"/></marker></defs>'+
    all('.target').map(b=>{
      const r=b.getBoundingClientRect(), end=r.left-host.left-2, mid=(x+end)/2, top=r.top-host.top+r.height/2;
      return '<path marker-end="url(#edge-tip)" class="wire '+(b.getAttribute('aria-pressed')==='true'?'on':'')+'" d="M'+x+' '+y+' C'+mid+' '+y+' '+mid+' '+top+' '+end+' '+top+'"/>';
    }).join('');
}
new ResizeObserver(routeEdges).observe($('.page'));
function showProof(scroll=false){
  const s=segments[ix];
  all('[data-s]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.s)===ix)));
  all('.target').forEach(b=>b.setAttribute('aria-pressed',String(edges[b.dataset.edge]===selected)));
  routeEdges();
  $('.rail').hidden=segments.length<2;
  $('.proof').scrollTop=0;
  if(!s){$('.proof').textContent='无结构化证据。';return;}
  const terms=selected?(selected.head?[selected.head,selected.tail]:[selected.text]):
    s.analysis.flatMap(r=>(r.result?.entities||[]).map(e=>e.text));
  if(!selected)terms.push(...(s.text.match(/[$£€]\d[\d.,]*\s*(?:million|billion)?|\d+(?:\.\d+)?%/gi)||[]));
  const relation=selected?.head?'<div class="note"><strong>'+esc(selected.head+' → '+(rel[selected.relation]||selected.relation)+' → '+selected.tail)+'</strong><small>'+esc(selected.relation)+'</small></div>':'';
  $('.proof').innerHTML='<div class="intro"><div class="chipline"><strong>['+esc(s.id)+']</strong>'+esc(s.source)+'</div>'+
    '<blockquote lang="en">'+highlight(s.text,terms)+'</blockquote>'+relation+'<div class="hair"></div>'+
    s.analysis.map(r=>'<div class="micro">'+labels[r.task]+(r.note?' · '+esc(r.note):'')+'</div><div class="note">'+esc(describe(r))+'</div>').join('')+
    '<small class="caution">位置按提取文字计算。编号可定位，语义仍需人工核对。</small></div>';
  if(scroll&&root.clientWidth<681)$('.lens').scrollIntoView({block:'start'});
}
function page(){
  if(doc.legacy)tab=0;
  all('.track [data-tab]').forEach(b=>{b.setAttribute('aria-pressed',String(+b.dataset.tab===tab));b.disabled=doc.legacy&&+b.dataset.tab!==0;});
  $('.page').innerHTML='<div class="intro">'+[showDocument,analysis,graph][tab]()+'</div>';
  if($('#filter')){$('#filter').value=filter;$('#head').value=mainEntity;}
  showProof();
  if(doc.legacy)$('.proof').innerHTML='<small>旧版缓存仅保存原文和结果表，无法还原关系图。原文如下。</small><blockquote>'+esc(doc.preview)+'</blockquote>';
}
function renderReport(){
  historyMode(false);
  $('.welcome').hidden=true;$('.bench').hidden=false;
  $('.tagline').innerHTML='<span></span>'+(doc.demo?'NORTHSTAR GOLD　/　Q3 RESEARCH':'FINBRIEF　/　RESEARCH BRIEF');
  $('.mast h1').innerHTML=esc(doc.heading).replace(/(\d+(?:\.\d+)?%)/g,'<em>$1</em>');
  $('.smallline').innerHTML='<span class="sample">'+(doc.demo?'离线示例':cached?'本机缓存':'本次分析')+'</span>'+
    (doc.pages?' · '+Number(doc.pages)+' 页':'')+(segments.length?' · '+segments.length+' 个证据片段':'')+
    (doc.errors?' · '+Number(doc.errors)+' 项失败':'');
  $('.file').innerHTML='<div class="sheet">'+(/\.pdf$/i.test(doc.name)?'PDF':/\.docx$/i.test(doc.name)?'DOC':'TXT')+'</div><strong>'+esc(doc.name)+'</strong>';
  $('.sourceitems').innerHTML=segments.map((s,i)=>button('data-s="'+i+'"','<span>'+esc(s.id)+'</span>'+
    esc(s.name||s.source.split(' · ')[0]),'')).join('');
  const coords=[[698,132],[901,28],[935,77],[765,145]];
  $('.orbitkeys').hidden=false;
  $('.orbitkeys').innerHTML=segments.slice(0,4).map((s,i)=>button('data-s="'+i+'" style="left:'+coords[i][0]/10.24+'%;top:'+coords[i][1]/1.74+'%" aria-label="核对 '+esc(s.id)+'"','<span>'+esc(s.id)+' · '+esc(s.name||s.source.split(' · ')[0])+'</span>','')).join('');
  const notice=warning || (cached?'已读历史报告，未调用模型。证据位置取自原文件，设置变更须重新生成。':'');
  $('.notice').hidden=!notice;$('.notice').textContent=notice;
  $('[data-open="download"]').disabled=!doc.key;
  $('.footstatus').textContent=doc.demo||rows.some(r=>r.mode==='mock')?'模拟数据 · 未调用任何模型':cached?'本地记录 · '+doc.updated:doc.checked?'已通过真实模型健康检查':'连接未检查';
  $('[data-open="record"]').hidden=false;page();
}

function record(){
  const result=doc.legacy_table?doc.legacy_table.map(r=>'<p>'+esc(r.join(' · '))+'</p>').join(''):
    rows.map(r=>'<details><summary>'+esc(segments[r.i].id)+'　'+labels[r.task]+'　'+
      statusName[r.status]+(r.note?' · '+esc(r.note):'')+
      (r.mode==='real'&&r.latency_ms>0?'　'+Number(r.latency_ms)+' ms':'')+
      '</summary><pre>'+print(r)+'</pre></details>').join('');
  const raw=(doc.attempts||[]).map((r,j)=>'<details><summary>#'+(j+1)+'　'+esc(r.id)+'　'+
    esc(r.response.task)+'　'+esc(r.response.error?.code||r.response.status)+'</summary><pre>'+print(r)+'</pre></details>').join('');
  popup('处理记录','<small>'+esc(doc.demo?'模拟记录，无真实调用和耗时':doc.legacy_table?'历史明细，未保存结构化响应':'按执行顺序记录，耗时取自模型返回值')+
    '</small>'+result+(raw?'<h3>模型请求 · 含重试</h3>'+raw:''));
}
function openView(v){
  if(busy)return;
  switch(v){
    case 'desk': if(doc)renderReport();else inputView();break;
    case 'import':inputView();break;
    case 'fill':changeMode('text');txt.value='Gold prices rise as the dollar weakens.\nNorthstar Gold reported quarterly revenue of $112 million, up 12% year over year. The company was founded by Maya Chen and is headquartered in London.';controls();message('这是合成英文案例。分析此原文会调用真实服务，免调用体验请选“打开离线示例”。');break;
    case 'clear':changeMode(mode);break;
    case 'demo':message('正在加载本地示例…');send('demo');break;
    case 'recent':send('library');break;
    case 'record':record();break;
    case 'download':
      if(!doc.key)return;
      popup('导出简报','<small>'+(doc.demo?'文件包含模拟数据标记。':'报告包含原文位置，分享前请核对内容。')+'</small>'+
        [['pdf','PDF','阅读与演示'],['docx','Word','编辑与批注'],['json','JSON','结构化分析明细']].map(([ext,t,n])=>
          '<a class="download" href="/downloads/'+encodeURIComponent(doc.key)+'/'+ext+'" download><strong>'+t+'</strong> '+n+'　↓</a>').join('')+
        button('data-copy','复制简报正文'));
  }
}
function lineSelect(b) {
  const d=b.dataset;
  selected=d.edge!=null?edges[+d.edge]:d.entity!=null?entities[+d.entity]:null;
  ix=d.s!=null?+d.s:selected?selected.refs.find(i=>filter===''||i===+filter):
    (ix+Number(d.move)+segments.length)%segments.length;
  if(tab===2&&!selected&&filter!==''&&+filter!==ix){filter='';page();}
  showProof(true);
}
root.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(e.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  }
  if(!b)return;
  const d=b.dataset;
  if(d.tonepick)theme(d.tonepick);
  else if(d.close!=null)dialog.close();
  else if(d.copy!=null){
    try{
      await navigator.clipboard.writeText((doc.demo?'离线模拟 · ':'')+doc.heading+'\n\n'+
        doc.sections.map(([name,s])=>name+'\n'+s).join('\n\n')+'\n\n证据索引\n'+
        segments.map(s=>'['+s.id+'] '+s.source).join('\n'));
      b.textContent='已复制';
    }catch{b.textContent='无法复制，请手动选择正文';}
  }
  else if(busy)return;
  else if(d.get!=null){
    const item=visibleReports[+d.get];
    popup('下载报告','<p>'+esc(item.heading)+'</p>'+[['pdf','PDF 报告'],['docx','Word 报告'],['json','JSON 分析详情']].map(([ext,name])=>
      '<a class="download" href="/downloads/'+encodeURIComponent(item.key)+'/'+ext+'" download>'+name+' ↓</a>').join(''));
  }
  else if(d.remove!=null||d.bulk!=null){
    const items=d.bulk!=null?selection():[visibleReports[+d.remove]];
    if(items.length&&confirm('确认永久删除'+(items.length===1?'《'+items[0].heading+'》': '选中的 '+items.length+' 篇报告')+'及其本机分析明细？此操作无法撤销。')){
      send('remove_reports',{versions:Object.fromEntries(items.map(r=>[r.key,r.version]))});
    }
  }
  else if(d.open)openView(d.open);
  else if(d.input){if(mode!==d.input)changeMode(d.input);}
  else if(b.matches('.drop'))docInput.click();
  else if(b.matches('.submit'))submit();
  else if(b.matches('.back'))renderReport();
  else if(d.key||b.matches('.reopen')){dialog.close();send('open',{key:d.key||inspection.key});}
  else if(d.tab!=null){tab=Number(d.tab);selected=null;page();}
  else if(d.s!=null||d.move||d.edge!=null)lineSelect(b);
});
root.addEventListener('change',e=>{
  if(e.target===docInput)pick(docInput.files[0]);
  if(e.target.id==='filter'||e.target.id==='head'){
    if(e.target.id==='filter')filter=e.target.value;else mainEntity=e.target.value;
    selected=null;
    if(filter!=='')ix=+filter;
    page();
  }
});
txt.addEventListener('input',invalidate);
for(const kind of ['dragover','dragleave','drop'])$('.drop').addEventListener(kind,e=>{
  e.preventDefault();$('.drop').classList.toggle('over',kind==='dragover');
  if(kind==='drop')pick(e.dataTransfer.files[0]);
});
inputView();
if(new URLSearchParams(location.search).get('demo')==='1')openView('demo');
