// Gradio HTML supplies element, props, watch, upload and trigger.
// Interpolate only escaped plain text. Identifiers sent by the UI are numeric indexes.
const root = element.querySelector('#icefin');
const $ = selector => root.querySelector(selector);
const all = selector => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const print = v => esc(JSON.stringify(v, null, 2));
const button = (attr, label, cls='neutral') => '<button class="'+cls+'" '+attr+'>'+label+'</button>';
const dialog = $('.popup');
const docInput = $('#fb-file');
const txt = $('#fb-text');
const title = $('#fb-title');
const headlineLabels={price:'涉及金价',price_up:'价格上涨',price_constant:'价格持平',price_down:'价格下跌',
  price_past:'过去价格',price_future:'未来价格',event_past:'过去事件',event_future:'未来事件',gold_asset_comparison:'资产比较'};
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
let selected=null, warning='', cached=false;
let rows=[], edges=[], entities=[], segments=[], index=new Map();
const relationLabel = code => english ? code.replaceAll('_',' ') : rel[code]||code;
const translateShell = bindLanguage(root);
const motion=drawOptics(root,$,all);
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
  for(const b of all('.welcome button:not(.submit),.welcome input,.welcome select,.welcome textarea,nav button,.historyLink,[data-open="record"]')) b.disabled=busy;
}
function invalidate() {inspection=null;message('');controls();}
function changeMode(next) {
  $('.folio text').textContent='PDF';$('.folio').classList.remove('word');
  linkedArticle=null;
  mode=next;file=null;docInput.value='';txt.value='';title.value='';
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
let panel='';
function syncPanel(){
  const paused=root.classList.contains('still');
  const toggle=$('.pauseFlow');
  toggle.textContent=paused?'▷':'Ⅱ';
  toggle.setAttribute('aria-label',ui(paused?'开启动效':'暂停动效'));
  for(const button of all('[data-lang]')) {
    button.disabled=busy;
    button.setAttribute('aria-pressed',String(root.lang===button.dataset.lang));
  }
  for(const button of all('nav button,.historyLink')){
    const selected=panel ? button.dataset.panel===panel :
      button.dataset.open===(!archive.hidden?'recent':tab===1?'source':tab===2?'overview':'desk');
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
  closeEntityCard();
  panel=name;
  const container=$('.views');
  container.hidden=!name;
  root.classList.toggle('hasPanel',!!name);
  if(!location.search) history.replaceState(null,'',location.pathname+(name?'#'+name:''));
  if(name && !views[name]){
    const view=document.createElement('iframe');
    views[name]=view;
    view.title='Gold market';
    view.src='/finbrief-assets/'+name+'.html';
    view.onload=()=>{
      if(name==='markets') view.contentWindow.sendNote=transferNote;
      syncPanel();
    };
    container.append(view);
  }
  for(const [id,v] of Object.entries(views)) v.hidden=id!==name;
  syncPanel();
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
  archive.hidden=!on;
  if(!panel && !location.search && (on||location.hash==='#history')) {
    history.replaceState(null,'',location.pathname+(on?'#history':''));
  }
  syncPanel();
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
  closeEntityCard();
  if(data.removed.includes(doc?.key)){doc=null;segments=[];rows=[];edges=[];entities=[];$('.page').replaceChildren();$('.proof').replaceChildren();}
  if(data.removed.includes(inspection?.key))inspection=null;
  controls();historyMode(true);
  root.classList.remove('readingSource','overviewMode');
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
  closeEntityCard();
  tab=0;historyMode(false);
  root.classList.remove('readingSource','overviewMode');
  $('.welcome').hidden=false;$('.bench').hidden=true;
  $('.orbitkeys').hidden=true;$('.tagline').innerHTML='<span></span>FINBRIEF　/　RESEARCH DESK';
  $('.mast h1').textContent=ui('新建研究简报');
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
    send(action,{text:txt.value,path,title:title.value,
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
    message(info+(saved?ui(' 命中 ')+saved.updated+ui(' 保存的「')+saved.source+'」。'+
      (saved.attribute==='all'?ui('原报告使用原文件位置，修改标题后请重新生成。'):ui('历史报告仅检测单项标题属性，重新生成可检测全部九项。')):ui(' 材料已就绪。')));
}
watch('value',()=>{
  if(!props.value)return;
  const data=JSON.parse(props.value);
  if(data.request!=null && data.request!==request)return;
  if(data.kind==='progress'){
    const stage=data.message, segment=stage.match(/(\d+)\/(\d+)$/);
    const titleStep=stage.includes('黄金标题属性');
    const step=segment ? (titleStep?2+6*(+segment[1]-1)/+segment[2]:8+67*(+segment[1]-1)/+segment[2]) :
      ({'正在读取原文':5,'正在综合各片段':78,'正在生成下载文件':92,'保存简报和明细':98}[stage]||4);
    $('.meter div').style.width=step+'%';
    message(english&&segment?(titleStep?'Analyzing headline attributes ':'Analyzing passage ')+segment[0]:ui(stage));return;
  }
  busy=false;controls();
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
    ix=doc.demo?1:0;selected=null;
    if(!doc.demo && !cached)inspection=null;
    prepare();
    if(linkedArticle && !doc.demo && !doc.errors && doc.sections?.length &&
       rows.some(r=>r.mode==='real' && r.status==='success') &&
       (doc.evidence||[]).map(s=>s.text).join(' ').replace(/\s+/g,' ').trim()===linkedArticle.text.replace(/\s+/g,' ').trim()){
      views.markets?.contentWindow?.receiveBrief?.(linkedArticle.url,doc.sections[0][1]);
    }
    if(doc.demo&&new URLSearchParams(location.search).get('view')==='graph'&&edges.length){
      tab=1;selected=edges[0];ix=selected.refs[0];
    }
    renderReport();
  }
});
function prepare(){
  const original=doc.evidence||[];
  const titled=original.find(s=>s.analysis.some(r=>r.task==='headline'&&r.status!=='not_applicable'));
  const headline=titled?.analysis.find(r=>r.task==='headline');
  const titleText=headline?.source_text||doc.resolved_title||doc.title||'';
  const canSeparate=titled&&titleText&&titled.text.includes(titleText);
  const titleOnly=canSeparate&&titled.text.trim()===titleText.trim();
  const titleSegment=canSeparate?{
    ...titled,id:'T1',originalId:titled.id,text:titleText,source:headline.source||titled.source,
    analysis:titleOnly?titled.analysis:titled.analysis.filter(r=>r.task==='headline')
  }:null;
  const body=[];
  for(const s of original){
    if(titleOnly&&s===titled)continue;
    const splitTitle=canSeparate&&s===titled;
    body.push({...s,id:'S'+(body.length+1),originalId:s.id,
      text:splitTitle?s.text.replace(titleText,''):s.text,
      analysis:splitTitle?s.analysis.filter(r=>r.task!=='headline'):s.analysis,
      sharedTitle:splitTitle});
  }
  segments=titleSegment?[titleSegment,...body]:body;
  index=new Map();
  segments.forEach((segment,i)=>{
    const list=index.get(segment.originalId)||[];
    list.push(i);index.set(segment.originalId,list);
  });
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
function visibleRefs(id,task){
  const refs=index.get(id)||[];
  if(refs.length<=1||!task)return refs;
  return refs.filter(i=>task==='headline'?segments[i].id==='T1':segments[i].id!=='T1');
}
function inline(text){
  return String(text).split(/(\[S\d+\]|\d+(?:\.\d+)?%)/g).map(v=>{
    if(/^\[S\d+\]$/.test(v)){
      const refs=visibleRefs(v.slice(1,-1));
      if(doc.legacy)return esc(v);
      return refs.length?refs.map(i=>ref(i)).join(' '):'<span class="badref">'+esc(v)+ui(" 编号不存在")+'</span>';
    }
    return v.endsWith('%')?'<span class="highlight">'+esc(v)+'</span>':esc(v);
  }).join('');
}
function briefLines(body){
  return String(body).split(/\r?\n/).map(line=>line.trim().replace(/^[-•]\s*/, '')).filter(Boolean);
}
function metricCards(body){
  const cards=[],notes=[];
  for(const line of briefLines(body)){
    const match=line.match(/^([^：:\n]{1,45})[：:]\s*(.+)$/);
    if(!match){notes.push(line);continue;}
    const [rawValue,...details]=match[2].split(/[；;]/);
    const citations=rawValue.match(/\[S\d+\]/g)||[];
    const value=rawValue.replace(/\[S\d+\]/g,'').trim().replace(/[。]$/,'');
    if(!/\d/.test(value)||value.length>45){notes.push(line);continue;}
    const context=[details.join('；'),citations.join(' ')].filter(Boolean).join(' ');
    cards.push('<article class="briefMetric"><span class="metricName">'+esc(match[1].trim())+'</span><strong class="metricValue">'+esc(value)+'</strong>'+
      (context?'<div class="metricContext">'+inline(context)+'</div>':'')+'</article>');
  }
  return (cards.length?'<div class="briefMetrics">'+cards.join('')+'</div>':'')+
    notes.map(line=>'<p class="metricNote">'+inline(line)+'</p>').join('');
}
function briefSection(name,body){
  const aliases={'执行摘要':'核心摘要','关键数据与口径':'关键数据','四维模型解读':'综合研判'};
  const heading=aliases[name]||name;
  let kind='',content='<p>'+inline(body)+'</p>';
  if(heading==='核心摘要')kind=' briefSummary';
  else if(heading==='关键数据'){
    kind=' briefData';content=metricCards(body);
  }else if(heading==='事件与驱动因素'){
    kind=' briefDrivers';content='<ul class="driverList">'+briefLines(body).map(line=>'<li>'+inline(line)+'</li>').join('')+'</ul>';
  }else if(heading==='综合研判')kind=' briefJudgment';
  return '<section class="story'+kind+'"><div class="linehead"><h3>'+esc(ui(heading))+'</h3></div>'+content+'</section>';
}
function showDocument(){
  const credit=doc.demo||rows.some(r=>r.mode==='mock')?ui('离线模拟 · 未调用任何模型'):cached?ui('本机缓存 · ')+doc.updated:ui('DeepSeek 综合 · 关键结论请核实');
  if(!doc.sections.length)return '<p>'+ui("简报未生成。可查看已经返回的四维结果及证据。")+'</p>';
  return doc.sections.map(([name,body])=>briefSection(name,body)).join('')+
    '<div class="credit">'+esc(credit)+'</div>';
}
function describe(r) {
  if(r.status!=='success')return (ui(statusName[r.status])||ui('未返回'))+' · '+(r.error?.message||r.error?.code||'');
  const d=r.result;
  if(r.task==='headline')return ui(headlineLabels[d.attribute]||d.attribute)+' · '+(d.value==='yes'?ui('已提及'):ui('否'));
  if(r.task==='sentiment')return english?ui(moods[d.label]):moods[d.label]+' · '+d.label;
  if(r.task==='ner')return d.entities.map(e=>e.text+'（'+ui(kinds[e.type])+'）').join('、')||ui('已完成，未提取到实体');
  return d.triples.map(t=>t.head+' → '+(relationLabel(t.relation))+' → '+t.tail).join('；')||ui('已完成，未提取到关系');
}
function sourceDocument(){
  if(!segments.length){
    const saved=doc.preview||'';
    return '<h2>'+ui('完整原文')+'</h2><p class="readerHint">'+ui('旧版缓存缺少结构化证据。')+'</p><div class="legacySource">'+esc(saved)+'</div>';
  }
  return '<div class="readerHeading"><h2>'+ui('完整原文')+'</h2></div>'+
    '<article class="sourceText" lang="en">'+segments.map((s,i)=>{
      const terms=s.analysis.flatMap(r=>(r.result?.entities||[]).map(e=>e.text));
      const isHeadline=s.id==='T1';
      const label=s.id;
      return '<button type="button" class="passage" data-s="'+i+'" aria-label="'+esc(label+' '+sourceLocation(s.source))+'" aria-pressed="'+(i===ix)+'"><span class="passageId'+(isHeadline?' headlinePassage':'')+'">'+esc(label)+'</span><span class="passageBody">'+highlight(s.text,terms,i)+'</span></button>';
    }).join('')+'</article>';
}
function taskStatus(records,empty){
  if(!records.length)return '<p class="muted">'+ui('未收到记录')+'</p>';
  const failed=records.filter(r=>r.status!=='success');
  return (failed.length?failed.map(r=>'<p class="muted">'+esc(describe(r))+'</p>').join(''):'')+
    (records.some(r=>r.status==='success')?'<p class="muted">'+ui(empty)+'</p>':'');
}
function relationNetwork(list){
  const heads=[...new Set(list.map(e=>e.head))];
  return '<div class="relationNetwork">'+heads.map(head=>'<div class="relationGroup"><div class="graphNode graphHead">'+esc(head)+'</div><div class="graphBranches">'+
    list.filter(e=>e.head===head).map(e=>button('data-edge="'+edges.indexOf(e)+'" aria-pressed="'+(selected===e)+'"',
      '<span class="graphConnector"><small>'+esc(relationLabel(e.relation))+'</small><span aria-hidden="true">→</span></span><span class="graphNode">'+esc(e.tail)+'</span>','graphBranch')).join('')+
    '</div></div>').join('')+'</div>';
}
// Longest match wins at the same offset. Never interpolate model markup.
function highlight(text,terms,passage) {
  const names=[...new Set(terms.filter(Boolean))].sort((a,b)=>b.length-a.length);
  let output='',pos=0;
  while(pos<text.length){
    let match='',next=text.length;
    for(const n of names){const at=text.indexOf(n,pos);if(at!==-1&&at<next){match=n;next=at;}}
    output+=esc(text.slice(pos,next));
    if(!match)break;
    const entity=entities.findIndex(e=>e.text===match&&e.refs.includes(passage));
    output+='<mark'+(entity>=0?' data-hover-entity="'+entity+'"':'')+'>'+esc(match)+'</mark>';pos=next+match.length;
  }
  return output;
}
function showProof(){
  const s=segments[ix];
  all('.passage').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.s===ix)));
  if(!s){$('.rail').hidden=true;$('.proof').textContent=ui('无结构化证据。');return;}
  const localEntities=entities.filter(e=>e.refs.includes(ix));
  const localEdges=edges.filter(e=>e.refs.includes(ix));
  const sentiment=s.analysis.filter(r=>r.task==='sentiment');
  const successful=sentiment.filter(r=>r.status==='success');
  const other=sentiment.filter(r=>r.status!=='success');
  const sentimentHtml=successful.map(r=>'<div class="sentimentItem"><span class="moodLabel '+esc(r.result.label)+'">'+esc(ui(moods[r.result.label]||r.result.label))+'</span>'+
    (r.source_text&&r.source_text!==s.text?'<small>'+esc(sourceLocation(r.source||s.source))+'</small>':'')+'</div>').join('')+
    (other.length?taskStatus(other,''):!successful.length?taskStatus([], ''):'');
  const entityRecords=s.analysis.filter(r=>r.task==='ner');
  const relationRecords=s.analysis.filter(r=>r.task==='finred');
  const entityHtml=localEntities.length?'<div class="readerEntities">'+localEntities.map(e=>button('data-entity="'+entities.indexOf(e)+'" data-hover-entity="'+entities.indexOf(e)+'" aria-pressed="'+(selected===e)+'"',
    '<strong>'+esc(e.text)+'</strong><small>'+esc(ui(kinds[e.type]||e.type))+'</small>','entityChip')).join('')+'</div>':
    taskStatus(entityRecords,'已完成，未提取到实体');
  const graphHtml=localEdges.length?relationNetwork(localEdges):taskStatus(relationRecords,'已完成，未提取到关系');
  const partial=records=>records.filter(r=>r.status!=='success').map(r=>'<p class="muted">'+esc(describe(r))+'</p>').join('');
  const headline=s.analysis.filter(r=>r.task==='headline'&&r.status==='success'&&r.result?.value==='yes');
  const section=(heading,body)=>'<section class="readerResult"><h3>'+ui(heading)+'</h3>'+body+'</section>';
  $('.proof').innerHTML='<div class="chipline"><strong>'+esc(s.id)+'</strong>'+esc(sourceLocation(s.source))+'</div>'+
    (s.sharedTitle?'<p class="muted">'+ui('以下正文分析使用包含标题的原始片段。')+'</p>':'')+
    (headline.length?section('黄金标题属性','<div class="headlineHits">'+headline.map(r=>'<span class="moodLabel" data-attribute="'+esc(r.result.attribute)+'">'+esc(ui(headlineLabels[r.result.attribute]||r.result.attribute))+'</span>').join('')+'</div>'):'')+
    (sentiment.length?section('情绪分析',sentimentHtml):'')+
    (localEntities.length||entityRecords.some(r=>r.status!=='success')?section('实体识别',entityHtml+(localEntities.length?partial(entityRecords):'')):'')+
    (localEdges.length||relationRecords.some(r=>r.status!=='success')?section('关系图谱',graphHtml+(localEdges.length?partial(relationRecords):'')):'');
  $('.rail').hidden=segments.length<2;
  const active=$('.passage[data-s="'+ix+'"] .passageBody');
  if(active){
    const terms=selected?(selected.head?[selected.head,selected.tail]:[selected.text]):localEntities.map(e=>e.text);
    active.innerHTML=highlight(s.text,terms,ix);
  }
}
const entityCard=$('.entityCard');
const lookupCache=new Map();
let cardTimer,closeTimer,cardEntity=null;
function closeEntityCard(){
  clearTimeout(cardTimer);clearTimeout(closeTimer);
  cardEntity=null;
  if(!entityCard.hidden){entityCard.hidePopover();entityCard.hidden=true;}
}
function entityOccurrences(name){
  const needle=name.toLocaleLowerCase();
  if(!needle)return [];
  return segments.map((s,i)=>{
    const body=s.text.toLocaleLowerCase();
    let count=0,pos=0;
    while((pos=body.indexOf(needle,pos))!==-1){count++;pos+=needle.length;}
    return {i,count};
  }).filter(item=>item.count);
}
async function entityDescription(e){
  // The supplied example explicitly uses fictional people and organizations.
  if(doc?.demo&&(doc.fictional_entities||[]).includes(e.text))return sourceDescription(e);
  const lang=english?'en':'zh',key=lang+'\n'+e.text;
  if(!lookupCache.has(key)){
    const pending=fetch('/entity/lookup?'+new URLSearchParams({name:e.text,language:lang}))
      .then(r=>r.ok?r.json():{status:'unavailable'}).catch(()=>({status:'unavailable'}));
    lookupCache.set(key,pending);
  }
  const result=await lookupCache.get(key);
  if(result.status==='unavailable')lookupCache.delete(key);
  return result.status==='found'?result:sourceDescription(e);
}
function sourceDescription(e){
  const outgoing=edges.filter(t=>t.head===e.text);
  const incoming=edges.filter(t=>t.tail===e.text);
  const phrases={
    founded_by:['由 {name} 创立','founded by {name}','{name} 的创始人','founder of {name}'],
    headquarters_location:['总部位于 {name}','headquartered in {name}','是 {name} 的总部所在地','is the headquarters location of {name}'],
    subsidiary:['旗下拥有子公司 {name}','has subsidiary {name}','是 {name} 的子公司','is a subsidiary of {name}'],
    parent_organization:['母组织为 {name}','has parent organization {name}','是 {name} 的母组织','is the parent organization of {name}'],
    chief_executive_officer:['首席执行官为 {name}','has CEO {name}','担任 {name} 的首席执行官','is the CEO of {name}'],
    industry:['所属行业为 {name}','operates in {name}','是 {name} 所属的行业','is the industry of {name}'],
    employer:['任职于 {name}','is employed by {name}','是 {name} 的雇主','employs {name}'],
    position_held:['担任 {name}','holds the position of {name}','是 {name} 担任的职务','is the position held by {name}'],
    owned_by:['归属于 {name}','is owned by {name}','拥有 {name}','owns {name}'],
    owner_of:['拥有 {name}','owns {name}','归属于 {name}','is owned by {name}'],
    stock_exchange:['关联股票交易所 {name}','is associated with the exchange {name}','是 {name} 关联的股票交易所','is the exchange associated with {name}'],
    location_of_formation:['成立于 {name}','was established in {name}','是 {name} 的成立地点','is the formation location of {name}']
  };
  function phrase(t,inbound){
    const name=inbound?t.head:t.tail;
    const template=phrases[t.relation]?.[(inbound?2:0)+(english?1:0)];
    if(template)return template.replace('{name}',()=>name);
    return english?'has a documented '+relationLabel(t.relation)+' relationship with '+name:
      '与 '+name+' 存在'+relationLabel(t.relation)+'关系';
  }
  const details=[...new Set([...outgoing.map(t=>phrase(t,false)),...incoming.map(t=>phrase(t,true))])];
  const start='';
  const limit=english?240:100;
  let summary=start;
  for(const detail of details){
    const next=summary+(english&&summary?' ':'')+detail+(english?'.':'，');
    if(next.length>limit)continue;
    summary=next;
  }
  if(!details.length||summary===start){
    summary=english?'Further background details are unavailable.':'暂无更多背景信息。';
  }else if(!english)summary=summary.replace(/，$/,'。');
  return {status:'description',summary:summary.length>limit?summary.slice(0,limit-1)+'…':summary};
}
function positionEntityCard(anchor){
  const box=anchor.getBoundingClientRect();
  const width=entityCard.offsetWidth,height=entityCard.offsetHeight;
  const viewport=document.documentElement;
  entityCard.style.left=Math.max(8,Math.min(box.left,viewport.clientWidth-width-8))+'px';
  entityCard.style.top=Math.max(8,box.bottom+8+height<=viewport.clientHeight?box.bottom+8:box.top-height-8)+'px';
}
async function openEntityCard(anchor){
  const e=entities[Number(anchor.dataset.hoverEntity)];
  if(!e||!doc||tab!==1)return;
  clearTimeout(closeTimer);
  const token={e,doc};cardEntity=token;
  const hits=entityOccurrences(e.text);
  const related=[...new Set(edges.flatMap(t=>t.head===e.text?[t.tail]:t.tail===e.text?[t.head]:[]))];
  const count=hits.reduce((sum,h)=>sum+h.count,0);
  entityCard.innerHTML='<div class="entityCardTitle"><strong>'+esc(e.text)+'</strong><small>'+esc(ui(kinds[e.type]||e.type))+'</small></div>'+
    '<div class="entitySummary" role="status">'+ui('正在检索公开资料…')+'</div>'+
    '<div class="entityCardMeta"><div class="entityMentions"><span>'+ui('全文出现')+' <b>'+count+'</b> '+ui('次')+'</span>'+
    (hits.length?'<div class="entityRefs">'+hits.map(h=>ref(h.i)).join('')+'</div>':'')+'</div>'+
    (related.length?'<div class="entityRelated"><span>'+ui('关联实体')+'</span><div class="entityRelatedTags">'+
      related.slice(0,6).map(name=>'<span>'+esc(name)+'</span>').join('')+(related.length>6?'<span>+'+(related.length-6)+'</span>':'')+'</div></div>':'')+'</div>';
  if(entityCard.hidden){entityCard.hidden=false;entityCard.showPopover();}
  positionEntityCard(anchor);
  const result=await entityDescription(e);
  if(cardEntity!==token)return;
  const summary=entityCard.querySelector('.entitySummary');
  if(result.status==='found'){
    summary.innerHTML='<p>'+esc(result.summary)+'</p><a target="_blank" rel="noopener noreferrer" href="'+esc(result.url)+'">'+ui('来源：维基百科')+' ↗</a>';
  }else if(result.status==='description'){
    summary.innerHTML='<p>'+esc(result.summary)+'</p><div class="entitySource">'+ui('来源：原文总结')+'</div>';
  }else summary.textContent=ui(result.status==='missing'?'未找到明确的公开条目':'公开资料暂不可用');
  if(anchor.isConnected)positionEntityCard(anchor);
}
function scheduleEntityCard(anchor){
  clearTimeout(cardTimer);clearTimeout(closeTimer);
  cardTimer=setTimeout(()=>openEntityCard(anchor),240);
}
function deferCloseEntityCard(){
  clearTimeout(cardTimer);clearTimeout(closeTimer);
  closeTimer=setTimeout(closeEntityCard,220);
}
root.addEventListener('pointerover',event=>{
  const anchor=event.target.closest('[data-hover-entity]');
  if(anchor&&!anchor.contains(event.relatedTarget))scheduleEntityCard(anchor);
});
root.addEventListener('pointerout',event=>{
  const anchor=event.target.closest('[data-hover-entity]');
  if(anchor&&!anchor.contains(event.relatedTarget))deferCloseEntityCard();
});
root.addEventListener('focusin',event=>{
  if(event.target.matches('[data-hover-entity]'))scheduleEntityCard(event.target);
});
root.addEventListener('focusout',event=>{
  if(event.target.matches('[data-hover-entity]')&&!entityCard.contains(event.relatedTarget))deferCloseEntityCard();
});
entityCard.addEventListener('pointerenter',()=>clearTimeout(closeTimer));
entityCard.addEventListener('pointerleave',deferCloseEntityCard);
root.addEventListener('keydown',event=>{if(event.key==='Escape')closeEntityCard();});
window.addEventListener('resize',closeEntityCard);
function page(){
  closeEntityCard();
  root.classList.toggle('readingSource',tab===1);
  root.classList.toggle('overviewMode',tab===2);
  $('.lens').hidden=tab!==1;
  $('.reportActions').hidden=tab!==0;
  $('.page').innerHTML=tab===1?sourceDocument():tab===2?overviewDocument():showDocument();
  syncPanel();
  if(tab===1)showProof();
  if(tab===2)mountOverview();
}
function selectSource(i,scroll=false){
  if(!doc||!segments[i])return;
  closeEntityCard();
  const previous=$('.passage[data-s="'+ix+'"] .passageBody');
  if(previous)previous.innerHTML=highlight(segments[ix].text,segments[ix].analysis.flatMap(r=>(r.result?.entities||[]).map(e=>e.text)),ix);
  ix=i;
  if(tab!==1){tab=1;renderReport();}else showProof();
  if(scroll)$('.passage[data-s="'+ix+'"]')?.scrollIntoView({block:'nearest',behavior:'auto'});
}
function renderReport(){
  historyMode(false);
  $('.welcome').hidden=true;$('.bench').hidden=false;
  $('.tagline').innerHTML='<span></span>'+(doc.demo?'NORTHSTAR GOLD　/　Q3 RESEARCH':'FINBRIEF　/　RESEARCH BRIEF');
  $('.mast h1').textContent=doc.heading;
  $('.smallline').innerHTML='<span class="sample">'+(doc.demo?ui('离线示例'):cached?ui('本机缓存'):ui('本次分析'))+'</span>'+
    (doc.pages?' · '+withUnit(Number(doc.pages),'页','page'):'')+(segments.length?' · '+withUnit(segments.length,'个证据片段','passage'):'')+
    (doc.errors?' · '+Number(doc.errors)+ui(' 项失败'):'');
  $('.file').classList.toggle('pdf',/\.pdf$/i.test(doc.name));
  $('.file').innerHTML='<div class="sheet">'+(/\.pdf$/i.test(doc.name)?'PDF':/\.docx$/i.test(doc.name)?'DOC':'TXT')+'</div><strong>'+esc(doc.name)+'</strong>';
  $('.orbitkeys').hidden=true;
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
  const raw=(doc.attempts||[]).map((r,j)=>'<details><summary>#'+(j+1)+'　'+esc(visibleRefs(r.id,r.response.task).map(i=>segments[i].id).join(' / ')||r.id)+'　'+
    esc(r.response.task)+'　'+esc(r.response.error?.code||r.response.status)+'</summary><pre>'+print(r)+'</pre></details>').join('');
  popup(ui('处理记录'),'<small>'+esc(doc.demo?ui('模拟记录，无真实调用和耗时'):doc.legacy_table?ui('历史明细，未保存结构化响应'):ui('按执行顺序记录，耗时取自模型返回值'))+
    '</small>'+result+(raw?'<h3>'+ui("模型请求 · 含重试")+'</h3>'+raw:''));
}
function openView(v){
  if(busy)return;
  switch(v){
    case 'desk': tab=0;if(doc)renderReport();else inputView();break;
    case 'source': if(doc){tab=1;renderReport();}else{inputView();message(ui('请先导入材料或打开离线示例。'));}break;
    case 'overview': if(doc){tab=2;renderReport();}else{inputView();message(ui('请先导入材料或打开离线示例。'));}break;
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
  if(selected){
    showProof();
    if(d.entity!=null){const anchor=$('[data-entity="'+d.entity+'"]');if(anchor)openEntityCard(anchor);}
    return;
  }
  const i=d.s!=null?+d.s:(ix+Number(d.move)+segments.length)%segments.length;
  selectSource(i,!b.classList.contains('passage'));
  if(b.classList.contains('passage')&&root.clientWidth<=850)$('.lens').scrollIntoView({block:'start'});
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
  if ((b.closest('nav')||b.matches('.historyLink')) && !busy && panel) {
    showPanel('');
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
      renderReport();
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
        doc.sections.map(([name,s])=>name+'\n'+(doc.legacy?s:s.replace(/\[S\d+\]/g,value=>{
          const refs=visibleRefs(value.slice(1,-1));return refs.length?refs.map(i=>'['+segments[i].id+']').join(' '):value;
        }))).join('\n\n')+'\n\n证据索引\n'+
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
  else if(d.s!=null||d.move||d.edge!=null||d.entity!=null)lineSelect(b);
});
root.addEventListener('change',e=>{
  if(e.target===docInput)pick(docInput.files[0]);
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
else if (initialHash==='#markets') showPanel('markets');
else if (initialHash==='#history') openView('recent');
