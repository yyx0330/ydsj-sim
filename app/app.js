'use strict';

/* ============ 伪随机数（可复现） ============ */
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

/* ============ WGS-84 <-> GCJ-02 ============ */
const PI=Math.PI, AXIS=6378245.0, EE=0.00669342162296594323;
function outOfChina(lat,lng){ return lng<72.004||lng>137.8347||lat<0.8293||lat>55.8271; }
function _tl(x,y){ let r=-100.0+2.0*x+3.0*y+0.2*y*y+0.1*x*y+0.2*Math.sqrt(Math.abs(x)); r+=(20.0*Math.sin(6.0*x*PI)+20.0*Math.sin(2.0*x*PI))*2.0/3.0; r+=(20.0*Math.sin(y*PI)+40.0*Math.sin(y/3.0*PI))*2.0/3.0; r+=(160.0*Math.sin(y/12.0*PI)+320*Math.sin(y*PI/30.0))*2.0/3.0; return r; }
function _tg(x,y){ let r=300.0+x+2.0*y+0.1*x*x+0.1*x*y+0.1*Math.sqrt(Math.abs(x)); r+=(20.0*Math.sin(6.0*x*PI)+20.0*Math.sin(2.0*x*PI))*2.0/3.0; r+=(20.0*Math.sin(x*PI)+40.0*Math.sin(x/3.0*PI))*2.0/3.0; r+=(150.0*Math.sin(x/12.0*PI)+300.0*Math.sin(x/30.0*PI))*2.0/3.0; return r; }
function wgs84ToGcj02(lat,lng){ if(outOfChina(lat,lng)) return {lat,lng}; let dLat=_tl(lng-105.0,lat-35.0); let dLng=_tg(lng-105.0,lat-35.0); const r=lat/180.0*PI; let magic=Math.sin(r); magic=1-EE*magic*magic; const sm=Math.sqrt(magic); dLat=(dLat*180.0)/((AXIS*(1-EE))/(magic*sm)*PI); dLng=(dLng*180.0)/(AXIS/sm*Math.cos(r)*PI); return {lat:lat+dLat, lng:lng+dLng}; }
function gcj02ToWgs84(lat,lng){ if(outOfChina(lat,lng)) return {lat,lng}; const g=wgs84ToGcj02(lat,lng); return {lat:lat*2-g.lat, lng:lng*2-g.lng}; }

/* ============ 路线生成：平滑闭环 ============ */
function generateLoop(startLat,startLng,distanceMeters,seed){
  const rng=mulberry32(seed>>>0);
  const harmonics=[];
  for(let i=0;i<6;i++){ harmonics.push({f:(i+1), phase:rng()*2*PI, amp:rng()}); }
  const ecc=rng()*0.3+0.7; // 扁率 0.7~1.0
  const nSeg=360;
  const raw=[];
  for(let k=0;k<=nSeg;k++){
    const theta=(k/nSeg)*2*PI;
    let r=1.0;
    for(const h of harmonics){ r+=h.amp*0.14*Math.cos(h.f*theta+h.phase); }
    const east=r*Math.cos(theta);
    const north=r*Math.sin(theta)*ecc;
    raw.push([east,north]);
  }
  let len=0;
  for(let k=1;k<raw.length;k++){ len+=Math.hypot(raw[k][0]-raw[k-1][0], raw[k][1]-raw[k-1][1]); }
  const scale=distanceMeters/len;
  const cosLat=Math.max(0.2, Math.cos(startLat*PI/180));
  const route=raw.map(([e,n])=>{
    const E=e*scale, N=n*scale;
    const dLat=N/111320;
    const dLng=E/(111320*cosLat);
    return {lat:startLat+dLat, lng:startLng+dLng};
  });
  return route; // 首尾闭合（末点==首点）
}

/* ============ 必经点路线：按顺序穿过给定点 ============ */
function pathLength(pts){
  let l=0; for(let i=1;i<pts.length;i++) l+=distance(pts[i-1],pts[i]); return l;
}

function generateSegment(a, b, targetLen, rng){
  const straight=distance(a,b);
  if(straight<2) return [{lat:a.lat,lng:a.lng},{lat:b.lat,lng:b.lng}];
  const cosLat=Math.max(0.2, Math.cos(a.lat*PI/180));
  const mLat=111320, mLng=111320*cosLat;
  const bE=(b.lng-a.lng)*mLng, bN=(b.lat-a.lat)*mLat;
  const segLen=Math.hypot(bE,bN)||1;
  const pE=-bN/segLen, pN=bE/segLen; // 垂直方向单位向量（米）
  const extra=Math.max(0, targetLen-straight);
  // 摆动幅度：extra ≈ (πA)²/(4·straight) => A = √(4·straight·extra)/π
  let ampM = extra>0 ? Math.sqrt(4*straight*extra)/PI : 6;
  ampM = Math.min(ampM, 400);
  const n=Math.max(24, Math.round(Math.max(straight,targetLen)/6));
  const f1=0.85+0.3*rng(), ph2=rng()*PI;
  const raw=[];
  for(let k=0;k<=n;k++){
    const t=k/n;
    const off=Math.sin(t*PI)*f1 + 0.10*Math.sin(t*2*PI+ph2)*Math.sin(t*PI);
    raw.push({E:bE*t+pE*ampM*off, N:bN*t+pN*ampM*off});
  }
  // 校准：测量实际长度并按需缩放垂直偏移，使总长≈targetLen
  let curLen=0; for(let k=1;k<raw.length;k++) curLen+=Math.hypot(raw[k].E-raw[k-1].E, raw[k].N-raw[k-1].N);
  if(targetLen>straight+1 && curLen>straight+1){
    const factor=Math.sqrt((targetLen-straight)/(curLen-straight));
    for(let k=1;k<raw.length-1;k++){
      const t=k/n;
      raw[k]={E:bE*t+(raw[k].E-bE*t)*factor, N:bN*t+(raw[k].N-bN*t)*factor};
    }
  }
  return raw.map(p=>({lat:a.lat+p.N/mLat, lng:a.lng+p.E/mLng}));
}

function generateWaypointRoute(start, wps, distanceMeters, seed){
  const via=[{lat:start.lat,lng:start.lng}].concat(wps.map(w=>({lat:w.lat,lng:w.lng})), [{lat:start.lat,lng:start.lng}]);
  const segLens=[];
  for(let i=1;i<via.length;i++) segLens.push(distance(via[i-1],via[i]));
  const totalStraight=segLens.reduce((a,b)=>a+b,0)||1;
  const rng=mulberry32(seed>>>0);
  const route=[];
  for(let i=1;i<via.length;i++){
    const segTarget=distanceMeters*(segLens[i-1]/totalStraight);
    const seg=generateSegment(via[i-1], via[i], segTarget, rng);
    if(route.length===0) route.push(seg[0]);
    for(let k=1;k<seg.length;k++) route.push(seg[k]);
  }
  return route;
}

/* ============ 速度剖面（暖身 + 波动 + 末段冲刺） ============ */
function buildSpeedProfile(totalSec, baseSpeed){
  const arr=[];
  const ph=[0, 2.1, 4.4, 1.3, 5.0];
  for(let t=0;t<=totalSec;t++){
    const warm=Math.min(t/90, 1);
    const warmF=0.85+0.15*warm;
    let noise=0;
    noise+=0.055*Math.sin(2*PI*t/40+ph[0]);
    noise+=0.040*Math.sin(2*PI*t/17+ph[1]);
    noise+=0.028*Math.sin(2*PI*t/9+ph[2]);
    noise+=0.020*Math.sin(2*PI*t/131+ph[3]);
    const remain=totalSec-t;
    const surge=remain<75 ? (75-remain)/75*0.06 : 0;
    let s=baseSpeed*warmF*(1+noise) + baseSpeed*surge;
    arr.push(Math.max(0.4, s));
  }
  return arr;
}

/* ============ 轨迹采样：逐秒位置 ============ */
function buildTrack(route, distanceMeters, paceSecPerKm){
  const baseSpeed=1000/paceSecPerKm;
  const totalSec=Math.round(distanceMeters/baseSpeed);
  let speeds=buildSpeedProfile(totalSec, baseSpeed);
  const sum=speeds.reduce((a,b)=>a+b,0);
  const f=distanceMeters/sum;
  speeds=speeds.map(s=>s*f);

  // 预计算路线上每个顶点的累计弧长
  const cum=[0];
  for(let i=1;i<route.length;i++){ cum.push(cum[i-1]+distance(route[i-1],route[i])); }
  const totalLen=cum[cum.length-1];

  function pointAt(d){
    d=Math.min(Math.max(d,0), totalLen);
    let lo=0, hi=cum.length-1;
    while(lo<hi){ const mid=(lo+hi+1)>>1; if(cum[mid]<=d) lo=mid; else hi=mid-1; }
    if(lo>=cum.length-1) return route[route.length-1];
    const segLen=cum[lo+1]-cum[lo]||1;
    const t=(d-cum[lo])/segLen;
    const a=route[lo], b=route[lo+1];
    return {lat:a.lat+(b.lat-a.lat)*t, lng:a.lng+(b.lng-a.lng)*t};
  }

  const baseEle=18+Math.random()*12;
  const t0=Date.now()-totalSec*1000;
  const track=[];
  let d=0;
  for(let t=0;t<speeds.length;t++){
    const spd=speeds[t];
    const p=pointAt(d);
    const ele=baseEle+5*Math.sin(2*PI*d/400+1)+2.5*Math.sin(2*PI*d/90+3)+0.5*(Math.random()-0.5);
    const cad=172+10*Math.sin(2*PI*t/20+0.8)+4*(Math.random()-0.5);
    track.push({lat:p.lat, lng:p.lng, ele:ele, t:t0+t*1000, dist:d, speed:spd, cadence:Math.round(cad)});
    d+=spd;
  }
  // 末点强制回到起点，保证闭环
  track[track.length-1]={...track[track.length-1], lat:route[route.length-1].lat, lng:route[route.length-1].lng, dist:totalLen};
  return track;
}

function distance(a,b){
  const dLat=(b.lat-a.lat)*PI/180, dLng=(b.lng-a.lng)*PI/180;
  const R=6371000;
  const s=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(a.lat*PI/180)*Math.cos(b.lat*PI/180)*Math.sin(dLng/2)*Math.sin(dLng/2);
  return R*2*Math.atan2(Math.sqrt(s), Math.sqrt(1-s));
}

/* ============ GPX 导出 ============ */
function toGpx(track, coordSys){
  const conv=coordSys==='gcj02'?wgs84ToGcj02:(p=>p);
  const lines=['<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="运动世界位置模拟器" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <trk><name>模拟跑步轨迹</name><trkseg>'];
  for(const p of track){
    const c=conv(p);
    const dt=new Date(p.t).toISOString();
    lines.push(`    <trkpt lat="${c.lat.toFixed(7)}" lon="${c.lng.toFixed(7)}"><ele>${p.ele.toFixed(1)}</ele><time>${dt}</time><extensions><cad>${p.cadence}</cad></extensions></trkpt>`);
  }
  lines.push('  </trkseg></trk>','</gpx>','');
  return lines.join('\n');
}

function download(filename, text){
  const blob=new Blob([text], {type:'application/gpx+xml'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 2000);
}

/* ============ 全局状态 ============ */
let map=null, routeLine=null, runner=null, route=null, track=null;
let anim={playing:false, t:0, raf:0, last:0};
let seed=(Date.now()%100000);
let coordSys='wgs84';
let userPicked=false;
let waypoints=[];        // 必经点 [{lat,lng}]
let waypointMode=false;  // 是否处于「添加必经点」模式
let wpMarkers=[];        // 必经点标记
let wpLine=null;         // 必经点预览虚线

function fmtDur(s){ s=Math.floor(s); const m=Math.floor(s/60), ss=s%60; return `${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`; }
function fmtPace(spd){ if(!spd||spd<=0.1) return '--'; const s=1000/spd; const m=Math.floor(s/60), ss=Math.round(s%60); return `${m}'${String(ss).padStart(2,'0')}"`; }

/* ============ 初始化地图 ============ */
function initMap(){
  map=L.map('map', {zoomControl:true}).setView([30.0, 114.0], 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom:19, attribution:'&copy; OpenStreetMap'
  }).addTo(map);
  map.on('click', e=>{
    if(waypointMode){ addWaypoint(e.latlng.lat, e.latlng.lng); }
    else { userPicked=true; setStart(e.latlng.lat, e.latlng.lng); }
  });
  setStart(30.0, 114.0); // 默认起点，打开即可直接生成
  if(navigator.geolocation){ navigator.geolocation.getCurrentPosition(
    pos=>{ if(!userPicked){ setStart(pos.coords.latitude, pos.coords.longitude); map.setView([pos.coords.latitude,pos.coords.longitude],16); } },
    ()=>{}, {enableHighAccuracy:true, timeout:8000});
  }
}

let startMarker=null;
function setStart(lat,lng){
  if(startMarker) map.removeLayer(startMarker);
  startMarker=L.marker([lat,lng]).addTo(map).bindPopup('起点').openPopup();
  drawWpPreview();
}

function addWaypoint(lat,lng){
  waypoints.push({lat,lng});
  const m=L.circleMarker([lat,lng], {radius:8, color:'#7c3aed', weight:2, fillColor:'#7c3aed', fillOpacity:1})
    .addTo(map).bindTooltip('必经点 '+waypoints.length);
  wpMarkers.push(m);
  drawWpPreview();
  const cnt=document.getElementById('wpCount'); if(cnt) cnt.textContent=waypoints.length;
}

function drawWpPreview(){
  if(wpLine) map.removeLayer(wpLine);
  const pts=[];
  if(startMarker){ const s=startMarker.getLatLng(); pts.push([s.lat,s.lng]); }
  pts.push(...waypoints.map(p=>[p.lat,p.lng]));
  if(pts.length>=2){ wpLine=L.polyline(pts, {color:'#7c3aed', weight:2, dashArray:'6,6', opacity:0.8}).addTo(map); }
}

function clearWaypoints(){
  wpMarkers.forEach(m=>map.removeLayer(m));
  wpMarkers=[]; waypoints=[];
  if(wpLine){ map.removeLayer(wpLine); wpLine=null; }
  const cnt=document.getElementById('wpCount'); if(cnt) cnt.textContent='0';
}

function toggleWaypointMode(){
  waypointMode=!waypointMode;
  const b=document.getElementById('btnWaypoint');
  b.textContent=waypointMode?'📍 必经点：开（点地图添加）':'📍 必经点：关';
  b.classList.toggle('btn-primary', waypointMode);
  const h=document.getElementById('wpHint'); if(h) h.style.display=waypointMode?'block':'none';
}

/* ============ 生成 & 播放 ============ */
function generate(){
  if(!startMarker){ alert('请先在地图上点选起点，或点「用我的位置」'); return; }
  const latlng=startMarker.getLatLng();
  const dist=parseInt(document.getElementById('dist').value,10);
  const pace=parseInt(document.getElementById('pace').value,10);
  route = waypoints.length>0
    ? generateWaypointRoute({lat:latlng.lat,lng:latlng.lng}, waypoints, dist, seed)
    : generateLoop(latlng.lat, latlng.lng, dist, seed);
  track=buildTrack(route, dist, pace);
  drawRoute();
  anim.t=0; anim.playing=false; updateStats(track[0],0);
  document.getElementById('btnPlay').disabled=false;
  document.getElementById('btnReset').disabled=false;
  document.getElementById('btnExport').disabled=false;
  resetRunner();
}

function drawRoute(){
  if(routeLine) map.removeLayer(routeLine);
  routeLine=L.polyline(route.map(p=>[p.lat,p.lng]), {color:'#0f766e', weight:4, opacity:0.7}).addTo(map);
  map.fitBounds(routeLine.getBounds(), {padding:[30,30]});
}

function resetRunner(){
  if(runner) map.removeLayer(runner);
  if(track && track.length){
    runner=L.circleMarker([track[0].lat, track[0].lng], {radius:9, color:'#fff', weight:2, fillColor:'#ef4444', fillOpacity:1}).addTo(map);
  }
}

function updateStats(p, idx){
  const elapsedSec=Math.round((p.t - track[0].t)/1000);
  document.getElementById('stTime').textContent=fmtDur(elapsedSec);
  document.getElementById('stDist').textContent=(p.dist/1000).toFixed(2);
  document.getElementById('stPace').textContent=fmtPace(p.speed);
  document.getElementById('stSpeed').textContent=(p.speed*3.6).toFixed(1);
  document.getElementById('stCadence').textContent=p.cadence;
}

function tick(dt){
  anim.t+=dt;
  const idx=Math.min(Math.floor(anim.t), track.length-1);
  const p=track[idx];
  runner.setLatLng([p.lat, p.lng]);
  updateStats(p, idx);
  if(idx>=track.length-1){ anim.playing=false; document.getElementById('btnPlay').textContent='▶ 播放'; return; }
}

function loop(ts){
  if(!anim.playing) return;
  if(anim.last===0) anim.last=ts;
  const dt=(ts-anim.last)/1000;
  anim.last=ts;
  const mul=parseInt(document.getElementById('speedMul').value,10);
  tick(dt*mul);
  if(anim.playing) anim.raf=requestAnimationFrame(loop);
}

/* ============ 绑定控件 ============ */
function bind(){
  document.getElementById('btnLocate').addEventListener('click', ()=>{
    if(!navigator.geolocation){ alert('浏览器不支持定位'); return; }
    navigator.geolocation.getCurrentPosition(pos=>{ userPicked=true; setStart(pos.coords.latitude,pos.coords.longitude); map.setView([pos.coords.latitude,pos.coords.longitude],16); }, ()=>alert('定位失败，请手动点地图选点'), {enableHighAccuracy:true, timeout:10000});
  });
  document.getElementById('btnRandom').addEventListener('click', ()=>{ seed=(Date.now()%100000); });
  document.getElementById('btnWaypoint').addEventListener('click', toggleWaypointMode);
  document.getElementById('btnClearWp').addEventListener('click', clearWaypoints);
  document.getElementById('dist').addEventListener('input', e=>{ document.getElementById('distVal').textContent=(parseInt(e.target.value,10)/1000).toFixed(2)+' km'; });
  document.getElementById('pace').addEventListener('input', e=>{ const s=parseInt(e.target.value,10); const m=Math.floor(s/60), ss=s%60; document.getElementById('paceVal').textContent=`${m}'${String(ss).padStart(2,'0')}"/km`; });
  document.getElementById('btnGenerate').addEventListener('click', generate);
  document.getElementById('btnPlay').addEventListener('click', ()=>{
    if(!track) return;
    if(anim.playing){ anim.playing=false; document.getElementById('btnPlay').textContent='▶ 播放'; return; }
    if(anim.t>=track.length-1) anim.t=0;
    anim.playing=true; anim.last=0;
    document.getElementById('btnPlay').textContent='⏸ 暂停';
    anim.raf=requestAnimationFrame(loop);
  });
  document.getElementById('btnReset').addEventListener('click', ()=>{
    if(!track) return; anim.playing=false; anim.t=0; anim.last=0;
    document.getElementById('btnPlay').textContent='▶ 播放';
    resetRunner(); updateStats(track[0],0);
  });
  document.getElementById('btnExport').addEventListener('click', ()=>{
    if(!track) return;
    const ts=new Date(track[0].t);
    const name='track_'+(ts.getMonth()+1)+ts.getDate()+'_'+Math.round(track[track.length-1].dist/1000)+'km.gpx';
    download(name, toGpx(track, coordSys));
  });
}

/* ============ PWA：注册 Service Worker ============ */
if('serviceWorker' in navigator){ window.addEventListener('load', ()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); }); }

initMap();
bind();

/* 自检（headless 验证用）：?selftest=1 自动生成一次并把结果写进标题 */
if(new URLSearchParams(location.search).has('selftest')){
  window.addEventListener('load', ()=>{
    setTimeout(()=>{
      try{
        setStart(30.5, 114.3);
        generate();
        const last=track[track.length-1];
        document.title='SELFTEST points='+track.length+' dist='+Math.round(last.dist)+' closed='+(Math.round(distance(track[0],last))===0);
      }catch(e){ document.title='SELFTEST ERR '+e.message; }
    }, 1500);
  });
}
