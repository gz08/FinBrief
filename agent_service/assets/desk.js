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
const relationLabel = code => english ? code.replaceAll('_',' ') : rel[code]||code;
const translateShell = bindLanguage(root);
const motion=drawOptics(root,$,all);
attr.value='price_up';
document.documentElement.dataset.finbrief='day';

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
  $('.checkHint').hidden=!!inspection;
  $('.costHint').hidden=!inspection;
  const saved=inspection?.saved;
  $('.locale').disabled=busy;
  $('.meter').hidden=!busy;
  $('.submit').disabled=busy || !(file || txt.value.trim());
  $('.submit').textContent=!inspection?ui('检查材料'):saved?ui('重新生成'):ui('分析并生成简报');
  $('.reopen').hidden=!saved;
  $('.back').hidden=!doc;
  root.classList.toggle('busy',busy);
  for(const b of all('.welcome button:not(.submit),.welcome input,.welcome select,.welcome textarea,nav button,[data-open="record"]')) b.disabled=busy;
}
function invalidate() {inspection=null;message('');controls();}
function changeMode(next) {
  $('.folio text').textContent='PDF';$('.folio').classList.remove('word');
  linkedArticle=null;
  mode=next;file=null;docInput.value='';txt.value='';title.value='';attr.value='price_up';
  all('[data-input]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.input===mode)));
  $('.drop').hidden=mode!=='file';$('.paste').hidden=mode!=='text';
  $('.drop strong').textContent=ui('拖入或选择文档');
  invalidate();
}
function pick(f) {
  if(!f||busy)return;
  changeMode('file');
  if(!/\.(pdf|docx)$/i.test(f.name)){message(ui('只支持文字版 PDF 或 DOCX。'),true);return;}
  file=f;
  const word=/\.docx$/i.test(f.name);
  $('.folio text').textContent=word?'DOC':'PDF';
  $('.folio').classList.toggle('word',word);
  $('.drop strong').textContent=f.name;controls();
}
const archive=$('.archive'), searchBox=$('.archive input[type=search]');
let library=[], visibleReports=[];
const views = {};
let panel='', pendingOverview=false;
function syncPanel(){
  const paused=root.classList.contains('still');
  const toggle=$('.pauseFlow');
  toggle.textContent=paused?'▷':'Ⅱ';
  toggle.setAttribute('aria-label',ui(paused?'开启动效':'暂停动效'));
  for(const button of all('[data-lang]')) {
    button.disabled=busy;
    button.setAttribute('aria-pressed',String(root.lang===button.dataset.lang));
  }
  for(const button of all('nav button')){
    const selected=panel ? button.dataset.panel===panel :
      button.dataset.open===(archive.hidden?'desk':'recent');
    if(selected) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  for(const [name,view] of Object.entries(views)){
    const state=[english,root.dataset.tone==='night',paused || panel!==name];
    if(view.contentWindow?.prefs && view.dataset.settings!==String(state)){
      view.contentWindow.prefs(...state);
      view.dataset.settings=String(state);
    }
  }
}
function showPanel(name){
  if(busy)return;
  panel=name;
  const container=$('.views');
  container.hidden=!name;
  root.classList.toggle('hasPanel',!!name);
  if(!location.search) history.replaceState(null,'',location.pathname+(name?'#'+name:''));
  if(name && !views[name]){
    const view=document.createElement('iframe');
    views[name]=view;
    view.title=name==='overview'?'Research overview':'Gold market';
    view.src='/finbrief-assets/'+name+'.html';
    view.onload=()=>{
      if(name==='markets') view.contentWindow.sendNote=transferNote;
      syncPanel();
      if(name===panel && name==='overview') requestReports();
    };
    container.append(view);
  } else if(name==='overview' && views.overview.contentWindow.loadHistory) requestReports();
  for(const [id,v] of Object.entries(views)) v.hidden=id!==name;
  syncPanel();
}
function requestReports(){
  if(busy)return;
  pendingOverview=true;
  send('library');
}
let linkedArticle=null;
function transferNote(text,url){
  if(busy)return;
  if((file||txt.value.trim()) && !confirm(english?'Replace the current input?':'替换当前工作台材料？'))return;
  showPanel('');
  inputView();
  changeMode('text');
  txt.value=text;
  linkedArticle={text,url};
  controls();
  message(english?'RSS headline and excerpt only. Verify the source before analysis.':'已填入 RSS 标题与短摘录，未提交分析。请核对来源后再确认。');
}
new MutationObserver(syncPanel).observe(root,{attributes:true,attributeFilter:['class','data-tone','lang']});
syncPanel();
function historyMode(on){
  root.classList.remove('wideMap');
  archive.hidden=!on;
  if(!panel && !location.search && (on||location.hash==='#history')) {
    history.replaceState(null,'',location.pathname+(on?'#history':''));
  }
  if(panel)queueMicrotask(syncPanel);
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
  $('[data-bulk]').hidden=!picked.length;
  const count=visibleReports.length===library.length ? String(library.length) : visibleReports.length+' / '+library.length;
  $('.total').textContent=(english?count+(library.length===1?' report':' reports'):count+' 篇')+
    (picked.length?'　·　'+ui('已选')+' '+picked.length:'');
  return picked;
}
function archiveAction(index,action,label,path){
  const name=ui(label);
  return '<button class="neutral iconAction '+(action==='remove'?'danger':'')+'" data-'+action+'="'+index+
    '" title="'+name+'" aria-label="'+name+'"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg></button>';
}
function filterReports(){
  const words=searchBox.value.trim().toLowerCase().split(/\s+/);
  visibleReports=library.filter(r=>words.every(w=>r.heading.toLowerCase().includes(w)));
  $('.entries').innerHTML=visibleReports.map((r,i)=>
    '<div class="entry">'+"<input type=\"checkbox\" aria-label=\""+ui("选择 ")+esc(r.heading)+'" value="'+i+'">'+
    '<div><strong>'+esc(r.heading)+'</strong><small>'+esc(r.stamp)+'　'+esc(r.name)+'</small></div>'+
    '<div class="archivebar">'+button('data-key="'+esc(r.key)+'"',ui('在线浏览'),'neutral')+
    archiveAction(i,'get','下载','M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')+
    archiveAction(i,'remove','删除','M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7')+'</div></div>'
  ).join('')||'<div class="emptyArchive">'+
    '<svg width="64" height="58" viewBox="0 0 64 58" fill="none" stroke="currentColor" aria-hidden="true">'+
    '<path d="M7 39 32 27 57 39 32 51Z" opacity=".3"/><path d="M7 31 32 19 57 31 32 43Z" opacity=".6"/>'+
    '<path d="M7 23 32 11 57 23 32 35Z" fill="var(--surface-input)"/><path d="m23 24 6-3 5 1 7-4"/></svg>'+
    '<p role="status">'+(library.length?ui('未找到匹配的报告，请更换关键词。'):ui('还没有保存的报告。'))+'</p>'+
    (library.length?button('data-reset-search',ui('清空搜索'),'link'):button('data-open="import"',ui('新建研究')+' →','link'))+'</div>';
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
  $('.mast h1').textContent=ui('历史记录');
  $('.smallline').textContent=ui('每篇仅保留最新简报');
  $('.footstatus').textContent=ui('存储在本机');
  library=data.items;
  filterReports();
  if(data.removed.length)$('.total').textContent+=ui('　已删除 ')+data.removed.length+ui(' 篇');
}
function inputView() {
  historyMode(false);
  $('.welcome').hidden=false;$('.bench').hidden=true;
  $('.orbitkeys').hidden=true;$('.tagline').innerHTML='<span></span>FINBRIEF　/　RESEARCH DESK';
  $('.mast h1').innerHTML=ui("读懂金融原文，")+'<em>'+ui("核对每条结论")+'</em>';
  $('.smallline').textContent=ui('从英文原文到可溯源的中文简报');
  $('.footstatus').textContent=ui('模型连接未检查');
  $('[data-open="record"]').hidden=true;controls();
}
function send(action, data={}) {
  if(!busy)$('.meter div').style.width='4%';
  busy=true;controls();
  trigger('submit',{...data,action,request:++request});
}
async function submit() {
  if(busy)return;
  const prev=inspection?.saved;
  if(prev && !confirm(ui('这会重新调用专业模型和 DeepSeek，可能产生费用。成功后替换旧报告，继续吗？')))return;
  if(!busy)$('.meter div').style.width='4%';
  busy=true;controls();
  try {
    message(inspection?ui('正在核对本机缓存…'):ui('正在本地检查材料…'));
    const path=file?(inspection?.path || (await upload(file)).path):null;
    if(file&&!path)throw Error();
    const action=!inspection?'inspect':prev?'regenerate':'analyze';
    if(path)filePath=path;
    send(action,{text:txt.value,path,title:title.value,attribute:attr.value,
                 key:inspection?.key,previous:prev?.updated});
  } catch {
    busy=false;controls();message(ui('文件上传失败，请检查本地连接后重选文档。'),true);
  }
}
let filePath=null;
function withUnit(n,cn,unit){
  return n+' '+(english ? unit+(Number(n)===1?'':'s') : cn);
}
function describeInspection(data){
    const saved=data.saved;
    const info=(data.pages?withUnit(data.pages,'页','page')+' · ':'')+withUnit(data.count,'个片段','passage')+(english?'. ':'。')+(data.first?ui('首行符合黄金标题规则。'):'');
    message(info+(saved?ui(' 命中 ')+saved.updated+ui(' 保存的「')+saved.source+ui('」，属性 ')+saved.attribute+ui('。原报告使用原文件位置，修改标题或属性后请重新生成。'):ui(' 材料已就绪。')));
}
watch('value',()=>{
  if(!props.value)return;
  const data=JSON.parse(props.value);
  if(data.request!=null && data.request!==request)return;
  if(data.kind==='progress'){
    const stage=data.message, segment=stage.match(/(\d+)\/(\d+)$/);
    const step=segment ? 8+67*(+segment[1]-1)/+segment[2] :
      ({'正在读取原文':5,'正在综合各片段':78,'正在生成下载文件':92,'保存简报和明细':98}[stage]||4);
    $('.meter div').style.width=step+'%';
    message(english&&segment?'Analyzing passage '+segment[0]:ui(stage));return;
  }
  busy=false;controls();
  if (pendingOverview) {
    pendingOverview=false;
    views.overview.contentWindow.loadHistory(data.kind==='library' ? data.items : null);
    return;
  }
  if(data.kind==='error'){
    if($('.welcome').hidden)popup(ui('未能完成操作'),'<p>'+esc(data.message)+'</p>');
    else {inspection=null;controls();message(data.message,true);}
    return;
  }
  if(data.kind==='inspect'){
    inspection={...data,path:file?filePath:null};controls();
    describeInspection(inspection);
  } else if(data.kind==='library'){
    showHistory(data);
  } else if(data.kind==='report'){
    message('');
    doc=data.doc;warning=data.warning||'';cached=!!data.cached;tab=0;
    ix=doc.demo?1:0;filter='';selected=null;mainEntity='';graphPage=0;
    if(!doc.demo && !cached)inspection=null;
    prepare();
    if(linkedArticle && !doc.demo && !doc.errors && doc.sections?.length &&
       rows.some(r=>r.mode==='real' && r.status==='success') &&
       segments.map(s=>s.text).join(' ').replace(/\s+/g,' ').trim()===linkedArticle.text.replace(/\s+/g,' ').trim()){
      views.markets?.contentWindow?.receiveBrief?.(linkedArticle.url,doc.sections[0][1]);
    }
    if(doc.demo&&new URLSearchParams(location.search).get('view')==='graph'&&edges.length){
      tab=2;selected=edges[0];ix=selected.refs[0];
    }
    renderReport();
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
      return i===undefined?'<span class="badref">'+esc(v)+ui(" 编号不存在")+'</span>':ref(i);
    }
    return v.endsWith('%')?'<span class="highlight">'+esc(v)+'</span>':esc(v);
  }).join('');
}
function showDocument(){
  const credit=doc.demo||rows.some(r=>r.mode==='mock')?ui('离线模拟 · 未调用任何模型'):cached?ui('本机缓存 · ')+doc.updated:ui('DeepSeek 综合 · 关键结论请核实');
  if(!doc.sections.length)return '<p>'+ui("简报未生成。可查看已经返回的四维结果及证据。")+'</p>';
  return doc.sections.map(([name,body],i)=>'<section class="story"><div class="linehead"><span>'+
    String(i+1).padStart(2,'0')+'</span><h3>'+esc(name)+'</h3></div><p>'+inline(body)+'</p></section>').join('')+
    '<div class="credit">'+esc(credit)+'</div>';
}
function describe(r) {
  if(r.status!=='success')return (ui(statusName[r.status])||ui('未返回'))+' · '+(r.error?.message||r.error?.code||'');
  const d=r.result;
  if(r.task==='headline')return (Array.from(attr.options).find(o=>o.value===d.attribute)?.text||d.attribute)+'？ '+(d.value==='yes'?ui('是'):ui('否'));
  if(r.task==='sentiment')return english?ui(moods[d.label]):moods[d.label]+' · '+d.label;
  if(r.task==='ner')return d.entities.map(e=>e.text+'（'+ui(kinds[e.type])+'）').join('、')||ui('已完成，未提取到实体');
  return d.triples.map(t=>t.head+' → '+(relationLabel(t.relation))+' → '+t.tail).join('；')||ui('已完成，未提取到关系');
}
function analysis(){
  const by=t=>rows.filter(r=>r.task===t);
  const count=t=>by(t).filter(r=>r.status==='success').length;
  const h=by('headline')[0];
  const sentiment=Object.entries(moods).map(([id,name])=>{
    const hits=by('sentiment').filter(r=>r.result?.label===id);
    return '<div class="mood"><strong>'+ui(name)+' '+hits.length+'</strong><span>'+hits.map(r=>ref(r.i)).join(' ')+'</span></div>';
  }).join('');
  return '<h3>'+ui("黄金标题")+'</h3><p>'+(h?esc(describe(h))+(h.status==='success'?ref(h.i):''):ui('未收到记录'))+
    '</p><h3>'+ui("情绪研判")+'</h3><small>'+ui("按成功文本段计数，含重试子段")+'</small>'+sentiment+
    '<h3>'+ui("关键主体 · ")+entities.length+'</h3><div class="entitylist">'+(entities.map((e,j)=>
      '<div><strong>'+esc(e.text)+'</strong> <small>'+ui(kinds[e.type])+'</small> '+refs(e,'data-entity="'+j+'"')+'</div>').join('')||
      (count('ner')?ui('成功片段未提取到实体'):ui('没有成功的实体分析')))+
    '</div><h3>'+ui("金融关联")+'</h3>'+button('data-tab="2"',ui('查看 ')+edges.length+ui(' 条有向关系 ↗'),'link')+
    (doc.errors?'<p>'+ui("有 ")+Number(doc.errors)+ui(" 项失败，详见处理记录。")+'</p>':'');
}
let graphPage=0;
function graph(){
  if(!edges.length)return '<p>'+(rows.some(r=>r.task==='finred'&&r.status==='success')?
    ui('已完成的片段未提取到关系。'):ui('关系分析未成功或缺少数据。'))+'</p>';
  const matching=edges.filter(e=>filter===''||e.refs.includes(Number(filter)));
  const heads=[...new Set(matching.map(e=>e.head))];
  if(!heads.includes(mainEntity))mainEntity=heads[0]||'';
  const adjacent=matching.filter(e=>e.head===mainEntity);
  const filters='<div class="filters"><label>'+ui("证据")+'<select id="filter">'+opt('',ui('全部片段'))+
    segments.map((s,i)=>opt(i,s.id)).join('')+'</select></label><label>'+ui("主体")+'<select id="head">'+
    heads.map(v=>opt(v,v)).join('')+'</select></label></div>';
  if(!matching.length)root.classList.remove('wideMap');
  if(!matching.length)return filters+'<p>'+ui("此片段没有可展示的三元组。请查看该片段的任务状态。")+'</p>';
  // Keep the entire ledger below the map. Group by subject and paginate dense networks.
  const pages=Math.ceil(adjacent.length/4);
  graphPage=Math.min(graphPage,pages-1);
  const links=adjacent.slice(graphPage*4,graphPage*4+4);
  const sources=e=>filter===''?e.refs:[Number(filter)];
  const count=new Set(adjacent.flatMap(sources)).size;
  const paths={
    person:'M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0 M4 21v-2q0-5 8-5t8 5v2',
    location:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
    organization:'M2 21H22 M5 21V4H15V21 M15 10H20V21 M8 8h4M8 12h4M8 16h4',
    entity:'M12 2L22 12L12 22L2 12Z M9 12H15'
  };
  function icon(name){
    const type=entities.find(e=>e.text===name)?.type;
    return '<svg class="entityIcon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+(paths[type]||paths.entity)+'"/></svg>';
  }
  function node(e){
    const attr='data-edge="'+edges.indexOf(e)+'"';
    const type=entities.find(item=>item.text===e.tail)?.type;
    const label=ui(kinds[type]||(english?'Entity':'实体'));
    return '<div class="satellite" data-kind="'+esc(type||'entity')+'"><div class="kindLabel">'+esc(label)+'</div>'+button(attr,icon(e.tail)+'<span><small>'+
      esc(relationLabel(e.relation))+'</small><strong>'+esc(e.tail)+'</strong></span>','target')+
      '<div class="citations">'+sources(e).map(i=>ref(i,attr)).join(' ')+'</div></div>';
  }
  const pager=pages>1?'<div class="mapPages">'+button('data-map="-1" aria-label="'+(english?'Previous':'上一组')+'"','‹')+
    (graphPage+1)+' / '+pages+button('data-map="1" aria-label="'+(english?'Next':'下一组')+'"','›')+'</div>':'';
  const cut=Math.ceil(links.length/2);
  const metrics=[
    [new Set(adjacent.map(e=>e.tail)).size,english?'Related entities':'关联对象'],
    [adjacent.length,english?'Directed links':'有向关系'],
    [count,english?'Source passages':'证据片段']
  ];
  return '<div class="mapTitle"><span>ENTITY INTELLIGENCE</span>'+
    button('data-expand aria-pressed="'+root.classList.contains('wideMap')+'"',
      root.classList.contains('wideMap')?(english?'↙ Restore':'↙ 收起视图'):(english?'↗ Expand':'↗ 展开视图'),'mapZoom')+'</div>'+
    filters+'<div class="mapBar">'+metrics.map(([value,name])=>'<span><b>'+String(value).padStart(2,'0')+'</b>'+name+'</span>').join('')+pager+'</div>'+
    '<div class="atlas"><svg class="wires" aria-hidden="true"></svg>'+
    '<div class="satRow">'+links.slice(0,cut).map(node).join('')+'</div>'+
    '<div class="issuer"><i aria-hidden="true"></i>'+icon(mainEntity)+'<strong>'+esc(mainEntity)+'</strong></div>'+
    (links.length>cut?'<div class="satRow">'+links.slice(cut).map(node).join('')+'</div>':'')+'</div>'+
    '<details class="ledger"><summary>'+ui('关系清单 · 保留全部来源')+' ('+matching.length+')</summary>'+
    matching.map(e=>'<p>'+esc(e.head+' → '+relationLabel(e.relation)+' → '+e.tail)+' '+
      e.refs.map(i=>ref(i,'data-edge="'+edges.indexOf(e)+'"')).join(' ')+'</p>').join('')+'</details>';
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
  const host=$('.atlas').getBoundingClientRect(),hub=$('.issuer').getBoundingClientRect();
  const x=hub.left+hub.width/2-host.left,y=hub.top+hub.height/2-host.top;
  svg.setAttribute('width',host.width);svg.setAttribute('height',host.height);
  svg.innerHTML='<defs><marker id="edge-tip" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="var(--accent)"/></marker></defs>'+
    all('.atlas .target').map(b=>{
      const r=b.closest('.satellite').getBoundingClientRect(),above=r.top<hub.top;
      const end=r.left+r.width/2-host.left,top=(above?r.bottom+3:r.top-3)-host.top;
      const mid=(x+end)/2, bend=above?-8:8;
      const active=b.getAttribute('aria-pressed')==='true';
      const d='M'+x+' '+y+' C'+mid+' '+(y+bend)+' '+end+' '+(top-3*bend)+' '+end+' '+top;
      return '<g class="'+(active?'route hot':'route')+'"><path marker-end="url(#edge-tip)" class="wire" d="'+d+'"/>'+
        '<path class="spark" pathLength="100" d="'+d+'"/></g>';
    }).join('');
}
root.addEventListener('keydown',e=>{
  if(!e.target.matches('.satellite .target'))return;
  const delta={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key];
  if(!delta)return;
  e.preventDefault();
  const nodes=all('.satellite .target');
  nodes[(nodes.indexOf(e.target)+nodes.length+delta)%nodes.length].focus();
});
new ResizeObserver(routeEdges).observe($('.page'));
function showProof(scroll=false){
  const s=segments[ix];
  all('[data-s]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.s)===ix)));
  all('.target').forEach(b=>b.setAttribute('aria-pressed',String(edges[b.dataset.edge]===selected)));
  routeEdges();
  $('.rail').hidden=segments.length<2;
  $('.proof').scrollTop=0;
  if(!s){$('.proof').textContent=ui('无结构化证据。');return;}
  const terms=selected?(selected.head?[selected.head,selected.tail]:[selected.text]):
    s.analysis.flatMap(r=>(r.result?.entities||[]).map(e=>e.text));
  if(!selected)terms.push(...(s.text.match(/[$£€]\d[\d.,]*\s*(?:million|billion)?|\d+(?:\.\d+)?%/gi)||[]));
  const relation=selected?.head?'<div class="note"><strong>'+esc(selected.head+' → '+(relationLabel(selected.relation))+' → '+selected.tail)+'</strong><small>'+esc(selected.relation)+'</small></div>':'';
  $('.proof').innerHTML='<div class="intro"><div class="chipline"><strong>['+esc(s.id)+']</strong>'+esc(sourceLocation(s.source))+'</div>'+
    '<blockquote lang="en">'+highlight(s.text,terms)+'</blockquote>'+relation+'<div class="hair"></div>'+
    s.analysis.map(r=>'<div class="micro">'+ui(labels[r.task])+(r.note?' · '+esc(r.note):'')+'</div><div class="note">'+esc(describe(r))+'</div>').join('')+
    '<small class="caution">'+ui("位置按提取文字计算。编号可定位，语义仍需人工核对。")+'</small></div>';
  if(scroll&&root.clientWidth<681)$('.lens').scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'});
}
function mapWidth(on){
  root.classList.toggle('wideMap',on);
  const control=$('[data-expand]');
  if(control){
    control.setAttribute('aria-pressed',String(on));
    control.textContent=on?(english?'↙ Restore':'↙ 收起视图'):(english?'↗ Expand':'↗ 展开视图');
  }
  routeEdges();
}
root.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!dialog.open)mapWidth(false);
});
function page(){
  if(tab!==2)root.classList.remove('wideMap');
  if(doc.legacy)tab=0;
  all('.track [data-tab]').forEach(b=>{b.setAttribute('aria-pressed',String(+b.dataset.tab===tab));b.disabled=doc.legacy&&+b.dataset.tab!==0;});
  $('.page').innerHTML='<div class="intro">'+[showDocument,analysis,graph][tab]()+'</div>';
  if($('#filter')){$('#filter').value=filter;$('#head').value=mainEntity;}
  showProof();
  if(doc.legacy)$('.proof').innerHTML='<small>'+ui("旧版缓存仅保存原文和结果表，无法还原关系图。原文如下。")+'</small><blockquote>'+esc(doc.preview)+'</blockquote>';
}
function renderReport(){
  historyMode(false);
  $('.welcome').hidden=true;$('.bench').hidden=false;
  $('.tagline').innerHTML='<span></span>'+(doc.demo?'NORTHSTAR GOLD　/　Q3 RESEARCH':'FINBRIEF　/　RESEARCH BRIEF');
  $('.mast h1').innerHTML=esc(doc.heading).replace(/(\d+(?:\.\d+)?%)/g,'<em>$1</em>');
  $('.smallline').innerHTML='<span class="sample">'+(doc.demo?ui('离线示例'):cached?ui('本机缓存'):ui('本次分析'))+'</span>'+
    (doc.pages?' · '+withUnit(Number(doc.pages),'页','page'):'')+(segments.length?' · '+withUnit(segments.length,'个证据片段','passage'):'')+
    (doc.errors?' · '+Number(doc.errors)+ui(' 项失败'):'');
  $('.file').classList.toggle('pdf',/\.pdf$/i.test(doc.name));
  $('.file').innerHTML='<div class="sheet">'+(/\.pdf$/i.test(doc.name)?'PDF':/\.docx$/i.test(doc.name)?'DOC':'TXT')+'</div><strong>'+esc(doc.name)+'</strong>';
  $('.sourceitems').innerHTML=segments.map((s,i)=>button('data-s="'+i+'"','<span>'+esc(s.id)+'</span>'+
    esc(s.name?ui(s.name):sourceLocation(s.source).split(' · ')[0]),'')).join('');
  $('.orbitkeys').hidden=false;
  $('.orbitkeys').innerHTML=segments.slice(0,4).map((s,i)=>
    button('data-s="'+i+'" aria-label="'+ui("核对 ")+esc(s.id)+'"',esc(s.id),'ref')).join('');
  const notice=warning || (cached?ui('已读历史报告，未调用模型。证据位置取自原文件，设置变更须重新生成。'):'');
  $('.notice').hidden=!notice;$('.notice').textContent=notice;
  $('[data-open="download"]').disabled=!doc.key;
  $('.footstatus').textContent=doc.demo||rows.some(r=>r.mode==='mock')?ui('模拟数据 · 未调用任何模型'):cached?ui('本地记录 · ')+doc.updated:doc.checked?ui('已通过真实模型健康检查'):ui('连接未检查');
  $('[data-open="record"]').hidden=false;page();
}

function record(){
  const result=doc.legacy_table?doc.legacy_table.map(r=>'<p>'+esc(r.join(' · '))+'</p>').join(''):
    rows.map(r=>'<details><summary>'+esc(segments[r.i].id)+'　'+ui(labels[r.task])+'　'+
      ui(statusName[r.status])+(r.note?' · '+esc(r.note):'')+
      (r.mode==='real'&&r.latency_ms>0?'　'+Number(r.latency_ms)+' ms':'')+
      '</summary><pre>'+print(r)+'</pre></details>').join('');
  const raw=(doc.attempts||[]).map((r,j)=>'<details><summary>#'+(j+1)+'　'+esc(r.id)+'　'+
    esc(r.response.task)+'　'+esc(r.response.error?.code||r.response.status)+'</summary><pre>'+print(r)+'</pre></details>').join('');
  popup(ui('处理记录'),'<small>'+esc(doc.demo?ui('模拟记录，无真实调用和耗时'):doc.legacy_table?ui('历史明细，未保存结构化响应'):ui('按执行顺序记录，耗时取自模型返回值'))+
    '</small>'+result+(raw?'<h3>'+ui("模型请求 · 含重试")+'</h3>'+raw:''));
}
function openView(v){
  if(busy)return;
  switch(v){
    case 'desk': if(doc)renderReport();else inputView();break;
    case 'import':inputView();break;
    case 'fill':changeMode('text');txt.value='Gold prices rise as the dollar weakens.\nNorthstar Gold reported quarterly revenue of $112 million, up 12% year over year. The company was founded by Maya Chen and is headquartered in London.';controls();message(ui('示例文本也会调用真实模型。免调用请选择「离线示例」。'));break;
    case 'clear':changeMode(mode);break;
    case 'demo':message(ui('正在加载本地示例…'));send('demo');break;
    case 'recent':send('library');break;
    case 'record':record();break;
    case 'download':
      if(!doc.key)return;
      popup(ui('导出简报'),'<small>'+(doc.demo?ui('文件包含模拟数据标记。'):ui('报告包含原文位置，分享前请核对内容。'))+'</small>'+
        [['pdf','PDF',ui('阅读与演示')],['docx','Word',ui('编辑与批注')],['json','JSON',ui('结构化分析明细')]].map(([ext,t,n])=>
          '<a class="download" href="/downloads/'+encodeURIComponent(doc.key)+'/'+ext+'" download><strong>'+t+'</strong> '+n+'　↓</a>').join('')+
        button('data-copy',ui('复制简报正文')));
  }
}
function lineSelect(b) {
  const d=b.dataset;
  selected=d.edge!=null?edges[+d.edge]:d.entity!=null?entities[+d.entity]:null;
  ix=d.s!=null?+d.s:selected?selected.refs.find(i=>filter===''||i===+filter):
    (ix+Number(d.move)+segments.length)%segments.length;
  if(selected?.head&&b.closest('.ledger')){
    if(filter!==''&&+filter!==ix)filter='';
    mainEntity=selected.head;
    graphPage=Math.floor(edges.filter(e=>e.head===mainEntity&&(filter===''||e.refs.includes(+filter))).indexOf(selected)/4);
    page();$('.ledger').open=true;routeEdges();
  }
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
  if (d.resetSearch!=null) {
    searchBox.value='';
    filterReports();
    searchBox.focus();
    return;
  }
  if (d.panel) return showPanel(d.panel);
  if (b.matches('.pauseFlow')) return $('.freeze').click();
  if (d.lang) {
    if (root.lang!==d.lang) $('.locale').click();
    return;
  }
  if (b.closest('nav') && !busy && panel) {
    showPanel('');
    if (d.open==='desk' && archive.hidden) return;
  }
  if(b.matches('.locale')){
    const checked=all('.entries input:checked').map(el=>el.value);
    english=!english;
    translateShell();motion.refresh();
    try{localStorage.setItem('finbrief.lang',root.lang);}catch{}
    if(!archive.hidden){
      showHistory({items:library,removed:[]});
      for(const el of all('.entries input'))el.checked=checked.includes(el.value);
      selection();
    }else if(!$('.bench').hidden){
      const expanded=root.classList.contains('wideMap');
      renderReport();
      if(expanded)mapWidth(true);
    }
    else {
      inputView();
      $('.drop strong').textContent=file?.name||ui('拖入或选择文档');
      if(inspection)describeInspection(inspection);
    }
    return;
  }
  if(d.close!=null)dialog.close();
  else if(d.copy!=null){
    try{
      await navigator.clipboard.writeText((doc.demo?'离线模拟 · ':'')+doc.heading+'\n\n'+
        doc.sections.map(([name,s])=>name+'\n'+s).join('\n\n')+'\n\n证据索引\n'+
        segments.map(s=>'['+s.id+'] '+s.source).join('\n'));
      b.textContent=ui('已复制');
    }catch{b.textContent=ui('无法复制，请手动选择正文');}
  }
  else if(busy)return;
  else if(d.get!=null){
    const item=visibleReports[+d.get];
    popup(ui('下载报告'),'<p>'+esc(item.heading)+'</p>'+[['pdf',ui('PDF 报告')],['docx',ui('Word 报告')],['json',ui('JSON 分析详情')]].map(([ext,name])=>
      '<a class="download" href="/downloads/'+encodeURIComponent(item.key)+'/'+ext+'" download>'+name+' ↓</a>').join(''));
  }
  else if(d.remove!=null||d.bulk!=null){
    const items=d.bulk!=null?selection():[visibleReports[+d.remove]];
    if(items.length&&confirm(ui('确认永久删除')+(items.length===1?'《'+items[0].heading+'》': ui('选中的 ')+items.length+ui(' 篇报告'))+ui('及其本机分析明细？此操作无法撤销。'))){
      send('remove_reports',{versions:Object.fromEntries(items.map(r=>[r.key,r.version]))});
    }
  }
  else if(d.open)openView(d.open);
  else if(d.input){if(mode!==d.input)changeMode(d.input);}
  else if(b.matches('.drop'))docInput.click();
  else if(b.matches('.submit'))submit();
  else if(b.matches('.back'))renderReport();
  else if(d.key||b.matches('.reopen')){dialog.close();send('open',{key:d.key||inspection.key});}
  else if(d.expand!=null)mapWidth(!root.classList.contains('wideMap'));
  else if(d.map!=null){
    const total=edges.filter(e=>e.head===mainEntity&&(filter===''||e.refs.includes(+filter))).length;
    const pages=Math.ceil(total/4);
    graphPage=(graphPage+Number(d.map)+pages)%pages;selected=null;page();
    $('.mapPages [data-map="'+d.map+'"]').focus({preventScroll:true});
  }
  else if(d.tab!=null){tab=Number(d.tab);selected=null;page();}
  else if(d.s!=null||d.move||d.edge!=null)lineSelect(b);
});
root.addEventListener('change',e=>{
  if(e.target===docInput)pick(docInput.files[0]);
  if(e.target.id==='filter'||e.target.id==='head'){
    graphPage=0;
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
const reduced=()=>root.classList.contains('still')||matchMedia('(prefers-reduced-motion: reduce)').matches;
root.addEventListener('click',event=>{
  const summary=event.target.closest('summary');
  if(!summary||reduced())return;
  const panel=summary.parentElement;
  event.preventDefault();
  if(panel.getAnimations().some(a=>a.id==='fold'))return;
  const opening=!panel.open, from=panel.offsetHeight;
  panel.open=!panel.open;
  const to=panel.offsetHeight;
  panel.open=true;
  const anim=panel.animate([{height:from+'px',overflow:'hidden'},{height:to+'px',overflow:'hidden'}],
    {id:'fold',duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});
  anim.onfinish=()=>{panel.open=opening;};
});
const initialHash=location.hash;
translateShell();motion.refresh();
inputView();
if(new URLSearchParams(location.search).get('demo')==='1')openView('demo');
else if (['overview','markets'].includes(location.hash.slice(1))) showPanel(location.hash.slice(1));
else if (initialHash==='#history') openView('recent');
