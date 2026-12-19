// Illustrative yield surface only. No market data or model state is inferred.
function drawOptics(root,$,all){
const canvas=$('.surface'),ctx=canvas.getContext('2d'),glass=$('.welcome');
const slider=$('#flowSpeed'),freeze=$('.freeze'),media=matchMedia('(prefers-reduced-motion: reduce)');
let preview=-1;
let speed=.35,paused=media.matches,visible=true,night=false,focus=-1;
const buttons=all('.tasks button'),note=$('.tasknote'),defaultNote=note.textContent.trim();
const notes=['检查黄金标题中的指定信息','按片段识别正面、中性或负面情绪','定位企业、人物和地点','提取关系并关联原文'];
function refresh(){
  note.textContent=ui(notes[preview>=0?preview:focus]||defaultNote);
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===focus)));
  freeze.textContent=ui(paused?'开启动效':'暂停动效');
  root.classList.toggle('still',paused);
  if(paused)draw();else start();
}
buttons.forEach((b,i)=>{
  b.onclick=()=>{focus=focus===i?-1:i;refresh()};
  b.onpointerenter=e=>{if(e.pointerType==='mouse'){preview=i;refresh()}};
  b.onfocus=()=>{if(b.matches(':focus-visible')){preview=i;refresh()}};
  b.onpointerleave=b.onblur=()=>{preview=-1;refresh()};
});
freeze.onclick=()=>{paused=!paused;refresh()};
function rate(){
  speed=Number(slider.value)/100;
  $('.motion output').textContent=speed.toFixed(2)+'×';
  root.style.setProperty('--beam',(.9/speed)+'s');
}
slider.oninput=rate;rate();
let W,H,time=0,px=.5,py=.5,mx=.5,my=.5,frame=0,last=0;
root.addEventListener('pointermove',e=>{
 if(paused)return;
 mx=e.clientX/innerWidth;my=e.clientY/innerHeight;
 let r=glass.getBoundingClientRect();glass.style.setProperty('--x',e.clientX-r.left+'px');glass.style.setProperty('--y',e.clientY-r.top+'px');glass.style.setProperty('--s',100-mx*100+'%')
});
function resize(){let d=Math.min(devicePixelRatio,2);W=canvas.clientWidth;H=canvas.clientHeight/1.55;canvas.width=W*d;canvas.height=canvas.clientHeight*d;ctx.setTransform(d,0,0,d,0,0);draw()}
const {sin,cos,PI}=Math;
function grad(x,y,u,v,colors){const g=ctx.createLinearGradient(x,y,u,v);colors.forEach(([pos,col])=>g.addColorStop(pos,col));return g}
function plot(x,y){return [W*x,H*y]}
function stroke(points,color,w=1){
 ctx.beginPath();for(const p of points)ctx.lineTo(...p);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke()
}
function dot(x,y,r,fill,border){
 ctx.beginPath();ctx.ellipse(x,y,W<=700?r*.606:r,W<=700?r*1.887:r,0,0,2*PI);ctx.fillStyle=fill;ctx.fill();if(border){ctx.lineWidth=1.5;ctx.strokeStyle=border;ctx.stroke()}
}
function surface(a,dx,dy,mobile){
 const ink=night?'#a3d8ff':'#145496',front=[],prev=[];
 const start=mobile?.416:.495;
 function loc(u,z){
 const x=start+u*(.951-start)+.046*z+dx*.32;
 const y=.727-.26*u-.066*sin(7*u+.42+.32*sin(a*.65))-.034*cos(12*u-a*.43)+dy*.3
 -z*(.238+.106*cos(u*9-a*.69)+.064*sin(15*u-3*z+a*.7))+.04*sin(z*5+u*5-a*.55)*z;
 return plot(x,y)
 }
 ctx.save();
 ctx.globalAlpha=night ? .48 : .80;
 // Translucent foils follow the same contour as the tenor curve.
 for(let j=2;j>=0;j--){
 const rim=[],base=[],gleam=.65+.13*sin(.68*a+j);
 for(let i=0;i<=220;i++){
 const u=i/220*1.5-.31,x=start+u*(.951-start);
 const y=.80-.50*u+.123*sin(u*10+a*.65+j*.95)+.072*cos(u*6-a*.51+j)-.048*j+dy*.6;
 const width=.075+.12*(1+sin(11*u-a*.57+j))*.5;
 rim.push(plot(x,y));base.push(plot(x,y+width))
 }
 const foil=new Path2D();for(const p of rim.concat([...base].reverse()))foil.lineTo(...p);foil.closePath();
 ctx.save();ctx.shadowBlur=14;ctx.shadowOffsetY=6;ctx.shadowColor='#2878cf33';
 ctx.fillStyle=grad(0,0,W,0,[[.345,'#7ecaff00'],[.49,'#92c9fc58'],[Math.max(.5,gleam),'#ffffffb9'],[.84,night?'#558cff78':'#468cff69'],[1,'#b1e6ff85']]);ctx.fill(foil);ctx.restore();
 const glow=grad(W*.34,0,W,0,[[0,'#ffffff00'],[.45,'#ffffffdf'],[.88,'#edffff'],[1,'#ffffff9a']]);
 stroke(rim,glow,1.8);stroke(base,glow,1);
 for(let n=1;n<=4;n++)stroke(rim.map(([x,y],i)=>[x,y+(base[i][1]-y)*n/5]),glow,.32)
 }
 for(let j=36;j>=0;j--){
 let z=j/36,row=[];
 for(let i=0;i<=96;i++)row.push(loc(i/96,z));
 if(prev.length){
 let p=new Path2D();for(const v of row.concat(prev.slice().reverse()))p.lineTo(...v);p.closePath();ctx.fillStyle=grad(W*.48,0,W,0,[[0,'#97ccff46'],[.29,'#448ef186'],[.54,'#d7ecff99'],[.81,'#2d7fe7ae'],[1,'#9bceff77']]);ctx.fill(p);
 }
 stroke(row,j%6?'#ffffff99':'#577dd691',j%6?.65:1.05);prev.splice(0,prev.length,...row);
 }
 for(let i=0;i<=40;i++)stroke(Array.from({length:37},(_,j)=>loc(i/40,j/36)),i%5?'#4086df24':'#327fe66e',.8);
 const under=new Path2D();for(const p of prev)under.lineTo(...p);under.lineTo(W*.98,H*.89);under.lineTo(start*W,H*.89);under.closePath();
 ctx.fillStyle=grad(0,H*.35,0,H*.88,[[0,'#1b7eff78'],[1,'#61bfff00']]);ctx.fill(under);
 ctx.save();ctx.shadowBlur=12;ctx.shadowColor='#087bff';stroke(prev,'#ffffff',3);ctx.restore();stroke(prev,night?'#ace4ff':'#174fc2',1.85);
 ctx.restore();
 const glint=.53+.34*(1+sin(a*.72))/2;
 const filament=grad(W*.46,0,W,0,[[0,'#5789ff00'],[glint-.2,'#8acfff45'],[glint,'#f3ffff'],[1,'#93aaff33']]);
 stroke(prev,filament,1.3);
 const ticks=mobile?['1M','1Y','10Y','30Y']:['1M','3M','6M','1Y','2Y','5Y','10Y','30Y'];
 ctx.font='550 '+(mobile?10:12)+'px FinSans';ctx.textAlign='center';ctx.fillStyle=ink;
 ticks.forEach((label,i)=>{const [x,y]=loc(i/(ticks.length-1),0),b=H*.922;stroke([[x,y],[x,b-14]],'#498ad179');dot(x,y,i===(mobile?focus:focus*2)?6:3.7,'#fff','#256ae4');ctx.fillStyle=ink;ctx.save();ctx.translate(x,b);if(mobile)ctx.scale(.606,1.887);ctx.fillText(label,0,0);ctx.restore()});
 const [x,y]=loc((a*.101)%1,0);ctx.save();ctx.shadowColor='#387dff';ctx.shadowBlur=12;dot(x,y,5,'#fff','#75baff');ctx.restore()
}
function draw(){
 if(!W||!H)return;night=root.dataset.tone==='night';
 ctx.clearRect(0,0,W,H*1.56);
 const a=time,mobile=W<=700,dx=(px-.5)*.045,dy=(py-.5)*.11;
 const blue=night?'#69caff':'#2275f7',white=night?'#beeeff':'#ffffff';
 ctx.save();
 if(mobile){ctx.translate(-.61*W,.455*H);ctx.scale(1.65,.53);ctx.globalAlpha=.95}
 const fade=grad(0,0,W,0,[[0,'transparent'],[.34,'transparent'],[.68,night?'#88caff26':'#438ae82b'],[1,'#64a4ff42']]);
 ctx.strokeStyle=fade;ctx.lineWidth=.65;ctx.beginPath();
 for(let i=0;i<32;i++){let x=i*.037+(a*.002)% .037;ctx.moveTo((x+.056)*W,0);ctx.lineTo((x-.04)*W,H*1.2)}
 for(let i=0;i<14;i++){let y=i*.126-.45+.017*sin(a*.5);ctx.moveTo(.3*W,(y+.75)*H);ctx.lineTo(W,y*H)}
 ctx.stroke();
 surface(a,dx,dy,mobile);ctx.restore()
}
function start(){if(visible&&!frame&&!paused&&!document.hidden)frame=requestAnimationFrame(loop)}
function loop(now){frame=0;if(!visible||paused||document.hidden)return;
 if(now-last>30){time+=speed*($('.bench').hidden?1:.2)*Math.min(.06,(now-last)/1000);last=now;px+=(mx-px)*.09;py+=(my-py)*.09;draw()}start()}

const observer=new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting;if(visible)start();
});
observer.observe(canvas);
new ResizeObserver(resize).observe(canvas);
new MutationObserver(draw).observe(root,{attributes:true,attributeFilter:['data-tone']});
media.onchange=()=>{paused=media.matches;refresh()};
document.addEventListener('visibilitychange',start);
resize();
return {refresh};
}
