// The overview uses the same prepared evidence as the source reader.
let overviewState=null;
const overviewColors={positive:'#238861',neutral:'#8da2ba',negative:'#c94b5b'};

function overviewGraphData(){
  const map=new Map();
  function add(name,type,refs){
    if(!map.has(name))map.set(name,{name,type:type||'',refs:new Set(),neighbors:new Set()});
    const node=map.get(name);
    if(!node.type&&type)node.type=type;
    refs.forEach(i=>node.refs.add(i));
    return node;
  }
  for(const entity of entities)add(entity.text,entity.type,entity.refs);
  const links=edges.map(edge=>{
    const head=add(edge.head,'',edge.refs),tail=add(edge.tail,'',edge.refs);
    head.neighbors.add(tail);tail.neighbors.add(head);
    return {...edge,from:head,to:tail};
  });
  const nodes=[...map.values()];
  nodes.forEach((node,i)=>node.id=i);
  const unseen=new Set(nodes),components=[];
  while(unseen.size){
    const first=unseen.values().next().value,component=[first];
    unseen.delete(first);
    for(let i=0;i<component.length;i++)for(const next of component[i].neighbors){
      if(unseen.delete(next))component.push(next);
    }
    component.sort((a,b)=>b.neighbors.size-a.neighbors.size||a.name.localeCompare(b.name));
    components.push(component);
  }
  components.sort((a,b)=>b.length-a.length);
  const boxes=components.map(nodes=>{
    const radius=nodes.length>1?Math.max(185,190*(nodes.length-1)/(2*Math.PI)):0;
    return {nodes,radius,w:radius?2*radius+192:184,h:radius?2*radius+100:88};
  });
  const width=Math.max(680,...boxes.map(b=>b.w))+32;
  let x=16,y=16,rowHeight=0;
  for(const box of boxes){
    if(x+box.w>width-16&&x>16){x=16;y+=rowHeight+20;rowHeight=0;}
    const centerX=boxes.length===1?width/2:x+box.w/2,centerY=y+box.h/2;
    box.nodes.forEach((node,i)=>{
      const angle=(i-1)*2*Math.PI/Math.max(1,box.nodes.length-1)-Math.PI/2;
      node.x=centerX+(i?box.radius*Math.cos(angle):0);
      node.y=centerY+(i?box.radius*Math.sin(angle):0);
    });
    x+=box.w+12;rowHeight=Math.max(rowHeight,box.h);
  }
  if(!nodes.length)return {nodes,links,width,height:320};
  // Fit the visible nodes rather than the empty space in their layout cells.
  const left=Math.min(...nodes.map(n=>n.x))-96,right=Math.max(...nodes.map(n=>n.x))+96;
  const top=Math.min(...nodes.map(n=>n.y-(n.neighbors.has(n)?105:48))),bottom=Math.max(...nodes.map(n=>n.y))+48;
  nodes.forEach(n=>{n.x-=left;n.y-=top;});
  return {nodes,links,width:right-left,height:bottom-top};
}

function overviewEdgeGeometry(link,links){
  const a=link.from,b=link.to,dx=b.x-a.x,dy=b.y-a.y;
  if(a===b)return {path:`M ${a.x-26} ${a.y-25} C ${a.x-85} ${a.y-95}, ${a.x+85} ${a.y-95}, ${a.x+26} ${a.y-25}`,x:a.x,y:a.y-85};
  const scale=1/Math.max(Math.abs(dx)/78,Math.abs(dy)/25);
  const x1=a.x+dx*scale,y1=a.y+dy*scale,x2=b.x-dx*scale,y2=b.y-dy*scale;
  const parallel=links.filter(e=>(e.from===a&&e.to===b)||(e.from===b&&e.to===a));
  const bend=(parallel.indexOf(link)-(parallel.length-1)/2)*42*(a.id<b.id?1:-1);
  const length=Math.hypot(dx,dy),cx=(x1+x2)/2-dy/length*bend,cy=(y1+y2)/2+dx/length*bend;
  return {path:`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,x:(x1+2*cx+x2)/4,y:(y1+2*cy+y2)/4-6};
}

function overviewGraphMarkup(graph){
  if(!graph.nodes.length)return '<p class="overviewEmpty">'+ui('暂无已识别实体')+'</p>';
  const links=graph.links.map((link,i)=>{
    const g=overviewEdgeGeometry(link,graph.links),label=relationLabel(link.relation);
    const full=link.head+' → '+label+' → '+link.tail;
    return '<g class="overviewEdge" data-ov-edge="'+i+'" tabindex="0" role="button" aria-label="'+esc(full)+'"><title>'+esc(full)+'</title>'+
      '<path class="edgeTarget" d="'+g.path+'"/><path class="edgeLine" d="'+g.path+'" marker-end="url(#overviewArrow)"/>'+
      '<text x="'+g.x+'" y="'+g.y+'" text-anchor="middle">'+esc(label)+'</text></g>';
  }).join('');
  const nodes=graph.nodes.map(node=>{
    const characters=[...node.name],label=characters.length>22?characters.slice(0,21).join('')+'…':node.name;
    return '<g class="overviewNode" data-ov-node="'+node.id+'" data-kind="'+esc(node.type)+'" transform="translate('+node.x+' '+node.y+')" tabindex="0" role="button" aria-label="'+esc(node.name)+'"><title>'+esc(node.name)+'</title>'+
      '<rect x="-78" y="-25" width="156" height="50" rx="8"/><text x="0" y="-4" text-anchor="middle">'+esc(label)+'</text>'+
      '<text class="nodeType" x="0" y="13" text-anchor="middle">'+esc(ui(kinds[node.type]||'实体'))+'</text></g>';
  }).join('');
  return '<svg class="overviewGraph" viewBox="0 0 '+graph.width+' '+graph.height+'" role="group" aria-label="'+ui('全局实体关系网络')+'">'+
    '<defs><marker id="overviewArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#7f93aa"/></marker></defs>'+links+nodes+'</svg>';
}

function overviewSentiment(){
  const grouped={positive:[],neutral:[],negative:[]};
  segments.forEach((segment,i)=>{
    const result=segment.analysis.find(r=>r.task==='sentiment'&&r.status==='success'&&Object.hasOwn(grouped,r.result?.label));
    if(result)grouped[result.result.label].push(i);
  });
  const total=Object.values(grouped).reduce((n,list)=>n+list.length,0);
  let offset=0;
  const colors=Object.keys(grouped).map(label=>{
    const start=offset;offset+=total?100*grouped[label].length/total:0;
    return overviewColors[label]+' '+start+'% '+offset+'%';
  });
  const items=Object.entries(grouped).map(([label,list])=>{
    const percent=total?Number((100*list.length/total).toFixed(1)):0;
    return button('data-ov-sentiment="'+label+'" aria-pressed="false"'+(list.length?'':' disabled'),
      '<span class="overviewDot" style="background:'+overviewColors[label]+'"></span><span>'+ui(moods[label])+'</span><b>'+list.length+'</b><strong>'+percent+'%</strong>','overviewSentimentRow');
  }).join('');
  return {grouped,total,html:'<div class="overviewRing" style="background:'+(total?'conic-gradient('+colors.join(',')+')':'#e6ebf2')+'"><div><strong>'+total+'</strong><small>'+ui('已分类片段')+'</small></div></div><div class="overviewSentimentRows">'+items+'</div><div class="overviewSentimentDetail" hidden></div>'};
}

function overviewDocument(){
  const graph=overviewGraphData(),sentiment=overviewSentiment();
  overviewState={...graph,...sentiment,zoom:1};
  const stats=[['实体数量',graph.nodes.length],['关系数量',graph.links.length],['证据片段',segments.length]];
  return '<div class="overviewDashboard"><div class="overviewStats">'+stats.map(([label,n])=>'<div><span>'+ui(label)+'</span><strong>'+n+'</strong></div>').join('')+'</div>'+
    '<div class="overviewGrid"><section class="overviewPanel"><div class="overviewPanelHeader"><h2>'+ui('全局实体关系网络')+'</h2><div class="overviewTools">'+
    button('data-ov-zoom="-1" aria-label="'+ui('缩小')+'"','−')+button('data-ov-zoom="1" aria-label="'+ui('放大')+'"','+')+button('data-ov-zoom="0"',ui('重置'))+'</div></div>'+
    '<div class="overviewViewport">'+overviewGraphMarkup(graph)+'</div><div class="overviewLegend">'+Object.entries(kinds).map(([type,name])=>'<span data-kind="'+type+'"><i></i>'+ui(name)+'</span>').join('')+'</div><div class="overviewGraphDetail" hidden></div></section>'+
    '<section class="overviewPanel overviewSentiment"><div class="overviewPanelHeader"><h2>'+ui('情绪占比')+'</h2></div>'+sentiment.html+'</section></div></div>';
}

function overviewRefs(indices){
  return [...new Set(indices)].sort((a,b)=>a-b).map(i=>ref(i)).join(' ');
}

function selectOverviewGraph(type,id){
  const state=overviewState,detail=$('.overviewGraphDetail');
  const node=type==='node'?state.nodes[id]:null,link=type==='edge'?state.links[id]:null;
  if(!node&&!link)return;
  all('.overviewNode').forEach(el=>{
    const n=state.nodes[+el.dataset.ovNode];
    el.classList.toggle('isSelected',node===n||link?.from===n||link?.to===n);
    el.classList.toggle('isDimmed',node?node!==n&&!node.neighbors.has(n):link.from!==n&&link.to!==n);
  });
  all('.overviewEdge').forEach(el=>{
    const e=state.links[+el.dataset.ovEdge];
    const connected=node?e.from===node||e.to===node:e===link;
    el.classList.toggle('isSelected',connected);el.classList.toggle('isDimmed',!connected);
  });
  if(node){
    const related=state.links.filter(e=>e.from===node||e.to===node);
    detail.innerHTML='<strong>'+esc(node.name)+'</strong><div class="overviewDetailRefs">'+overviewRefs([...node.refs])+'</div>'+
      related.map(e=>'<div class="overviewDetailLine"><span>'+esc(e.head+' → '+relationLabel(e.relation)+' → '+e.tail)+'</span><span>'+overviewRefs(e.refs)+'</span></div>').join('');
  }else detail.innerHTML='<strong>'+esc(link.head+' → '+relationLabel(link.relation)+' → '+link.tail)+'</strong><div class="overviewDetailRefs">'+overviewRefs(link.refs)+'</div>';
  detail.hidden=false;
}

function mountOverview(){
  const viewport=$('.overviewViewport'),graph=$('.overviewGraph'),state=overviewState;
  if(graph){
    function zoom(value){
      state.zoom=Math.max(1,Math.min(4,value));
      const fit=Math.min(viewport.clientWidth/state.width,viewport.clientHeight/state.height);
      graph.style.width=state.width*fit*state.zoom+'px';
      graph.style.height=state.height*fit*state.zoom+'px';
      if(state.zoom===1){viewport.scrollLeft=0;viewport.scrollTop=0;}
    }
    zoom(1);
    const resize=new ResizeObserver(()=>{
      if(!viewport.isConnected){resize.disconnect();return;}
      zoom(state.zoom);
    });
    resize.observe(viewport);
    all('[data-ov-zoom]').forEach(b=>b.onclick=()=>zoom(+b.dataset.ovZoom?state.zoom+Number(b.dataset.ovZoom)*.35:1));
    function activate(target){
      const node=target.closest('[data-ov-node]'),edge=target.closest('[data-ov-edge]');
      if(node)selectOverviewGraph('node',+node.dataset.ovNode);
      else if(edge)selectOverviewGraph('edge',+edge.dataset.ovEdge);
    }
    graph.addEventListener('click',e=>activate(e.target));
    graph.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate(e.target);}});
    let drag=null;
    viewport.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.target.closest('[data-ov-node],[data-ov-edge]'))return;
      drag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove',e=>{
      if(drag){viewport.scrollLeft=drag.left+drag.x-e.clientX;viewport.scrollTop=drag.top+drag.y-e.clientY;}
    });
    viewport.addEventListener('pointerup',()=>{drag=null;});
    viewport.addEventListener('pointercancel',()=>{drag=null;});
  }else all('[data-ov-zoom]').forEach(b=>b.disabled=true);
  all('[data-ov-sentiment]').forEach(b=>b.onclick=()=>{
    const label=b.dataset.ovSentiment,detail=$('.overviewSentimentDetail');
    const open=b.getAttribute('aria-pressed')==='true';
    all('[data-ov-sentiment]').forEach(item=>item.setAttribute('aria-pressed',String(!open&&item===b)));
    detail.hidden=open;
    if(!open)detail.innerHTML='<strong>'+ui(moods[label])+'</strong><div class="overviewDetailRefs">'+overviewRefs(state.grouped[label])+'</div>';
  });
}
