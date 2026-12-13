/* Nafta · Coach de técnica
   Analiza un video de costado (o la cámara en vivo) con MediaPipe Pose, todo en el navegador.
   Cuenta las repeticiones, mide ángulos, velocidad y tiempos, y puntúa cada rep con chequeos simples.
   Se suma a Nafta con una sola línea antes de </body>:  <script src="coach.js" defer></script>  */
(function(){
"use strict";
var CFG=Object.assign({
  vision:"https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0",
  model:"https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task",
  fps:15
},window.NAFTA_COACH||{});

/* ---------- utilidades ---------- */
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var DEG=180/Math.PI;
function ang(a,b,c){var x1=a.X-b.X,y1=a.Y-b.Y,x2=c.X-b.X,y2=c.Y-b.Y;var d=Math.hypot(x1,y1)*Math.hypot(x2,y2);if(!d)return NaN;return Math.acos(Math.max(-1,Math.min(1,(x1*x2+y1*y2)/d)))*DEG}
function median(a){a=a.filter(isFinite).slice().sort(function(x,y){return x-y});if(!a.length)return NaN;var m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2}
function pct(a,p){a=a.filter(isFinite).slice().sort(function(x,y){return x-y});if(!a.length)return NaN;return a[Math.min(a.length-1,Math.max(0,Math.round(p*(a.length-1))))]}
function maxOf(a,i0,i1,f){var b=-Infinity;for(var i=Math.max(0,i0);i<=Math.min(a.length-1,i1);i++){var v=f(a[i]);if(isFinite(v)&&v>b)b=v}return b}
function argBest(a,i0,i1,f,min){var bi=-1,b=min?Infinity:-Infinity;for(var i=Math.max(0,i0);i<=Math.min(a.length-1,i1);i++){var v=f(a[i]);if(!isFinite(v))continue;if(min?v<b:v>b){b=v;bi=i}}return bi}
function idxAt(F,t){var lo=0,hi=F.length-1;if(hi<0)return -1;while(lo<hi){var m=(lo+hi+1)>>1;if(F[m].t<=t)lo=m;else hi=m-1}return lo}
function f1(v,d){return isFinite(v)?v.toFixed(d==null?0:d).replace(".",","):"–"}
function sg(v,d){if(!isFinite(v))return "–";var t=f1(v,d);return /^-?0(,0+)?$/.test(t)?t.replace("-",""):(v>0?"+":"")+t}
function lsGet(k){try{return JSON.parse(localStorage.getItem("morfi:"+k))}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem("morfi:"+k,JSON.stringify(v))}catch(e){}}

/* Puntos de MediaPipe por lado del cuerpo */
var SIDE={L:{sh:11,el:13,wr:15,hip:23,kn:25,an:27,he:29,ft:31},R:{sh:12,el:14,wr:16,hip:24,kn:26,an:28,he:30,ft:32}};
var PARTS=["sh","el","wr","hip","kn","an","he","ft"];

/* ---------- ejercicios ---------- */
/* Cada chequeo: valor medido, cómo se califica (bien / más o menos / mal) y qué decir si falla. */
function grade(v,good,ok){if(!isFinite(v))return "na";return v<=good?"ok":v<=ok?"meh":"bad"}
var EJ={
  press:{
    nombre:"Push press / press militar",
    fases:["dip","empuje","arriba","bajada"],
    serie:"Altura de la carga vs hombro",
    minRango:25,
    analizar:repsPress,
    vivo:function(m){return[
      ["1","Codo",f1(m.elbow)+"°"],["2","Torso",sg(m.torso)+"°"],["3","Rodilla",f1(m.knee)+"°"],
      ["·","Antebrazo vs vertical",f1(m.forearm)+"°"],["·","Carga vs mediopié",sg(m.barMid)+" cm"],["·","Carga vs hombro",sg(m.barSh)+" cm"]]}
  },
  squat:{
    nombre:"Sentadilla",
    fases:["bajada","abajo","subida","arriba"],
    serie:"Altura de la cadera",
    minRango:15,
    analizar:repsSquat,
    vivo:function(m){return[
      ["3","Cadera vs rodilla",sg(m.depth)+" cm"],["4","Rodilla",f1(m.knee)+"°"],["2","Torso",sg(m.torso)+"°"],
      ["·","Hombro vs mediopié",sg(m.shMid)+" cm"],["·","Rodilla vs punta del pie",sg(m.kneeToe)+" cm"]]}
  }
};

/* ---------- análisis cuadro por cuadro ---------- */
/* raw: [{t, lm:[{x,y,v}x33] | null, wl: largo de pierna+torso en metros por lado}] */
function construir(raw,W,H){
  var vis={L:0,R:0};
  raw.forEach(function(r){if(!r.lm)return;["L","R"].forEach(function(s){PARTS.forEach(function(p){vis[s]+=r.lm[SIDE[s][p]].v||0})})});
  var lado=vis.L>=vis.R?"L":"R",I=SIDE[lado];
  /* metros por pixel: largo real (world landmarks) / largo en la imagen */
  var esc_=[];
  raw.forEach(function(r){if(!r.lm||!r.wl)return;var px=0;[["sh","hip"],["hip","kn"],["kn","an"]].forEach(function(s){var a=r.lm[I[s[0]]],b=r.lm[I[s[1]]];px+=Math.hypot((a.x-b.x)*W,(a.y-b.y)*H)});if(px>20)esc_.push(r.wl[lado]/px)});
  var mpp=median(esc_);if(!isFinite(mpp))mpp=1.75/H;
  /* puntos en metros, Y para arriba, suavizados ida y vuelta para no correr la señal */
  var P=PARTS.map(function(p){return raw.map(function(r){if(!r.lm)return null;var q=r.lm[I[p]];return{X:q.x*W*mpp,Y:-q.y*H*mpp}})});
  P.forEach(function(serie){suavizar(serie,0.55)});
  var fx=median(raw.map(function(r,i){var he=P[6][i],ft=P[7][i];return he&&ft?ft.X-he.X:NaN}));var dir=fx<0?-1:1;
  var F=raw.map(function(r,i){
    var o={t:r.t,ok:!!r.lm,lm:r.lm,lado:lado};
    if(!r.lm)return o;
    var q={};PARTS.forEach(function(p,k){q[p]=P[k][i]});
    var mid=(q.he.X+q.ft.X)/2;
    o.q=q;
    o.m={
      elbow:ang(q.sh,q.el,q.wr),
      knee:ang(q.hip,q.kn,q.an),
      torso:Math.atan2((q.sh.X-q.hip.X)*dir,q.sh.Y-q.hip.Y)*DEG,
      forearm:Math.atan2(Math.abs(q.wr.X-q.el.X),q.wr.Y-q.el.Y)*DEG,
      armV:Math.atan2((q.wr.X-q.sh.X)*dir,q.wr.Y-q.sh.Y)*DEG,
      barMid:(q.wr.X-mid)*dir*100,
      barSh:(q.wr.Y-q.sh.Y)*100,
      barY:q.wr.Y,
      hipH:(q.hip.Y-q.an.Y)*100,
      depth:(q.kn.Y-q.hip.Y)*100,
      hipY:q.hip.Y,
      shMid:(q.sh.X-mid)*dir*100,
      kneeToe:(q.kn.X-q.ft.X)*dir*100
    };
    return o;
  });
  velocidad(F,"barY","vBar");velocidad(F,"hipY","vHip");
  return{F:F,lado:lado,dir:dir,mpp:mpp,cobertura:raw.filter(function(r){return r.lm}).length/Math.max(1,raw.length)};
}
function suavizar(s,a){
  var prev=null;for(var i=0;i<s.length;i++){if(!s[i]){prev=null;continue}if(prev){s[i]={X:prev.X+a*(s[i].X-prev.X),Y:prev.Y+a*(s[i].Y-prev.Y)}}prev=s[i]}
  prev=null;for(i=s.length-1;i>=0;i--){if(!s[i]){prev=null;continue}if(prev){s[i]={X:prev.X+a*(s[i].X-prev.X),Y:prev.Y+a*(s[i].Y-prev.Y)}}prev=s[i]}
}
function velocidad(F,k,out){
  for(var i=0;i<F.length;i++){
    var a=F[Math.max(0,i-2)],b=F[Math.min(F.length-1,i+2)];
    if(F[i].m)F[i].m[out]=(a.m&&b.m&&b.t>a.t)?(b.m[k]-a.m[k])/(b.t-a.t):NaN;
  }
}

/* Busca excursiones de una señal: sube por encima de "alto" y vuelve debajo de "bajo". */
function excursiones(F,val,minRango,tol){
  var v=F.map(function(f){return f.m?val(f.m):NaN});
  var p10=pct(v,0.08),p90=pct(v,0.92),r=p90-p10;
  if(!(r>=minRango))return[];
  var lo=p10+0.3*r,hi=p10+0.7*r,out=[],arriba=false,c=-1,pk=-1,ultimoBajo=-1,finPrev=0;
  for(var i=0;i<v.length;i++){
    if(!isFinite(v[i]))continue;
    if(!arriba){
      if(v[i]<lo)ultimoBajo=i;
      if(v[i]>hi&&ultimoBajo>=0){arriba=true;c=ultimoBajo;pk=i}
    }else{
      if(v[i]>v[pk])pk=i;
      if(v[i]<lo){
        /* fin: sigue bajando hasta tocar la base o frenar */
        var j=i;while(j+1<v.length&&isFinite(v[j+1])&&v[j+1]<v[j]-0.2&&v[j]>p10+0.1*r)j++;
        var a=pk,b=pk;while(a-1>c&&v[a-1]>=v[pk]-tol)a--;while(b+1<j&&v[b+1]>=v[pk]-tol)b++;
        out.push({c:c,pico:pk,arr0:a,arr1:b,fin:j,inicioPrev:finPrev});
        finPrev=j;arriba=false;ultimoBajo=j;
      }
    }
  }
  return out;
}
function nFrames(F,seg){var dt=F.length>1?(F[F.length-1].t-F[0].t)/(F.length-1):1/15;return Math.max(1,Math.round(seg/dt))}

function repsPress(F){
  var ex=excursiones(F,function(m){return m.barSh},EJ.press.minRango,5),reps=[],n15=nFrames(F,1.5),n6=nFrames(F,0.6),n3=nFrames(F,0.3);
  ex.forEach(function(e,k){
    var desde=Math.max(e.inicioPrev,e.c-n15);
    var iDip=argBest(F,desde,e.arr0,function(f){return f.m&&f.m.knee},true);if(iDip<0)iDip=e.c;
    /* si no hubo dip (press estricto), el empuje arranca en el punto más bajo de la carga */
    var dipKnee=F[iDip].m.knee;
    if(dipKnee>165){iDip=argBest(F,desde,e.arr0,function(f){return f.m&&f.m.barY},true);if(iDip<0)iDip=e.c}
    /* inclinación del torso durante el dip, medida contra cómo estabas parado justo antes */
    var t0=F[Math.max(desde,iDip-n6)].m,torsoBase=t0?t0.torso:0;
    var torsoDip=maxOf(F,iDip-n6,iDip,function(f){return f.m&&Math.abs(f.m.torso-torsoBase)});
    var top=F.slice(e.arr0,e.arr1+1).map(function(f){return f.m});
    var codo=Math.max.apply(null,top.map(function(m){return m.elbow}).filter(isFinite));
    var brazo=median(top.map(function(m){return m.armV}));
    var sobreMedio=median(top.map(function(m){return m.barMid}));
    var atras=Math.max.apply(null,top.map(function(m){return -m.torso}).filter(isFinite));
    var tEmpuje=F[e.arr0].t-F[iDip].t,tArriba=F[e.arr1].t-F[e.arr0].t,tBajada=F[e.fin].t-F[e.arr1].t;
    var vPico=maxOf(F,iDip,e.arr0,function(f){return f.m&&f.m.vBar});
    var vProm=tEmpuje>0?(F[e.arr0].m.barY-F[iDip].m.barY)/tEmpuje:NaN;
    var chk=[
      {n:"Torso vertical en el dip",v:torsoDip,txt:f1(torsoDip)+"°",g:grade(torsoDip,5,10),cue:"Bajá recto en el dip, con el torso vertical."},
      {n:"Profundidad del dip (rodilla)",v:dipKnee,txt:f1(dipKnee)+"°",g:dipKnee>165?"na":dipKnee<115||dipKnee>158?"bad":dipKnee<125||dipKnee>152?"meh":"ok",
        cue:dipKnee<125?"El dip es muy profundo: bajá menos, que las rodillas queden cerca de 135°.":"Hacé el dip un poco más profundo, con las rodillas cerca de 135°."},
      {n:"Codos bloqueados arriba",v:codo,txt:f1(codo)+"°",g:codo>=170?"ok":codo>=160?"meh":"bad",cue:"Bloqueá los codos del todo arriba, a 170° o más."},
      {n:"Brazo vertical arriba",v:brazo,txt:sg(brazo)+"°",g:grade(Math.abs(brazo),8,15),cue:brazo>0?"Arriba la carga queda adelantada: llevala atrás, a la altura de la oreja.":"Arriba la carga queda muy atrás: terminá con el brazo vertical."},
      {n:"Carga sobre el mediopié",v:sobreMedio,txt:sg(sobreMedio)+" cm",g:grade(Math.abs(sobreMedio),5,10),cue:"Terminá con la carga justo encima del mediopié: metete debajo."},
      {n:"Sin tirarte atrás arriba",v:atras,txt:f1(Math.max(0,atras))+"°",g:grade(atras,5,10),cue:"No tires el torso para atrás al terminar: apretá glúteos y abdomen."},
      {n:"Bajada controlada",v:tBajada,txt:f1(tBajada,1)+" s",g:tBajada>=1.5?"ok":tBajada>=1.0?"meh":"bad",cue:"Bajá más lento: "+f1(tBajada,1)+" s abajo, apuntá a 1,5 a 2 s."}
    ];
    reps.push({
      i0:iDip,iA:e.arr0,iB:e.arr1,i1:e.fin,dip0:Math.max(desde,iDip-n6),iPico:e.pico,chk:chk,
      fase:function(i){return i<this.dip0?null:i<=this.i0?0:i<this.iA?1:i<=this.iB?2:i<=this.i1?3:null},
      nums:[["Dip (rodilla)",dipKnee>165?"sin dip":f1(dipKnee)+"°"],["Tiempo de empuje",f1(tEmpuje,1)+" s"],["Velocidad pico",f1(vPico,2)+" m/s"],["Velocidad media",f1(vProm,2)+" m/s"],["Arriba",f1(tArriba,1)+" s"],["Bajada",f1(tBajada,1)+" s"]],
      vPico:vPico
    });
  });
  comparar(reps,"Velocidad pico vs rep 1");
  return reps;
}

function repsSquat(F){
  var ex=excursiones(F,function(m){return -m.hipH},EJ.squat.minRango,3),reps=[],n5=nFrames(F,0.5);
  ex.forEach(function(e){
    var alto=-pct(F.map(function(f){return f.m?-f.m.hipH:NaN}),0.08);
    var i0=e.c;for(var i=e.c;i>=e.inicioPrev;i--){if(F[i].m&&F[i].m.hipH>=alto-3){i0=i;break}}
    var abajo=F[e.pico].m;
    var prof=maxOf(F,e.arr0,e.arr1,function(f){return f.m&&f.m.depth});
    var rodilla=Math.min.apply(null,F.slice(e.arr0,e.arr1+1).map(function(f){return f.m.knee}).filter(isFinite));
    var torso=abajo.torso,barra=abajo.shMid;
    /* cadera primero: cuánto se inclina el torso en el primer 40% de la subida */
    var meta=abajo.hipH+0.4*(alto-abajo.hipH),j=e.arr1;while(j<e.fin&&F[j].m&&F[j].m.hipH<meta)j++;
    var dTorso=F[j].m?F[j].m.torso-maxOf(F,e.arr0,e.arr1,function(f){return f.m&&f.m.torso}):NaN;
    var arribaRod=maxOf(F,e.fin,e.fin+n5,function(f){return f.m&&f.m.knee});
    var tBaja=F[e.arr0].t-F[i0].t,tSube=F[e.fin].t-F[e.arr1].t;
    var vPico=maxOf(F,e.arr1,e.fin,function(f){return f.m&&f.m.vHip});
    var chk=[
      {n:"Profundidad (cadera vs rodilla)",v:prof,txt:sg(prof)+" cm",g:prof>=0?"ok":prof>=-8?"meh":"bad",cue:"Bajá más: que la cadera llegue al menos a la altura de la rodilla."},
      {n:"Torso abajo",v:torso,txt:f1(torso)+"°",g:grade(torso,45,55),cue:"Abajo de todo, pecho más arriba: el torso se está yendo muy adelante."},
      {n:"Barra sobre el mediopié",v:barra,txt:sg(barra)+" cm",g:grade(Math.abs(barra),6,12),cue:"Mantené la barra encima del mediopié durante toda la rep."},
      {n:"Cadera y pecho suben juntos",v:dTorso,txt:sg(dTorso)+"°",g:grade(dTorso,8,15),cue:"Que no suba primero la cadera: empujá con pecho y cadera a la vez."},
      {n:"Extensión completa arriba",v:arribaRod,txt:f1(arribaRod)+"°",g:arribaRod>=168?"ok":arribaRod>=158?"meh":"bad",cue:"Terminá cada rep con rodillas y cadera bien extendidas."},
      {n:"Bajada controlada",v:tBaja,txt:f1(tBaja,1)+" s",g:tBaja>=1.2?"ok":tBaja>=0.8?"meh":"bad",cue:"Bajá más controlado: "+f1(tBaja,1)+" s, apuntá a 1,5 a 2 s."}
    ];
    reps.push({
      i0:i0,iA:e.arr0,iB:e.arr1,i1:e.fin,iPico:e.pico,chk:chk,
      fase:function(i){return i<this.i0?null:i<this.iA?0:i<=this.iB?1:i<=this.i1?2:null},
      nums:[["Rodilla abajo",f1(rodilla)+"°"],["Cadera vs rodilla",sg(prof)+" cm"],["Bajada",f1(tBaja,1)+" s"],["Subida",f1(tSube,1)+" s"],["Velocidad pico subiendo",f1(vPico,2)+" m/s"]],
      vPico:vPico
    });
  });
  comparar(reps,"Velocidad pico vs rep 1");
  return reps;
}
function comparar(reps,label){
  reps.forEach(function(r){
    var pts={ok:100,meh:70,bad:30},s=0,n=0;r.chk.forEach(function(c){if(c.g in pts){s+=pts[c.g];n++}});
    r.score=n?Math.round(s/n):0;
    if(reps[0]&&r!==reps[0]&&isFinite(r.vPico)&&reps[0].vPico>0)r.nums.push([label,sg((r.vPico/reps[0].vPico-1)*100)+"%"]);
    var malo=r.chk.filter(function(c){return c.g==="bad"})[0]||r.chk.filter(function(c){return c.g==="meh"})[0];
    r.cue=malo?{txt:malo.cue,g:malo.g}:{txt:"Rep limpia. Repetila así.",g:"ok"};
  });
}

/* ---------- MediaPipe ---------- */
var mp=null,cargando=null;
function cargar(){
  if(mp)return Promise.resolve(mp);
  if(cargando)return cargando;
  cargando=(async function(){
    var V=await import(CFG.vision+"/vision_bundle.mjs");
    var files=await V.FilesetResolver.forVisionTasks(CFG.vision+"/wasm");
    var opts=function(d){return{baseOptions:{modelAssetPath:CFG.model,delegate:d},runningMode:"VIDEO",numPoses:1,minPoseDetectionConfidence:0.5,minPosePresenceConfidence:0.5,minTrackingConfidence:0.5}};
    try{mp=await V.PoseLandmarker.createFromOptions(files,opts("GPU"))}catch(e){mp=await V.PoseLandmarker.createFromOptions(files,opts("CPU"))}
    return mp;
  })();
  cargando.catch(function(){cargando=null});
  return cargando;
}
var tsUlt=0;
function detectar(fuente,tms){
  tms=Math.max(tms,tsUlt+1);tsUlt=tms;
  var r=mp.detectForVideo(fuente,tms);
  if(!r||!r.landmarks||!r.landmarks.length)return{lm:null};
  var lm=r.landmarks[0].map(function(p){return{x:p.x,y:p.y,v:p.visibility==null?1:p.visibility}});
  var w=r.worldLandmarks&&r.worldLandmarks[0],wl=null;
  if(w){wl={};["L","R"].forEach(function(s){var I=SIDE[s],t=0;[["sh","hip"],["hip","kn"],["kn","an"]].forEach(function(p){var a=w[I[p[0]]],b=w[I[p[1]]];t+=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)});wl[s]=t})}
  return{lm:lm,wl:wl};
}

/* ---------- interfaz ---------- */
var css=`
.co-dlg{max-width:none!important;width:100%!important;height:100%;max-height:none!important;margin:0!important;border-radius:0!important;background:var(--bg)!important}
.co{display:flex;flex-direction:column;gap:12px;padding:12px;max-width:1100px;margin:0 auto}
.co-h{display:flex;align-items:center;gap:8px}
.co-h h3{flex:1;margin:0;font-family:var(--display);font-weight:800;font-size:22px;letter-spacing:-.02em}
.co-h select{width:auto!important;max-width:60%}
.co-body{display:flex;flex-direction:column;gap:12px}
@media (min-width:860px){.co-body{flex-direction:row;align-items:flex-start}.co-stage{flex:1.2}.co-pan{flex:1;max-height:calc(100vh - 90px);overflow:auto}}
.co-stage{position:relative;background:#0c100e;border-radius:18px;overflow:hidden;display:flex;align-items:center;justify-content:center;min-height:200px}
.co-stage video{display:block;width:100%;max-height:70vh;object-fit:contain}
.co-stage canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.co-msg{position:absolute;inset:auto 12px 12px;background:rgba(12,16,14,.82);color:#fff;border-radius:12px;padding:10px 12px;font-size:14px}
.co-ctl{display:flex;gap:8px;align-items:center}
.co-ctl input[type=range]{flex:1;accent-color:var(--accent)}
.co-ctl .btn{padding:10px 14px}
.co-pan{display:flex;flex-direction:column;gap:12px}
.co-top{display:flex;align-items:baseline;justify-content:space-between}
.co-top .t{font-family:var(--display);font-weight:800;font-size:22px;letter-spacing:-.02em}
.co-top .s{font-family:var(--display);font-weight:800;font-size:44px;line-height:1;font-variant-numeric:tabular-nums}
.co-top .s small{font-size:14px;color:var(--muted);font-weight:600}
.co-sub{font-size:13px;color:var(--muted)}
.co-fases{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.co-fases span{text-align:center;font-size:12.5px;padding:6px 2px;border-radius:8px;background:var(--bg);color:var(--muted);border:1px solid var(--line)}
.co-fases span.on{background:var(--accent);color:var(--accent-ink);border-color:transparent;font-weight:600}
.co-reps{display:flex;gap:6px;overflow-x:auto}
.co-reps button{flex:none;min-width:74px;border:1px solid var(--line);background:var(--bg);border-radius:12px;padding:6px 8px;text-align:left}
.co-reps button.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.co-reps small{display:block;font-size:11px;color:var(--muted)}
.co-reps b{font-family:var(--display);font-size:22px;font-variant-numeric:tabular-nums}
.co-reps i{display:flex;gap:2px;margin-top:3px}.co-reps i u{flex:1;height:4px;border-radius:2px;text-decoration:none}
.co-graf{width:100%;height:120px;display:block}
.co-vel{display:flex;align-items:baseline;gap:8px}
.co-vel b{font-family:var(--display);font-weight:800;font-size:40px;line-height:1;font-variant-numeric:tabular-nums}
.co-vel span{font-size:13px;color:var(--muted)}
.co-num{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px}
.co-num div{font-size:12px;color:var(--muted)}.co-num b{display:block;font-size:17px;color:var(--ink);font-variant-numeric:tabular-nums}
.co-lst{display:flex;flex-direction:column;gap:5px;font-size:14px}
.co-lst div{display:flex;align-items:center;gap:8px}
.co-lst div span:not(.k){flex:1}.co-lst div b{font-variant-numeric:tabular-nums}
.co-lst .k{flex:none;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:700;background:var(--line)}
.co-sq{width:10px;height:10px;border-radius:3px;flex:none}
.co-g-ok{background:#5cbf4a}.co-g-meh{background:#e0a21b}.co-g-bad{background:#e5432d}.co-g-na{background:var(--line)}
.co-cue{border-radius:14px;padding:12px 14px;font-weight:600;color:#fff}
.co-cue.ok{background:#3f8f33}.co-cue.meh{background:#b07a0c}.co-cue.bad{background:#c4321f}
.co-h4{font-family:var(--display);font-weight:700;font-size:16px;margin:0}
.co-hist{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}
.co-hist div{display:flex;justify-content:space-between;font-size:14px;border:1px solid var(--line);border-radius:12px;padding:8px 10px}
.co-hist b{font-family:var(--display)}
.co-ia{white-space:pre-wrap;font-size:14px;line-height:1.45}
`;

var S={ej:lsGet("coachEj")||"press",F:[],reps:[],modo:null,raf:0,stream:null,url:null,sel:-1,ultimaRep:-1};
var $=function(id){return document.getElementById(id)};

function montar(){
  var st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
  /* tarjeta en la pantalla principal, debajo de Entrenamiento */
  var card=document.createElement("section");card.className="card";card.id="coachCard";
  card.innerHTML='<h2>Coach de técnica</h2><div class="co-hist" id="coHist"></div>'+
    '<p class="aviso" style="margin:0 0 10px">Filmate de costado, con todo el cuerpo en cuadro y el celu quieto. El video no sale de tu teléfono.</p>'+
    '<div class="cargar"><button class="btn" id="coVid">Analizar un video<small>de la galería o grabarlo</small></button><button class="btn" id="coCam">Cámara en vivo<small>con el celu apoyado</small></button></div>'+
    '<input type="file" id="coFile" accept="video/*" hidden>';
  var secs=[].slice.call(document.querySelectorAll(".app > section")),ent=secs.filter(function(s){var h=s.querySelector("h2");return h&&/Entrenamiento/.test(h.textContent)})[0];
  if(ent)ent.after(card);else{var app=document.querySelector(".app")||document.body;app.appendChild(card)}
  var d=document.createElement("dialog");d.id="dCoach";d.className="co-dlg";
  d.innerHTML='<div class="co">'+
    '<div class="co-h"><h3>Coach</h3><select class="inp" id="coEj">'+Object.keys(EJ).map(function(k){return'<option value="'+k+'">'+esc(EJ[k].nombre)+'</option>'}).join("")+'</select><button type="button" class="ic" id="coX" aria-label="Cerrar">×</button></div>'+
    '<div class="co-body"><div style="display:flex;flex-direction:column;gap:8px;flex:1.2;min-width:0">'+
      '<div class="co-stage"><video id="coV" playsinline muted></video><canvas id="coC"></canvas><div class="co-msg" id="coMsg" hidden></div></div>'+
      '<div class="co-ctl" id="coCtl" hidden><button class="btn" id="coPlay" type="button">▶</button><input type="range" id="coT" min="0" max="1000" value="0"><button class="btn" id="coVel" type="button">1×</button></div>'+
    '</div><div class="co-pan" id="coPan"></div></div></div>';
  document.body.appendChild(d);
  $("coEj").value=S.ej;
  $("coVid").onclick=function(){$("coFile").value="";$("coFile").click()};
  $("coFile").onchange=function(){var f=this.files&&this.files[0];if(f)abrirVideo(f)};
  $("coCam").onclick=abrirCamara;
  $("coX").onclick=cerrar;
  d.addEventListener("close",parar);
  d.addEventListener("cancel",function(){parar()});
  $("coEj").onchange=function(){S.ej=this.value;lsSet("coachEj",S.ej);recalcular();if(S.modo==="video")guardarHist()};
  $("coPlay").onclick=function(){var v=$("coV");if(v.paused){if(v.ended)v.currentTime=0;v.play()}else v.pause()};
  $("coVel").onclick=function(){var v=$("coV");v.playbackRate=v.playbackRate===1?0.5:v.playbackRate===0.5?0.25:1;this.textContent=(v.playbackRate===1?"1":v.playbackRate===0.5?"½":"¼")+"×"};
  $("coT").oninput=function(){var v=$("coV");if(v.duration)v.currentTime=this.value/1000*v.duration};
  pintarHist();
}

function msg(t){var m=$("coMsg");m.hidden=!t;m.textContent=t||""}
function parar(){
  cancelAnimationFrame(S.raf);S.raf=0;
  var v=$("coV");if(v){v.pause();v.removeAttribute("src");v.srcObject=null;v.load()}
  if(S.stream){S.stream.getTracks().forEach(function(t){t.stop()});S.stream=null}
  if(S.url){URL.revokeObjectURL(S.url);S.url=null}
  S.modo=null;
}
function cerrar(){parar();$("dCoach").close()}
function abrir(){var d=$("dCoach");if(!d.open)d.showModal();$("coPan").innerHTML="";$("coPan")._h=null;$("coCtl").hidden=true;S.sel=-1;S.ia="";S.raw=null}

async function abrirVideo(file){
  parar();abrir();S.modo="video";S.F=[];S.reps=[];
  var v=$("coV");S.url=URL.createObjectURL(file);v.src=S.url;v.muted=true;
  msg("Cargando el detector de pose…");
  try{await cargar()}catch(e){msg("No pude cargar el detector. Revisá tu internet y probá de nuevo.");return}
  try{
    await new Promise(function(ok,no){if(v.readyState>=1)ok();else{v.onloadedmetadata=ok;v.onerror=function(){no(new Error("video"))}}});
    try{await v.play();v.pause()}catch(e){}
  }catch(e){msg("No pude abrir ese video. Probá con un .mp4 o .mov.");return}
  var dur=v.duration,paso=1/CFG.fps,raw=[],gen=S.url;
  if(!(dur>0)){msg("No pude leer la duración del video.");return}
  if(dur>120){msg("El video dura más de 2 minutos: analizo solo los primeros 2.");dur=120}
  for(var t=0;t<=dur&&S.url===gen;t+=paso){
    await irA(v,t);
    if(S.url!==gen)return;
    var r=detectar(v,t*1000);r.t=t;raw.push(r);
    if(raw.length%5===0)msg("Analizando… "+Math.round(t/dur*100)+"%");
    if(raw.length%3===0)await new Promise(function(ok){setTimeout(ok,0)});
  }
  S.raw=raw;S.W=v.videoWidth;S.H=v.videoHeight;
  recalcular();
  guardarHist();
  v.currentTime=0;$("coCtl").hidden=false;
  if(S.cob<0.6)msg("Te veo poco en este video. Filmá de costado, cuerpo entero, con buena luz.");
  else if(!S.reps.length)msg("No encontré repeticiones de "+EJ[S.ej].nombre.toLowerCase()+". ¿Elegiste bien el ejercicio arriba?");
  else msg("");
  v.onplay=function(){$("coPlay").textContent="❚❚"};v.onpause=function(){$("coPlay").textContent="▶"};
  bucleVideo();
}
function irA(v,t){return new Promise(function(ok){var listo=false,fin=function(){if(listo)return;listo=true;v.removeEventListener("seeked",fin);ok()};v.addEventListener("seeked",fin);v.currentTime=t;setTimeout(fin,1500)})}
function recalcular(){
  if(!S.raw)return;
  var b=construir(S.raw,S.W,S.H);S.F=b.F;S.cob=b.cobertura;
  S.reps=EJ[S.ej].analizar(S.F);
}
function bucleVideo(){
  var v=$("coV");
  var paso=function(){
    if(S.modo!=="video")return;
    var i=idxAt(S.F,v.currentTime);
    dibujar(i);panel(i);
    if(v.duration)$("coT").value=Math.round(v.currentTime/v.duration*1000);
    S.raf=requestAnimationFrame(paso);
  };
  paso();
}

async function abrirCamara(){
  parar();abrir();S.modo="cam";S.raw=[];S.F=[];S.reps=[];
  var v=$("coV");
  msg("Pidiendo la cámara…");
  try{S.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment",width:{ideal:1280},height:{ideal:720}},audio:false})}
  catch(e){msg("No pude usar la cámara. Revisá el permiso del navegador.");return}
  v.srcObject=S.stream;try{await v.play()}catch(e){}
  msg("Cargando el detector de pose…");
  try{await cargar()}catch(e){msg("No pude cargar el detector. Revisá tu internet y probá de nuevo.");return}
  msg("Ponete de costado, con todo el cuerpo en cuadro.");
  var t0=performance.now(),ultimo=-1,cuenta=0;
  var paso=function(){
    if(S.modo!=="cam")return;
    if(v.readyState>=2&&v.currentTime!==ultimo){
      ultimo=v.currentTime;var t=(performance.now()-t0)/1000;
      var r=detectar(v,performance.now());r.t=t;S.raw.push(r);
      while(S.raw.length&&t-S.raw[0].t>90)S.raw.shift();
      S.W=v.videoWidth;S.H=v.videoHeight;
      if(++cuenta%4===0||S.F.length<5){recalcular();if(r.lm)msg("");if(S.reps.length!==S.ultimaRep){S.ultimaRep=S.reps.length}}
    }
    var i=S.F.length-1,ult=S.raw[S.raw.length-1];
    dibujar(i,ult&&ult.lm&&S.F[i]?{lm:ult.lm,lado:S.F[i].lado}:null);panel(i);
    S.raf=requestAnimationFrame(paso);
  };
  paso();
}

/* ---------- dibujo sobre el video ---------- */
function dibujar(i,vivo){
  var c=$("coC"),v=$("coV"),ctx=c.getContext("2d");
  var r=c.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  if(c.width!==Math.round(r.width*dpr)||c.height!==Math.round(r.height*dpr)){c.width=Math.round(r.width*dpr);c.height=Math.round(r.height*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
  var f=vivo||S.F[i];if(!f||!f.lm||!v.videoWidth)return;
  /* el video se ve con object-fit:contain: calculo dónde cae la imagen */
  var k=Math.min(r.width/v.videoWidth,r.height/v.videoHeight),w=v.videoWidth*k,h=v.videoHeight*k,ox=(r.width-w)/2,oy=(r.height-h)/2;
  var I=SIDE[f.lado],P=function(p){var q=f.lm[I[p]];return[ox+q.x*w,oy+q.y*h]};
  /* línea del mediopié */
  var he=P("he"),ft=P("ft"),mx=(he[0]+ft[0])/2;
  ctx.save();ctx.setLineDash([3,6]);ctx.strokeStyle="rgba(255,255,255,.75)";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(mx,oy+4);ctx.lineTo(mx,(he[1]+ft[1])/2);ctx.stroke();ctx.restore();
  ctx.fillStyle="rgba(255,255,255,.85)";ctx.font="12px system-ui";ctx.fillText("mediopié",mx+6,(he[1]+ft[1])/2-6);
  /* recorrido de la carga (press) o de la cadera (sentadilla), últimos 2 segundos */
  var traza=S.ej==="press"?"wr":"hip";ctx.fillStyle="rgba(255,255,255,.8)";
  for(var j=Math.max(0,i-CFG.fps*2);j<=i;j++){var g=S.F[j];if(!g||!g.lm)continue;var q=g.lm[SIDE[g.lado][traza]];ctx.beginPath();ctx.arc(ox+q.x*w,oy+q.y*h,2,0,7);ctx.fill()}
  /* esqueleto del lado que mira a la cámara */
  var rep=repEn(i),est={};
  if(rep)rep.chk.forEach(function(c,n){est[n]=c.g});
  var col={ok:"#b6f23a",meh:"#f2b13a",bad:"#ff4d6d",na:"#b6f23a"};
  var linea=function(a,b,cl){var A=P(a),B=P(b);ctx.strokeStyle=cl;ctx.lineWidth=4;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.stroke()};
  var cBrazo=col[(S.ej==="press"?est[2]:null)||"ok"],cTorso=col[(S.ej==="press"?est[0]:est[1])||"ok"],cPierna=col[(S.ej==="press"?est[1]:est[0])||"ok"];
  linea("sh","el",cBrazo);linea("el","wr",cBrazo);linea("sh","hip",cTorso);linea("hip","kn",cPierna);linea("kn","an",cPierna);linea("an","he",cPierna);linea("he","ft",cPierna);
  var marcas=[["el","1"],["sh","2"],["hip","3"],["kn","4"]];
  marcas.forEach(function(m){var A=P(m[0]);ctx.fillStyle="#1b2420";ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.beginPath();ctx.arc(A[0],A[1],9,0,7);ctx.fill();ctx.stroke();ctx.fillStyle="#fff";ctx.font="bold 11px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(m[1],A[0],A[1]+.5)});
  ctx.textAlign="start";ctx.textBaseline="alphabetic";
  var W_=P("wr");ctx.strokeStyle="#35d0ff";ctx.lineWidth=3;ctx.beginPath();ctx.arc(W_[0],W_[1],10,0,7);ctx.stroke();
}
function repEn(i){
  var R=S.reps;if(!R.length)return null;
  if(S.sel>=0&&R[S.sel]&&i>=R[S.sel].i0-2&&i<=R[S.sel].i1+2)return R[S.sel];
  for(var k=R.length-1;k>=0;k--){if(i>=(R[k].dip0!=null?R[k].dip0:R[k].i0))return R[k]}
  return R[0];
}

/* ---------- panel ---------- */
/* El panel se arma por bloques y solo se reescribe el bloque que cambió, así los botones responden aunque el video corra. */
var BLOQ=["top","fases","reps","grafH","graf","vel","nums","vivo","chk","cue","ia"];
function armarPanel(){
  var pan=$("coPan");
  pan.innerHTML=BLOQ.map(function(b){return'<div data-b="'+b+'"></div>'}).join("");
  pan.querySelector('[data-b="graf"]').innerHTML='<canvas class="co-graf" id="coG"></canvas>';
  pan.onclick=function(ev){
    var b=ev.target.closest("[data-rep]");
    if(b){var k=+b.dataset.rep,R=S.reps;S.sel=k;var v=$("coV");if(S.modo==="video"&&R[k]){v.pause();v.currentTime=S.F[R[k].dip0!=null?R[k].dip0:R[k].i0].t}return}
    if(ev.target.closest("#coIA"))pedirIA();
  };
  pan._h={};
}
function bloque(b,h){var pan=$("coPan");if(pan._h[b]===h)return;pan._h[b]=h;pan.querySelector('[data-b="'+b+'"]').innerHTML=h}
function panel(i){
  var pan=$("coPan");if(!pan._h||!pan.firstChild)armarPanel();
  var E=EJ[S.ej],f=S.F[i],R=S.reps,rep=repEn(i),ri=rep?R.indexOf(rep):-1;
  var fase=rep?rep.fase(i):null;
  var total=R.length?Math.round(R.reduce(function(a,r){return a+r.score},0)/R.length):null;
  var vel=f&&f.m?(S.ej==="press"?f.m.vBar:f.m.vHip):NaN;
  bloque("top",'<div class="co-top"><div><div class="t">'+esc(E.nombre)+'</div><div class="co-sub">'+(R.length?(rep?"rep "+(ri+1)+" de "+R.length:R.length+" reps"):"sin repeticiones todavía")+(total!=null?" · promedio "+total:"")+'</div></div>'+
    '<div class="s">'+(rep?rep.score:"–")+'<small>/100</small></div></div>');
  bloque("fases",'<div class="co-fases">'+E.fases.map(function(n,k){return'<span class="'+(fase===k?"on":"")+'">'+esc(n)+'</span>'}).join("")+'</div>');
  bloque("reps",R.length?'<div class="co-reps">'+R.map(function(r,k){return'<button type="button" data-rep="'+k+'" class="'+(r===rep?"on":"")+'"><small>rep '+(k+1)+'</small><b>'+r.score+'</b><i>'+r.chk.map(function(c){return'<u class="co-g-'+c.g+'"></u>'}).join("")+'</i></button>'}).join("")+'</div>':"");
  bloque("grafH",'<div class="co-h4" style="display:flex;justify-content:space-between"><span>'+esc(E.serie)+'</span><span class="co-sub">'+(f?f1(f.t,1):"0")+' s</span></div>');
  bloque("vel",'<div class="co-vel"><b>'+f1(Math.abs(vel),2)+'</b><span>m/s '+(!isFinite(vel)||Math.abs(vel)<0.05?"quieto":vel>0?"subiendo":"bajando")+'</span></div>');
  bloque("nums",rep?'<div class="co-h4">Rep '+(ri+1)+' en números</div><div class="co-num">'+rep.nums.map(function(n){return'<div>'+esc(n[0])+'<b>'+esc(n[1])+'</b></div>'}).join("")+'</div>':"");
  bloque("vivo",f&&f.m?'<div class="co-h4">En vivo</div><div class="co-lst">'+E.vivo(f.m).map(function(x){return'<div><span class="k">'+esc(x[0])+'</span><span>'+esc(x[1])+'</span><b>'+esc(x[2])+'</b></div>'}).join("")+'</div>':"");
  bloque("chk",rep?'<div class="co-h4">Chequeos de la rep '+(ri+1)+'</div><div class="co-lst">'+rep.chk.map(function(c){return'<div><i class="co-sq co-g-'+c.g+'"></i><span>'+esc(c.n)+'</span><b>'+esc(c.g==="na"?"–":c.txt)+'</b></div>'}).join("")+'</div>':"");
  bloque("cue",rep?'<div class="co-cue '+rep.cue.g+'">'+esc(rep.cue.txt)+'</div>':"");
  bloque("ia",S.modo==="video"&&R.length?'<button class="btn" type="button" id="coIA" style="width:100%"'+(S.iaCargando?" disabled":"")+'>Pedile a Claude una devolución de la serie</button><div class="co-ia">'+esc(S.ia||"")+'</div>':"");
  grafico(i);
}
function grafico(i){
  var c=$("coG");if(!c)return;
  var r=c.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  if(c.width!==Math.round(r.width*dpr)){c.width=Math.round(r.width*dpr);c.height=Math.round(r.height*dpr)}
  var ctx=c.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
  var F=S.F;if(F.length<2)return;
  var val=S.ej==="press"?function(m){return m.barSh}:function(m){return m.hipH};
  var vk=S.ej==="press"?"vBar":"vHip";
  var t0=F[0].t,t1=Math.max(F[F.length-1].t,t0+1),ys=F.map(function(f){return f.m?val(f.m):NaN});
  var lo=pct(ys,0),hi=pct(ys,1);if(!(hi>lo)){lo=0;hi=1}
  var gh=r.height*0.68,X=function(t){return(t-t0)/(t1-t0)*r.width},Y=function(v){return 4+(1-(v-lo)/(hi-lo))*(gh-8)};
  var cs=getComputedStyle(document.documentElement),muted=cs.getPropertyValue("--muted")||"#888",line=cs.getPropertyValue("--line")||"#ccc";
  ctx.strokeStyle=line;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,gh);ctx.lineTo(r.width,gh);ctx.stroke();
  ctx.beginPath();var on=false;
  for(var k=0;k<F.length;k++){var y=ys[k];if(!isFinite(y)){on=false;continue}var x=X(F[k].t);if(on)ctx.lineTo(x,Y(y));else{ctx.moveTo(x,Y(y));on=true}}
  ctx.strokeStyle="#22b8d8";ctx.lineWidth=2.5;ctx.stroke();
  /* velocidad debajo */
  var vmax=0.01;F.forEach(function(f){if(f.m&&isFinite(f.m[vk]))vmax=Math.max(vmax,Math.abs(f.m[vk]))});
  var base=r.height-14,hv=r.height-gh-18;
  F.forEach(function(f){if(!f.m||!isFinite(f.m[vk]))return;var v=f.m[vk],x=X(f.t),hh=Math.abs(v)/vmax*hv;ctx.fillStyle=v>0?"#ff4d8d":"rgba(150,150,150,.5)";if(v>0)ctx.fillRect(x,base-hh,1.6,hh);else ctx.fillRect(x,base,1.6,Math.min(12,hh/2))});
  ctx.fillStyle=muted;ctx.font="11px system-ui";
  S.reps.forEach(function(rp,n){ctx.fillText(String(n+1),X(F[rp.iPico].t)-3,12)});
  ctx.fillText("m/s",2,base-hv+8);
  if(F[i]){var cx=X(F[i].t);ctx.strokeStyle=cs.getPropertyValue("--ink")||"#000";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(cx,0);ctx.lineTo(cx,r.height);ctx.stroke()}
}

/* ---------- historial y devolución de Claude ---------- */
function guardarHist(){
  if(!S.reps.length)return;
  var h=lsGet("coach")||[],hoy=new Date();
  var reg={fecha:hoy.toISOString(),ej:S.ej,reps:S.reps.map(function(r){return r.score}),cue:S.reps.slice().sort(function(a,b){return a.score-b.score})[0].cue.txt};
  if(h.length&&h[0].id===S.url)h[0]=Object.assign(reg,{id:S.url});else h.unshift(Object.assign(reg,{id:S.url}));
  lsSet("coach",h.slice(0,40));pintarHist();
}
function pintarHist(){
  var box=$("coHist");if(!box)return;var h=(lsGet("coach")||[]).slice(0,3);
  box.innerHTML=h.map(function(r){var p=Math.round(r.reps.reduce(function(a,b){return a+b},0)/r.reps.length);var d=new Date(r.fecha);
    return'<div><span>'+esc((EJ[r.ej]||{nombre:r.ej}).nombre)+' · '+r.reps.length+' reps<br><small class="co-sub">'+d.toLocaleDateString("es-AR",{day:"numeric",month:"short"})+' · '+esc(r.cue)+'</small></span><b>'+p+'</b></div>'}).join("");
}
async function pedirIA(){
  var aj=lsGet("ajustes")||{};
  if(S.iaCargando)return;
  if(!aj.key){S.ia="Para esto pegá tu API key de Claude en Ajustes (el botón redondo de arriba a la derecha).";return}
  S.iaCargando=true;S.ia="Claude está mirando los números…";
  var datos=S.reps.map(function(r,k){return{rep:k+1,puntaje:r.score,numeros:Object.fromEntries(r.nums),chequeos:r.chk.map(function(c){return c.n+": "+c.txt+" ("+({ok:"bien",meh:"mejorable",bad:"mal",na:"sin dato"}[c.g])+")"})}});
  var prompt="Sos un coach de fuerza. Analicé con visión por computadora un video de costado de una serie de "+EJ[S.ej].nombre+". Estos son los números de cada repetición (ángulos en grados, distancias en cm, tiempos en s, velocidades en m/s; son estimaciones de un video):\n"+JSON.stringify(datos,null,1)+
    "\n\nEscribí en español rioplatense, tuteando con voseo, una devolución corta: qué salió bien, las 2 correcciones más importantes en orden, y un consejo para la próxima serie (carga o tempo). Máximo 120 palabras, sin títulos ni markdown.";
  try{
    var r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"content-type":"application/json","x-api-key":aj.key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
      body:JSON.stringify({model:aj.modelo||"claude-sonnet-5-5",max_tokens:16000,messages:[{role:"user",content:prompt}]})});
    var j=await r.json().catch(function(){return null});
    if(!r.ok)throw new Error((j&&j.error&&j.error.message)||("HTTP "+r.status));
    S.ia=((j&&j.content)||[]).filter(function(x){return x.type==="text"}).map(function(x){return x.text}).join("").trim()||"Claude no devolvió texto.";
  }catch(e){S.ia="No pude hablar con Claude: "+(e.message||e)}
  S.iaCargando=false;
}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",montar);else montar();
window.NaftaCoach={abrirVideo:abrirVideo,estado:function(){return S},construir:construir,EJ:EJ};
})();
