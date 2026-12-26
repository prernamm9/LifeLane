'use strict';
const $=id=>document.getElementById(id), canvas=$('map'), ctx=canvas.getContext('2d');
const names=['Dadar General','Andheri Cardiac','Ghatkopar Trauma'];
const fmt=t=>Math.floor(t/60)+'m '+Math.floor(t%60)+'s';
const points=[],bg=document.createElement('canvas');
bg.width=1500;bg.height=1320;
let state,plan,tab,watch=null,sharing=null,seq=0,poll=0,dispatching=false;
const req=()=>({node:+$('point').value,traffic:$('traffic').selectedIndex,service:$('service').selectedIndex,priority:$('priority').checked});
async function api(path,data){
 const r=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
 if(!r.ok)throw Error(r.status===409?'Availability changed. Choose a different slot.':'Request failed ('+r.status+').');
 const text=await r.text();return text?JSON.parse(text):null;
}
let cx=72.895,cy=19.085,scale=3100,places=[],streets=[],edges=[],follow=true;
const project=(lat,lon)=>[750+(lon-cx)*scale*.946,660+(cy-lat)*scale];
let previousView='';
function redraw(){
 const key=[cx,cy,scale].join(',');if(previousView===key){draw();return}previousView=key;
 const c=bg.getContext('2d');
 c.fillStyle='#d6e6eb';c.fillRect(0,0,1500,1320);
 for(const p of points)p.xy=project(p.lat,p.lon);
 const width=Math.max(1.1,Math.min(6,scale/5300));
 c.lineCap='round';
 for(const layer of [0,25,40]){
  c.strokeStyle=layer===0?'#e7edeb':layer===40?'#ffffff':'#f9fbfa';
  c.lineWidth=layer===0?width*6:layer===40?width*2:width*.8;
  c.beginPath();let batch=0;
  for(let i=0;i<edges.length;i+=3){
   if(layer&&edges[i+2]!==layer)continue;
   const a=points[edges[i]].xy,b=points[edges[i+1]].xy;
   if((a[0]<-30&&b[0]<-30)||(a[0]>1530&&b[0]>1530)||(a[1]<-30&&b[1]<-30)||(a[1]>1350&&b[1]>1350))continue;
   c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);if(++batch===350){c.stroke();c.beginPath();batch=0}
  }c.stroke();
 }
 if(scale>20500)for(const p of points)if(p.signal&&p.xy[0]>0&&p.xy[0]<1500&&p.xy[1]>0&&p.xy[1]<1320){
  c.fillStyle='#799296';c.beginPath();c.arc(...p.xy,4,0,Math.PI*2);c.fill()
 }
 const labels=[];
 c.textAlign='center';c.lineWidth=6;c.strokeStyle='#ffffffed';c.lineJoin='round';
 function label(name,n,street){
  const [x,y]=points[n].xy;
  const yy=y+(street?0:58);
  if(x<100||x>1400||yy<85||yy>1290||labels.some(([a,b])=>Math.abs(a-x)<255&&Math.abs(b-yy)<72))return;
  labels.push([x,yy]);c.font=street?'22px Arial':'bold 26px Arial';c.fillStyle=street?'#526e7e':'#29495c';
  c.strokeText(name,x,yy,260);c.fillText(name,x,yy,260)
 }
 for(const [name,n] of places)label(name,n,false);
 if(scale>21000)for(const [name,n] of streets)label(name,n,true);
 draw()
}
function focus(){
 let p=tab==='dispatch'?plan:state.active.find(t=>t.plan.unit===$('unit').selectedIndex)?.plan||state.active[0]?.plan;
 const ids=p?[...p.first.path,...p.second.path]:[req().node];
 const lats=ids.map(n=>points[n].lat),lons=ids.map(n=>points[n].lon);
 const left=Math.min(...lons),right=Math.max(...lons),top=Math.max(...lats),bottom=Math.min(...lats);
 cx=(left+right)/2;cy=(top+bottom)/2;
 scale=Math.min(68000,1160/((right-left)*.946),950/(top-bottom));
 redraw()
}
function pick(n,name){
 const select=$('point');
 if(!Array.from(select.options).some(o=>+o.value===n))select.add(new Option(name,n));
 select.value=n;follow=true;preview()
}
async function roads(){
 const [raw,landmarks,index]=await Promise.all([fetch('/roads.txt').then(r=>r.text()),fetch('/places.json').then(r=>r.json()),fetch('/streets.json').then(r=>r.json())]);
 places=landmarks;streets=index;
 const rows=raw.trim().split('\n'),n=Number(rows[0]);
 for(let i=1;i<=n;i++){
  const [lat,lon,signal]=rows[i].split(' ').map(Number);
  points.push({lat,lon,signal})
 }
 edges=new Int32Array((rows.length-1-n)*3);
 for(let i=n+1;i<rows.length;i++)edges.set(rows[i].split(' ').map(Number),(i-1-n)*3);
 for(const [name,id] of places)$('point').add(new Option(name,id));
 $('search').oninput=()=>{
  const query=$('search').value.trim().toLowerCase(),results=$('results');
  results.replaceChildren();if(query.length<2)return;
  for(const [name,n] of [...places,...streets].filter(([s])=>s.toLowerCase().includes(query)).slice(0,12)){
   const b=document.createElement('button');b.textContent=name;b.onclick=()=>{pick(n,name);results.replaceChildren();$('search').value=''};results.append(b)
  }
  if(!results.childElementCount)results.textContent='No match. Select a road on the map.'
 };
 $('plus').onclick=()=>{follow=false;scale=Math.min(180000,scale*1.7);redraw()};
 $('minus').onclick=()=>{follow=false;scale=Math.max(3100,scale/1.7);redraw()};
 $('fit').onclick=()=>{follow=true;if(state)focus()};
 $('all').onclick=()=>{follow=false;scale=3100;cx=72.895;cy=19.085;redraw()};
 redraw()
}
function marker([x,y],text,color){
 ctx.fillStyle=color;ctx.strokeStyle='white';ctx.lineWidth=4;
 ctx.beginPath();ctx.roundRect(x-42,y-25,84,50,15);ctx.fill();ctx.stroke();
 ctx.fillStyle='white';ctx.font='bold 25px Arial';ctx.textAlign='center';ctx.fillText(text,x,y+9);
}
function path(p,opacity){
 ctx.globalAlpha=opacity;
 for(const leg of [p.first,p.second]){
  ctx.strokeStyle=leg===p.first?'#008368':'#4156c5';ctx.lineWidth=12;ctx.lineJoin='round';ctx.beginPath();
  leg.path.forEach((v,i)=>i?ctx.lineTo(...points[v].xy):ctx.moveTo(...points[v].xy));ctx.stroke()
 }
 ctx.globalAlpha=1;
}
function position(leg,time){
 const i=leg.times.findIndex(t=>t>time);
 if(i<1)return points[leg.path.at(-1)].xy;
 const f=(time-leg.times[i-1])/(leg.times[i]-leg.times[i-1]);
 return points[leg.path[i-1]].xy.map((n,j)=>n+(points[leg.path[i]].xy[j]-n)*f);
}
function elapsed(t){return Math.max(0,(state.now-t.start)/100)}
function draw(){
 if(!state)return;
 ctx.drawImage(bg,0,0);
 for(const t of state.active)path(t.plan,tab==='dispatch'?.48:1);
 if(plan&&tab==='dispatch')path(plan,1);
 state.hospitals.forEach((n,h)=>marker(points[n].xy,'H'+(h+1),state.closed.includes(h)?'#748491':'#4356bb'));
 state.bases.forEach((n,u)=>{if(!state.active.some(t=>t.plan.unit===u))marker(points[n].xy,'A0'+(u+1),'#123951')});
 if(tab==='dispatch')marker(points[req().node].xy,'SOS','#c63652');
 for(const t of state.active){
  const p=t.plan,a=elapsed(t);
  marker(a<p.first.seconds?position(p.first,a):position(p.second,a-p.first.seconds),'A0'+(p.unit+1),'#00745c');
  const fix=state.gps[t.id];
  if(fix)marker(project(fix.lat,fix.lon),'GPS','#8540a1');
 }
}
function render(){
 $('counts').textContent=(4-state.active.length)+' of 4 units free　 /　 '+state.active.length+' active　 /　 3 demo hospitals';
 $('done').textContent=state.done+' completed';
 $('trips').innerHTML=state.active.map(t=>{
  const p=t.plan,total=p.first.seconds+p.second.seconds,a=elapsed(t),f=state.gps[t.id];
  return '<div class="trip"><div class="flex"><b>A0'+(p.unit+1)+' → '+names[p.hospital]+'</b><span>'+(a<p.first.seconds?'To pickup':'To hospital')+' · '+fmt(Math.max(0,total-a))+' left</span></div><progress max="'+Math.max(1,total)+'" value="'+a+'"></progress>'+
    (f?'Device GPS · '+f.lat.toFixed(5)+', '+f.lon.toFixed(5)+' · ±'+Math.round(f.accuracy)+' m':'')+'</div>'
 }).join('')||'<p>Dispatch a unit to begin a training trip.</p>';
 const t=state.active.find(t=>t.plan.unit===$('unit').selectedIndex);
 if(sharing&&sharing!==t?.id)stopGPS();
 $('assignment').textContent=t?'Pickup #'+t.plan.first.path.at(-1)+' → '+names[t.plan.hospital]+' · '+(elapsed(t)<t.plan.first.seconds?'En route to pickup':'Transporting'):'Available at base';
 $('gps').disabled=!t;
 $('slots').innerHTML=names.map((name,h)=>{
  const trip=state.active.find(t=>t.plan.hospital===h);
  return '<div class="slot"><b>H'+(h+1)+' · '+name+'</b><br>'+(trip?'Incoming A0'+(trip.plan.unit+1)+' · '+fmt(Math.max(0,trip.plan.first.seconds+trip.plan.second.seconds-elapsed(trip))):state.closed.includes(h)?'Paused':'Available')+'<button data-h="'+h+'">'+(state.closed.includes(h)?'Reopen':'Pause intake')+'</button></div>'
 }).join('');
 draw();
}
async function preview(){
 const token=++seq;
 $('plan').textContent='Calculating Mumbai route…';
 $('send').disabled=true;
 try{
  const result=await api('preview',req());
  if(token!==seq)return;
  plan=result.plan;
  if(plan){
   const total=plan.first.seconds+plan.second.seconds;
   $('plan').innerHTML='<b>A0'+(plan.unit+1)+' → H'+(plan.hospital+1)+' · '+names[plan.hospital]+'</b><br>Pickup in '+fmt(plan.first.seconds)+'<br>Handover in '+fmt(total)+'<br>Without priority · '+fmt(plan.baseline)+'<br><b>Modelled saving · '+(plan.baseline-total)+' sec</b>';
  }else $('plan').textContent='No compatible slot. Wait or change the requirement.';
  $('send').disabled=!plan||dispatching;if(follow&&tab==="dispatch")focus();else draw()
 }catch(e){$('error').textContent=e.message}
}
async function refresh(force=false){
 if(!force&&refresh.busy)return;refresh.busy=true;
 const token=++poll;
 try{
  const s=await api('state');if(token!==poll)return;
  const key=v=>JSON.stringify([v?.active.map(t=>t.id),v?.closed]);
  const changed=key(state)!==key(s);
  state=s;$('network').textContent='● Connected';render();
  if(changed||force){await preview();if(tab!=='dispatch'&&follow)focus()}
 }catch(e){$('network').textContent='Offline';$('send').disabled=true;state=null}finally{if(token===poll)refresh.busy=false}
}
$('send').onclick=async()=>{
 if(dispatching)return;
 dispatching=true;$('send').disabled=true;$('error').textContent='';
 try{await api('dispatch',req())}catch(e){$('error').textContent=e.message}
 finally{dispatching=false;await refresh(true)}
};
$('slots').onclick=async e=>{
 if(e.target.dataset.h===undefined)return;
 try{await api('slot',{facility:+e.target.dataset.h});await refresh(true)}catch(err){$('error').textContent=err.message}
};
let down=null;
canvas.onpointerdown=e=>{if(!state)return;canvas.setPointerCapture(e.pointerId);down=[e.clientX,e.clientY]};
canvas.onpointercancel=()=>down=null;
canvas.onpointerup=e=>{
 if(!down)return;
 const box=canvas.getBoundingClientRect(),dx=e.clientX-down[0],dy=e.clientY-down[1];down=null;
 if(Math.hypot(dx,dy)>5){
  follow=false;cx-=dx*1500/(box.width*scale*.946);cy+=dy*1320/(box.height*scale);
  cx=Math.max(72.77,Math.min(73.02,cx));cy=Math.max(18.89,Math.min(19.28,cy));redraw();return
 }
 if(tab!=='dispatch')return;
 const x=(e.clientX-box.left)*1500/box.width,y=(e.clientY-box.top)*1320/box.height;
 let best=Infinity,n=0;
 for(let i=0;i<points.length;i++){
  const [a,b]=points[i].xy,d=(a-x)**2+(b-y)**2;
  if(d<best){best=d;n=i}
 }
 if(best>85**2){$('error').textContent='Select a point closer to a mapped street.';return}
 $('error').textContent='';pick(n,'Road point '+n)
};
function stopGPS(){
 if(watch!==null)navigator.geolocation.clearWatch(watch);
 if(sharing)api('gps/'+sharing,{accuracy:-1,lat:0,lon:0,stamp:0}).catch(()=>{});
 sharing=watch=null;$('gps').textContent='Share device location';$('gpsStatus').textContent='Sharing stopped.';
}
$('gps').onclick=()=>{
 if(sharing)return stopGPS();
 if(!navigator.geolocation||!isSecureContext){$('gpsStatus').textContent='GPS requires localhost or HTTPS.';return}
 const id=state.active.find(t=>t.plan.unit===$('unit').selectedIndex)?.id;
 if(!id)return;
 sharing=id;$('gps').textContent='Stop sharing';$('gpsStatus').textContent='Waiting for a GPS fix…';
 watch=navigator.geolocation.watchPosition(async pos=>{
  if(id!==sharing)return;
  const {latitude:lat,longitude:lon,accuracy}=pos.coords;
  try{await api('gps/'+id,{lat,lon,accuracy,stamp:0});if(id===sharing)$('gpsStatus').textContent='Last fix sent at '+new Date().toLocaleTimeString()}
  catch{stopGPS()}
 },()=>{stopGPS();$('gpsStatus').textContent='Location unavailable or permission denied.'},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
};
window.addEventListener('pagehide',stopGPS);
$('unit').onchange=()=>{stopGPS();if(state){render();focus()}};
for(const id of ['point','traffic','service','priority'])$(id).onchange=()=>{follow=true;preview()};
function changeTab(){
 const hash=location.hash.slice(1);
 tab=['driver','hospital'].includes(hash)?hash:'dispatch';
 if(tab!=='driver'&&sharing)stopGPS();
 for(const a of document.querySelectorAll('nav a')){
  const name=a.hash.slice(1);
  $(name).hidden=name!==tab;a.classList.toggle('selected',name===tab);
  if(name===tab){
   a.setAttribute('aria-current','page');
   $('title').textContent=a.textContent+' console';
  }else a.removeAttribute('aria-current');
 }
 window.scrollTo(0,0);if(state)focus();else draw();
}
window.onhashchange=changeTab;
roads().then(()=>{changeTab();refresh();setInterval(()=>refresh(),1400)}).catch(e=>$('error').textContent=e.message);
