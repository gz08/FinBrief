function drawOptics(find){
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const grad=(name,stops,dir='x1="0" y1="0" x2="1" y2="1"')=>'<linearGradient id="if-'+name+'" '+dir+'>'+stops.map(([n,c,o])=>'<stop offset="'+n+'" stop-color="'+c+'" stop-opacity="'+(o??1)+'"/>').join('')+'</linearGradient>';
const frost=grad('rim',[[0,'#fff'],[.15,'#f3fdff'],[.34,'#3d8ade'],[.42,'#114b9a'],[.53,'#edfaff'],[.64,'#77b7ff'],[.78,'#e7faff'],[.95,'#6c9ad2'],[1,'#fff']]);
const ice=grad('ice',[[0,'#ffffff',0],[.13,'#d0f2ff',.35],[.32,'#f4ffff',.8],[.39,'#87bdfa',.85],[.47,'#165dae',.84],[.49,'#237ae0',.82],[.51,'#a9d9ff',.93],[.57,'#f0ffff',.95],[.7,'#4da6ff',.8],[.91,'#c5f0ff'],[1,'#edf9ff',.6]],'x1=".2" y1="1" x2=".82" y2="0"');
const thread=grad('thread',[[0,'#9ebbe6',0],[.25,'#b9dcff',.5],[.52,'#effffd'],[.74,'#ffffff',.96],[1,'#b3e6ff',.28]],'x1="0" x2="1" y1="0" y2="0"');
function band(n,k,op){
 let p=i=>'M360 '+(156+k*32+i*1.5)+' C553 '+(29+i*3.5)+' 665 '+(256-i*2+k*50)+' 857 '+(80+i*1.65+k*22)+' S1048 '+(89-i*6)+' 1200 '+(-177+i*5);
 return '<g opacity="'+op+'">'+repeat(n,i=>'<path d="'+p(i)+'" fill="none" stroke="url(#if-ice)" stroke-width="2.3" opacity="'+(.18+.41*(i/n))+'"/>')+repeat(Math.floor(n/4),i=>'<path d="'+p(i*4)+'" fill="none" stroke="url(#if-thread)" stroke-width=".74"/>')+'<path d="'+p(n)+'" fill="none" stroke="url(#if-rim)" stroke-width="2"/></g>';
}
find('.optics').innerHTML='<svg viewBox="0 0 1024 820" aria-hidden="true"><defs>'+frost+ice+thread+
'<radialGradient id="if-pearl" cx=".38" cy=".32" r=".72"><stop stop-color="#fff" stop-opacity=".37"/><stop offset=".45" stop-color="#cbecff" stop-opacity=".47"/><stop offset=".68" stop-color="#579cee" stop-opacity=".6"/><stop offset=".86" stop-color="#175ba9" stop-opacity=".93"/><stop offset=".95" stop-color="#c0e3ff"/><stop offset="1" stop-color="#fcffff"/></radialGradient>'+
'<radialGradient id="if-core" cx=".33" cy=".27" r=".74"><stop stop-color="#fbffff"/><stop offset=".21" stop-color="#acdfff"/><stop offset=".52" stop-color="#4297f2"/><stop offset=".76" stop-color="#1456af"/><stop offset="1" stop-color="#082d72"/></radialGradient>'+
'<clipPath id="if-disk"><circle cx="806" cy="84" r="71"/></clipPath><filter id="if-blur" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="15"/></filter></defs>'+
'<g class="wave">'+band(52,0,.82)+'<g transform="translate(1170 583) rotate(168) scale(1.25 1.6)">'+band(48,0,.62)+'</g><g transform="translate(-124 830) rotate(-40) scale(1.55 1.15)">'+band(68,0,.68)+'</g></g>'+
'<g fill="none"><path d="M-80 545 C 150 468 117 212 371 196 S 780 636 1060 320" stroke="url(#if-ice)" stroke-width="57" opacity=".64"/><path d="M-80 535 C 150 458 117 202 371 186 S 780 626 1060 310" stroke="#ffffff" stroke-width="3" opacity=".73"/><path d="M-40 475 C170 322 370 687 627 592 S900 290 1062 360" stroke="url(#if-rim)" stroke-width="32" opacity=".53"/><path d="M-42 488 C170 335 370 700 627 605 S900 303 1062 373" stroke="#fff" stroke-width="2" opacity=".78"/></g>'+
'<ellipse cx="866" cy="166" rx="124" ry="20" transform="rotate(-15 866 166)" fill="#175ec5" opacity=".42" filter="url(#if-blur)"/>'+
repeat(4,i=>'<ellipse cx="806" cy="84" rx="'+(156+15*i)+'" ry="'+(44+5*i)+'" transform="rotate(-21 806 84)" stroke="url(#if-rim)" stroke-width="'+(i===0?2:.8)+'" opacity=".74" fill="none"/>')+
'<g class="spin">'+repeat(100,i=>'<path d="M806 1v'+(i%5===0?5:2)+'" transform="rotate('+(3.6*i)+' 806 84)" stroke="#3478db" opacity=".58" stroke-width=".85"/>')+'</g>'+
'<circle cx="806" cy="84" r="72" fill="url(#if-pearl)" stroke="url(#if-rim)" stroke-width="2.8"/><g clip-path="url(#if-disk)">'+
repeat(29,i=>'<ellipse cx="806" cy="84" ry="72" rx="'+(3+2.3*i)+'" transform="rotate(23 806 84)" stroke="#f2ffff" stroke-dasharray="1 4" stroke-width="1" opacity=".7" fill="none"/>')+
repeat(19,i=>'<ellipse cx="806" cy="'+(30+6*i)+'" rx="69" ry="24" transform="rotate(20 806 84)" stroke="#f9ffff" stroke-width=".48" opacity=".47" fill="none"/>')+
'<path d="M747 11 Q800 2 867 58 Q771 35 736 122Z" fill="#f9ffff" opacity=".34"/><circle cx="806" cy="84" r="57" stroke="url(#if-rim)" stroke-width="1.3" fill="none"/></g>'+
'<g transform="rotate(-25 806 84)"><path d="M674 84 A132 37 0 0 0 938 84" fill="none" stroke="url(#if-rim)" stroke-width="10"/><path d="M674 84 A132 34 0 0 0 938 84" fill="none" stroke="#f5ffff" stroke-width="1.8"/><path d="M674 84 A132 39 0 0 0 938 84" fill="none" stroke="#0c4d9e" stroke-width="1.2" opacity=".64"/></g>'+
'<path d="M752 49 A65 65 0 0 1 820 20" stroke="#fff" stroke-width="3.5" opacity=".87" fill="none"/>'+
'<g transform="translate(1130 945) rotate(211) scale(1.2 1.56)" opacity=".7">'+band(40,1,.76)+'</g></svg>';
}
