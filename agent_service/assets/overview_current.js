// The overview uses the same prepared evidence as the source reader.
let overviewState=null;
const overviewColors={positive:'#238861',neutral:'#8da2ba',negative:'#c94b5b'};

function overlapBox(a,b){
  return Math.abs(a.x-b.x)<a.w+b.w&&Math.abs(a.y-b.y)<a.h+b.h;
}
function layoutComponent(nodes,links){
  const n=nodes.length,ids=new Map(nodes.map((node,i)=>[node,i]));
  const pairs=links.map(e=>[ids.get(e.from),ids.get(e.to)]).filter(([a,b])=>a!==undefined&&b!==undefined&&a!==b);
  const distances=nodes.map(start=>{
    const d=Array(n).fill(Infinity),queue=[start];d[ids.get(start)]=0;
    for(let i=0;i<queue.length;i++)for(const next of queue[i].neighbors){
      const j=ids.get(next);
      if(d[j]===Infinity){d[j]=d[ids.get(queue[i])]+1;queue.push(next);}
    }
    return d;
  });
  const traversal=[],seen=new Set(),stack=[nodes[0]];
  while(stack.length){
    const node=stack.pop();if(seen.has(node))continue;
    seen.add(node);traversal.push(ids.get(node));
    stack.push(...[...node.neighbors].filter(x=>x!==node&&!seen.has(x)).sort((a,b)=>a.neighbors.size-b.neighbors.size));
  }
  function score(p){
    const orientation=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    const width=Math.max(...p.map(v=>v.x))-Math.min(...p.map(v=>v.x))+156;
    const height=Math.max(...p.map(v=>v.y))-Math.min(...p.map(v=>v.y))+50;
    let cost=Math.abs(Math.log(width/height/1.35))*180;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(overlapBox({...p[i],w:88,h:34},{...p[j],w:88,h:34}))cost+=2000;
    for(let i=0;i<pairs.length;i++){
      const [a,b]=pairs[i],u=p[a],v=p[b];cost+=Math.hypot(u.x-v.x,u.y-v.y)*.1;
      for(let j=0;j<n;j++)if(j!==a&&j!==b){
        for(let step=1;step<12;step++){
          const t=step/12;
          if(Math.abs(u.x+(v.x-u.x)*t-p[j].x)<84&&Math.abs(u.y+(v.y-u.y)*t-p[j].y)<30){cost+=900;break;}
        }
      }
      for(let j=i+1;j<pairs.length;j++){
        const [c,d]=pairs[j];if([a,b].includes(c)||[a,b].includes(d))continue;
        if(orientation(u,v,p[c])*orientation(u,v,p[d])<0&&orientation(p[c],p[d],u)*orientation(p[c],p[d],v)<0)cost+=1200;
      }
    }
    return cost;
  }
  let best=null,bestScore=Infinity;
  const orders=n>90?[traversal]:[traversal,[...nodes.keys()],[...traversal].reverse()];
  for(const [attempt,order] of orders.entries()){
    const p=[],radius=Math.max(120,Math.sqrt(n)*105);
    order.forEach((id,i)=>{const angle=2*Math.PI*i/n+attempt*.55;p[id]={x:radius*Math.cos(angle),y:radius*Math.sin(angle)};});
    const rounds=n>150?45:n>60?85:160;
    for(let step=0;step<rounds;step++){
      const forces=p.map(()=>({x:0,y:0}));
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
        const dx=p[j].x-p[i].x,dy=p[j].y-p[i].y,len=Math.hypot(dx,dy)||.01;
        const distance=distances[i][j],target=230*Math.sqrt(distance);
        const spring=(len-target)*.045/Math.max(1,distance);
        let fx=spring*dx/len,fy=spring*dy/len;
        const overlapX=180-Math.abs(dx),overlapY=80-Math.abs(dy);
        if(overlapX>0&&overlapY>0){
          if(overlapX<overlapY)fx-=(Math.sign(dx)||1)*overlapX*.25;
          else fy-=(Math.sign(dy)||1)*overlapY*.25;
        }
        forces[i].x+=fx;forces[i].y+=fy;forces[j].x-=fx;forces[j].y-=fy;
      }
      const cap=13*(1-step/rounds)+1;
      p.forEach((v,i)=>{v.x+=Math.max(-cap,Math.min(cap,forces[i].x));v.y+=Math.max(-cap,Math.min(cap,forces[i].y));});
    }
    for(const angle of n>90?[0]:[0,Math.PI/2,Math.PI/4,-Math.PI/4]){
      const candidate=p.map(v=>({x:v.x*Math.cos(angle)-v.y*Math.sin(angle),y:v.x*Math.sin(angle)+v.y*Math.cos(angle)}));
      const cost=n>90?0:score(candidate);
      if(cost<bestScore){best=candidate;bestScore=cost;}
    }
  }
  nodes.forEach((node,i)=>Object.assign(node,best[i]));
}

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
  const isolated=nodes.filter(node=>!node.neighbors.size),connected=nodes.filter(node=>node.neighbors.size);
  const unseen=new Set(connected),components=[];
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
    layoutComponent(nodes,links);
    const left=Math.min(...nodes.map(n=>n.x))-98,right=Math.max(...nodes.map(n=>n.x))+98;
    const top=Math.min(...nodes.map(n=>n.y-(n.neighbors.has(n)?112:54))),bottom=Math.max(...nodes.map(n=>n.y))+54;
    nodes.forEach(node=>{node.x-=left;node.y-=top;});
    return {nodes,w:right-left,h:bottom-top};
  });
  const width=Math.max(680,...boxes.map(b=>b.w))+32;
  let x=16,y=16,rowHeight=0;
  for(const box of boxes){
    if(x+box.w>width-16&&x>16){x=16;y+=rowHeight+20;rowHeight=0;}
    box.nodes.forEach(node=>{node.x+=x;node.y+=y;});
    x+=box.w+12;rowHeight=Math.max(rowHeight,box.h);
  }
  // Give unconnected nodes ordinary positions in free space on the same canvas.
  const placed=[...connected];
  let floor=Math.max(320,y+rowHeight+16);
  for(const node of isolated){
    let position=null;
    while(!position){
      for(let py=floor-80;py>=64&&!position;py-=48)for(let px=100;px<=width-92;px+=48){
        const candidate={x:px,y:py,w:92,h:40};
        if(placed.some(n=>overlapBox(candidate,{...n,w:92,h:40})))continue;
        const overlapsLine=links.some(link=>{
          for(let step=0;step<=24;step++){
            const t=step/24;
            const point={x:link.from.x+(link.to.x-link.from.x)*t,y:link.from.y+(link.to.y-link.from.y)*t,w:0,h:0};
            if(overlapBox(candidate,point))return true;
          }
          return false;
        });
        if(!overlapsLine){position=candidate;break;}
      }
      if(!position)floor+=96;
    }
    node.x=position.x;node.y=position.y;placed.push(node);
  }
  if(!nodes.length)return {nodes,links,width,height:320};
  // Fit the visible nodes rather than the empty space in their layout cells.
  const left=Math.min(...nodes.map(n=>n.x))-96,right=Math.max(...nodes.map(n=>n.x))+96;
  const top=Math.min(...nodes.map(n=>n.y-(n.neighbors.has(n)?105:48))),bottom=Math.max(...nodes.map(n=>n.y))+48;
  nodes.forEach(n=>{n.x-=left;n.y-=top;n.initialX=n.x;n.initialY=n.y;});
  return {nodes,links,width:right-left,height:bottom-top};
}

function overviewEdgeGeometry(link,graph){
  const a=link.from,b=link.to,dx=b.x-a.x,dy=b.y-a.y;
  if(a===b)return {path:`M ${a.x-26} ${a.y-25} C ${a.x-85} ${a.y-95}, ${a.x+85} ${a.y-95}, ${a.x+26} ${a.y-25}`,x:a.x,y:a.y-85};
  const parallel=graph.links.filter(e=>(e.from===a&&e.to===b)||(e.from===b&&e.to===a));
  const base=(parallel.indexOf(link)-(parallel.length-1)/2)*38*(a.id<b.id?1:-1);
  const length=Math.hypot(dx,dy)||1;
  function boundary(node,cx,cy){
    const x=cx-node.x,y=cy-node.y,scale=1/(Math.max(Math.abs(x)/78,Math.abs(y)/25)||1);
    return {x:node.x+x*scale,y:node.y+y*scale};
  }
  let best,bestCost=Infinity;
  for(const offset of [0,24,-24,55,-55,100,-100,160,-160]){
    const bend=base+offset,cx=(a.x+b.x)/2-dy/length*bend,cy=(a.y+b.y)/2+dx/length*bend;
    const start=boundary(a,cx,cy),end=boundary(b,cx,cy);
    const point=t=>({x:(1-t)**2*start.x+2*(1-t)*t*cx+t*t*end.x,y:(1-t)**2*start.y+2*(1-t)*t*cy+t*t*end.y});
    let cost=Math.abs(offset)*.15;
    for(const node of graph.nodes)if(node!==a&&node!==b){
      for(let i=1;i<20;i++){
        const p=point(i/20);
        if(Math.abs(p.x-node.x)<84&&Math.abs(p.y-node.y)<31){cost+=300;break;}
      }
    }
    if(cost<bestCost){
      const mid=point(.5);best={path:`M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`,x:mid.x,y:mid.y-6};bestCost=cost;
    }
  }
  return best;
}

function overviewRoutes(graph){
  const occupied=graph.nodes.map(n=>({...n,w:82,h:29}));
  return graph.links.map(link=>{
    const g=overviewEdgeGeometry(link,graph),label=relationLabel(link.relation);
    const box={x:g.x,y:g.y-5,w:Math.max(16,[...label].length*6),h:11};
    const show=!occupied.some(item=>overlapBox(box,item));
    if(show)occupied.push(box);
    return {...g,label,show};
  });
}

function overviewGraphMarkup(graph){
  if(!graph.nodes.length)return '<p class="overviewEmpty">'+ui('暂无已识别实体')+'</p>';
  const routes=overviewRoutes(graph);
  const links=graph.links.map((link,i)=>{
    const g=routes[i],label=g.label;
    const full=link.head+' → '+label+' → '+link.tail;
    return '<g class="overviewEdge'+(g.show?'':' edgeLabelHidden')+'" data-ov-edge="'+i+'" tabindex="0" role="button" aria-label="'+esc(full)+'"><title>'+esc(full)+'</title>'+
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
    '<div class="overviewViewport">'+overviewGraphMarkup(graph)+'</div><div class="overviewLegend">'+Object.entries(kinds).map(([type,name])=>'<span data-kind="'+type+'"><i></i>'+ui(name)+'</span>').join('')+'</div>'+
    '<div class="overviewGraphDetail" hidden></div></section>'+
    '<section class="overviewPanel overviewSentiment"><div class="overviewPanelHeader"><h2>'+ui('情绪占比')+'</h2></div>'+sentiment.html+'</section></div></div>';
}

function overviewRefs(indices){
  return [...new Set(indices)].sort((a,b)=>a-b).map(i=>ref(i)).join(' ');
}

function clearOverviewSelection(){
  all('.overviewNode,.overviewEdge').forEach(el=>{
    el.classList.remove('isSelected','isRelated','isDimmed');
    if(el.hasAttribute('data-ov-node'))el.setAttribute('aria-pressed','false');
  });
  $('.overviewGraphDetail').hidden=true;
}

function selectOverviewNode(id){
  const state=overviewState,detail=$('.overviewGraphDetail');
  const node=state.nodes[id];
  if(!node)return;
  all('.overviewNode').forEach(el=>{
    const n=state.nodes[+el.dataset.ovNode];
    el.classList.toggle('isSelected',node===n);
    el.classList.toggle('isRelated',node!==n&&node.neighbors.has(n));
    el.classList.toggle('isDimmed',node!==n&&!node.neighbors.has(n));
    el.setAttribute('aria-pressed',String(node===n));
  });
  all('.overviewEdge').forEach(el=>{
    const e=state.links[+el.dataset.ovEdge];
    const connected=e.from===node||e.to===node;
    el.classList.toggle('isSelected',connected);el.classList.toggle('isDimmed',!connected);
  });
  const related=state.links.filter(e=>e.from===node||e.to===node);
  detail.innerHTML='<strong>'+esc(node.name)+'</strong><div class="overviewDetailRefs">'+overviewRefs([...node.refs])+'</div>'+
    related.map(e=>'<div class="overviewDetailLine"><span>'+esc(e.head+' → '+relationLabel(e.relation)+' → '+e.tail)+'</span><span>'+overviewRefs(e.refs)+'</span></div>').join('');
  detail.hidden=false;
}

function openOverviewRelation(id){
  const link=overviewState.links[id];
  if(!link?.refs.length)return;
  selected=edges[id];
  selectSource(link.refs[0],true);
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
    function updateGeometry(){
      const routes=overviewRoutes(state);
      all('.overviewNode').forEach(el=>{
        const n=state.nodes[+el.dataset.ovNode];el.setAttribute('transform','translate('+n.x+' '+n.y+')');
      });
      all('.overviewEdge').forEach(el=>{
        const route=routes[+el.dataset.ovEdge];
        el.classList.toggle('edgeLabelHidden',!route.show);
        el.querySelectorAll('path').forEach(path=>path.setAttribute('d',route.path));
        const label=el.querySelector('text');label.setAttribute('x',route.x);label.setAttribute('y',route.y);
      });
    }
    all('[data-ov-zoom]').forEach(b=>b.onclick=()=>{
      const direction=+b.dataset.ovZoom;
      if(direction)zoom(state.zoom+direction*.35);
      else{
        state.nodes.forEach(n=>{n.x=n.initialX;n.y=n.initialY;});
        clearOverviewSelection();
        updateGeometry();zoom(1);
      }
    });
    function activate(target){
      const node=target.closest('[data-ov-node]'),edge=target.closest('[data-ov-edge]');
      if(node)selectOverviewNode(+node.dataset.ovNode);
      else if(edge)openOverviewRelation(+edge.dataset.ovEdge);
    }
    graph.addEventListener('click',e=>{if(!e.target.closest('[data-ov-node]'))activate(e.target);});
    graph.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate(e.target);}});
    let drag=null,nodeDrag=null;
    function graphCoordinates(event){
      return new DOMPoint(event.clientX,event.clientY).matrixTransform(graph.getScreenCTM().inverse());
    }
    viewport.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      const node=e.target.closest('[data-ov-node]');
      if(node){
        const item=state.nodes[+node.dataset.ovNode],p=graphCoordinates(e);
        nodeDrag={item,dx:item.x-p.x,dy:item.y-p.y,x:e.clientX,y:e.clientY,moved:false};
        viewport.setPointerCapture(e.pointerId);return;
      }
      if(e.target.closest('[data-ov-edge]'))return;
      drag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,moved:false};viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove',e=>{
      if(nodeDrag){
        if(!nodeDrag.moved&&Math.hypot(e.clientX-nodeDrag.x,e.clientY-nodeDrag.y)<4)return;
        nodeDrag.moved=true;
        const p=graphCoordinates(e),item=nodeDrag.item;
        item.x=Math.max(82,Math.min(state.width-82,p.x+nodeDrag.dx));
        item.y=Math.max(30,Math.min(state.height-30,p.y+nodeDrag.dy));
        updateGeometry();
      }else if(drag){
        if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
        drag.moved=true;viewport.scrollLeft=drag.left+drag.x-e.clientX;viewport.scrollTop=drag.top+drag.y-e.clientY;
      }
    });
    viewport.addEventListener('pointerup',()=>{
      if(nodeDrag)selectOverviewNode(nodeDrag.item.id);
      else if(drag&&!drag.moved)clearOverviewSelection();
      drag=null;nodeDrag=null;
    });
    viewport.addEventListener('pointercancel',()=>{drag=null;nodeDrag=null;});
  }else{
    all('[data-ov-zoom]').forEach(b=>b.disabled=true);
    viewport.addEventListener('click',clearOverviewSelection);
  }
  all('[data-ov-sentiment]').forEach(b=>b.onclick=()=>{
    const label=b.dataset.ovSentiment,detail=$('.overviewSentimentDetail');
    const open=b.getAttribute('aria-pressed')==='true';
    all('[data-ov-sentiment]').forEach(item=>item.setAttribute('aria-pressed',String(!open&&item===b)));
    detail.hidden=open;
    if(!open)detail.innerHTML='<strong>'+ui(moods[label])+'</strong><div class="overviewDetailRefs">'+overviewRefs(state.grouped[label])+'</div>';
  });
}
