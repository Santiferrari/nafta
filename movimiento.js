/* Nafta · Movimiento
   Pasos del día contra la meta, ritmo, promedios, distancia, tiempo activo, hora pico y cadencia por hora.
   Una web no puede leer Salud de Apple: los datos llegan con un Atajo de iOS que abre
     https://santiferrari.github.io/nafta/#pasos&h=7:120;8:340&dias=2026-12-12:8450;2026-12-13:502
   (h = pasos por hora de hoy, dias = total por día), o copiando ese mismo texto y tocando "Pegar del Atajo".
   Todo queda en localStorage, en "morfi:pasos".  */
(function(){
"use strict";
var ATAJO="Nafta Pasos";
var $=function(id){return document.getElementById(id)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var nf=new Intl.NumberFormat("es-AR");
function lsGet(k){try{return JSON.parse(localStorage.getItem("morfi:"+k))}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem("morfi:"+k,JSON.stringify(v))}catch(e){}}
function keyOf(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function dateOf(k){var p=k.split("-");return new Date(+p[0],+p[1]-1,+p[2])}
function shift(k,n){var d=dateOf(k);d.setDate(d.getDate()+n);return keyOf(d)}
function hoy(){return keyOf(new Date())}
function dec(v,d){return v.toLocaleString("es-AR",{minimumFractionDigits:d,maximumFractionDigits:d})}
function hh(h){return String(h).padStart(2,"0")+":00"}

/* ---------- datos ---------- */
var P=Object.assign({meta:10000,alt:0,paso:0,dias:{},sync:0,via:""},lsGet("pasos")||{});
if(!P.dias||typeof P.dias!=="object")P.dias={};
function guardar(){lsSet("pasos",P)}
function altura(){if(P.alt)return P.alt;var c=lsGet("config");return(c&&c.perfil&&+c.perfil.alt)||0}
function pasoCm(){if(P.paso)return P.paso;var a=altura();return a?Math.round(a*0.415):72}

/* Números como los escribe el Atajo: "8450", "8.450", "8,450" o "120,5" */
function n(v){
  v=String(v==null?"":v).replace(/[^\d.,]/g,"");if(!v)return NaN;
  if(/^\d{1,3}([.,]\d{3})+$/.test(v))v=v.replace(/[.,]/g,"");else v=v.replace(",",".");
  var x=parseFloat(v);return isFinite(x)&&x>=0?Math.round(x):NaN;
}
function fechaK(v){
  v=String(v||"").trim();var m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");
  m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
  return "";
}
/* Lee "pasos&d=...&h=...&dias=...&n=..." (hash de la URL o texto copiado). Devuelve cuántos días tocó, o 0. */
function importar(txt){
  txt=String(txt||"").trim().replace(/^#/,"");
  var i=txt.indexOf("pasos");if(i<0)return 0;txt=txt.slice(i+5).replace(/^[&?]/,"");
  try{txt=decodeURIComponent(txt)}catch(e){}
  var q={};txt.split("&").forEach(function(par){var j=par.indexOf("=");if(j>0)q[par.slice(0,j).trim().toLowerCase()]=par.slice(j+1)});
  var k=fechaK(q.d)||hoy(),toc={};
  String(q.dias||"").split(/[;|\n]+/).forEach(function(e){
    var j=e.lastIndexOf(":");if(j<0)return;var dk=fechaK(e.slice(0,j)),v=n(e.slice(j+1));
    if(!dk||!isFinite(v))return;var d=P.dias[dk]||(P.dias[dk]={n:0,h:null});d.n=v;toc[dk]=1;
  });
  if(q.h){
    var hs=new Array(24).fill(0),alguna=false;
    String(q.h).split(/[;|\n]+/).forEach(function(e){
      var j=e.indexOf(":");if(j<0)return;var h=parseInt(e.slice(0,j),10),v=n(e.slice(j+1));
      if(h>=0&&h<24&&isFinite(v)){hs[h]+=v;alguna=true}
    });
    if(alguna){var d=P.dias[k]||(P.dias[k]={n:0,h:null});d.h=hs;d.n=Math.max(d.n||0,hs.reduce(function(a,b){return a+b},0));toc[k]=1}
  }
  if(isFinite(n(q.n))){var d2=P.dias[k]||(P.dias[k]={n:0,h:null});d2.n=n(q.n);toc[k]=1}
  var c=Object.keys(toc).length;
  if(c){P.sync=Date.now();P.via="atajo";podar();guardar()}
  return c;
}
function podar(){var lim=shift(hoy(),-120);Object.keys(P.dias).forEach(function(k){if(k<lim)delete P.dias[k]})}

/* ---------- cálculos ---------- */
function calc(){
  var k=hoy(),d=P.dias[k]||{n:0,h:null},ahora=new Date(),hr=ahora.getHours()+ahora.getMinutes()/60;
  var meta=P.meta||10000,pasos=d.n||0;
  /* ritmo: la meta repartida entre las 7 y las 22 */
  var frac=Math.max(0,Math.min(1,(hr-7)/15)),esperado=Math.round(meta*frac),dif=pasos-esperado;
  function prom(a,b){var v=[];for(var i=a;i<=b;i++){var x=P.dias[shift(k,-i)];if(x&&x.n)v.push(x.n)}return v.length?Math.round(v.reduce(function(s,y){return s+y},0)/v.length):0}
  var p7=prom(1,7),p14=prom(8,14);
  var pc=pasoCm(),km=pasos*pc/100000;
  var act=null,pico=null;
  if(d.h){
    act=0;d.h.forEach(function(v){if(v>=1000)act+=Math.min(60,v/105)});act=Math.round(act);
    var mx=-1,mh=0;d.h.forEach(function(v,i){if(v>mx){mx=v;mh=i}});if(mx>0)pico={h:mh,n:mx};
  }
  return{k:k,d:d,meta:meta,pasos:pasos,esperado:esperado,dif:dif,frac:frac,p7:p7,p14:p14,pc:pc,km:km,act:act,pico:pico,ahora:ahora};
}
function hace(t){
  if(!t)return"Sin sincronizar";var m=Math.round((Date.now()-t)/60000);
  if(m<2)return"Sincronizado ahora";if(m<60)return"Sincronizado hace "+m+" min";
  var h=Math.round(m/60);if(h<24)return"Sincronizado hace "+h+" h";
  return"Sincronizado el "+new Date(t).toLocaleDateString("es-AR",{day:"numeric",month:"short"}).replace(".","");
}

/* ---------- pantalla ---------- */
var css=`
.mv-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding-top:6px}
.mv-dia{font-family:var(--mono);font-weight:700;font-size:13px;letter-spacing:.2em;text-transform:uppercase}
.mv-sync{font-size:14px;color:var(--muted);margin-top:4px;display:flex;align-items:center;gap:7px}
.mv-sync i{width:7px;height:7px;border-radius:50%;background:var(--dim)}
.mv-sync i.on{background:var(--ink)}
.mv-badge{display:flex;align-items:center;gap:8px;background:var(--surface2);border:0;border-radius:8px;padding:9px 12px;font-family:var(--mono);font-weight:700;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink);white-space:nowrap}
.mv-badge svg{width:16px;height:16px;fill:none;stroke:var(--muted);stroke-width:1.8;stroke-linecap:round}
.mv-hero{padding:16px 0 0}
.mv-n{font-family:var(--display);font-weight:700;font-size:92px;line-height:.95;letter-spacing:-.045em;font-variant-numeric:tabular-nums;margin:4px 0 18px}
.mv-n.cero{color:var(--dim)}
.mv-ritmo{display:flex;justify-content:space-between;align-items:center;gap:10px}
.mv-ritmo .lbl{white-space:nowrap}
.mv-chip{display:inline-flex;align-items:center;gap:8px;background:var(--surface);border-radius:8px;padding:9px 11px;font-family:var(--mono);font-weight:700;font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.mv-chip svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.mv-g{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.mv-c .lbl{font-size:10.5px;letter-spacing:.1em}
.mv-c{background:var(--surface);border-radius:14px;padding:16px;min-height:142px;display:flex;flex-direction:column;gap:12px}
.mv-c .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:6px}
.mv-c .hd svg{width:18px;height:18px;fill:none;stroke:var(--muted);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.mv-c .v{font-family:var(--display);font-weight:700;font-size:38px;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums;margin-top:auto}
.mv-c .v small{font-family:var(--mono);font-size:12px;font-weight:400;letter-spacing:.1em;color:var(--muted);margin-left:4px}
.mv-c .tx{font-size:14px;color:var(--muted);margin-top:auto;line-height:1.4}
.mv-cad{display:flex;align-items:flex-end;gap:3px;height:110px;margin:18px 0 10px;border-bottom:1px solid var(--line);position:relative}
.mv-cad i{flex:1;background:var(--dim);border-radius:2px 2px 0 0;min-height:0}
.mv-cad i.pk{background:var(--ink)}
.mv-cad i.z{height:2px!important;background:var(--line);border-radius:1px;margin-bottom:-1px}
.mv-cad i.fu{opacity:.35}
.mv-cad b{position:absolute;top:-4px;bottom:-1px;width:1px;background:var(--muted);opacity:.6}
.mv-ax{display:flex;justify-content:space-between}
.mv-paso{display:flex;align-items:center;gap:14px}
.mv-paso .ico{width:52px;height:52px;border-radius:10px;background:var(--surface2);display:grid;place-items:center;flex:none}
.mv-paso .ico svg{width:24px;height:24px;fill:var(--ink)}
.mv-paso .t{flex:1;min-width:0}
.mv-paso .t div{font-size:14px;color:var(--muted);margin-top:3px}
.mv-paso .btn{flex:none;padding:11px 14px}
.mv-sem{display:flex;align-items:flex-end;gap:5px;height:96px;position:relative;margin-top:6px}
.mv-sem div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:6px;min-width:0}
.mv-sem i{display:block;width:100%;border-radius:2px;background:var(--dim)}
.mv-sem i.ok{background:var(--ink)}
.mv-sem span{font-family:var(--mono);font-size:9px;color:var(--muted)}
.mv-sem .gl{position:absolute;left:0;right:0;border-top:1px dashed var(--muted);opacity:.5}
.mv-acc{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mv-acc .pri{grid-column:1/-1}
.mv-pasos ol{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:10px;font-size:14.5px;line-height:1.45}
.mv-pasos code{font-family:var(--mono);font-size:12px;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:1px 5px}
.mv-pasos .url{word-break:break-all}
.mv-pasos .url{display:block;margin-top:6px;padding:8px 10px;line-height:1.5}
`;
var IC={
  regla:'<svg viewBox="0 0 24 24"><rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4M13.5 8v3M17 8v4"/></svg>',
  reloj:'<svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V10M10 3h4M12 3v3"/></svg>',
  rayo:'<svg viewBox="0 0 24 24"><path d="M13 2.5 5.5 13.5H12l-1 8 7.5-11H12z"/></svg>',
  onda:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.6"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13"/></svg>',
  baja:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 9v9H9"/></svg>',
  sube:'<svg viewBox="0 0 24 24"><path d="M6 18 18 6M9 6h9v9"/></svg>',
  pies:'<svg viewBox="0 0 24 24"><ellipse cx="7.5" cy="8" rx="3" ry="4.3"/><ellipse cx="7.5" cy="15.6" rx="2" ry="1.6"/><ellipse cx="16.5" cy="11" rx="3" ry="4.3"/><ellipse cx="16.5" cy="18.6" rx="2" ry="1.6"/></svg>'
};

function montar(){
  var st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
  var app=document.querySelector(".app"),foot=app.querySelector("footer");
  var html=
    '<div data-tab="mov" class="mv-top"><div><div class="mv-dia" id="mvDia"></div><div class="mv-sync"><i id="mvDot"></i><span id="mvSync"></span></div></div>'+
      '<button class="mv-badge" id="mvBadge">'+IC.onda+'<span id="mvBadgeT">Atajo</span></button></div>'+
    '<p data-tab="mov" class="aviso" id="mvAviso" hidden></p>'+
    '<section data-tab="mov" class="mv-hero">'+
      '<div class="hero-r"><span class="lbl">Acumulado de hoy</span><span class="lbl ink" id="mvPct">0%</span></div>'+
      '<div class="mv-n" id="mvN">0</div>'+
      '<div class="hero-r"><span class="lbl ink">Pasos hoy</span><span class="lbl" id="mvMeta">Meta 10.000</span></div>'+
      '<div class="pbar"><i id="mvBar"></i></div>'+
      '<div class="mv-ritmo"><span class="mv-chip" id="mvRitmo"></span><span class="lbl" id="mvFalta"></span></div>'+
    '</section>'+
    '<section data-tab="mov" class="mv-g">'+
      '<div class="mv-c"><div class="hd"><span class="lbl">Promedio 7 días</span><span class="lbl ink" id="mvPD"></span></div><div class="v" id="mvP7">–</div><span class="lbl" id="mvP14">7 días previos –</span></div>'+
      '<div class="mv-c"><div class="hd"><span class="lbl">Distancia est.</span>'+IC.regla+'</div><div class="v" id="mvKm">0<small>KM</small></div><span class="lbl" id="mvPasoL">Paso – cm</span></div>'+
      '<div class="mv-c"><div class="hd"><span class="lbl">Tiempo activo est.</span>'+IC.reloj+'</div><div id="mvAct"></div></div>'+
      '<div class="mv-c"><div class="hd"><span class="lbl">Hora pico</span>'+IC.rayo+'</div><div id="mvPico"></div></div>'+
    '</section>'+
    '<section data-tab="mov" class="card"><div class="hero-r"><span><span class="mv-dia">Cadencia</span> <span class="lbl">&nbsp;24 horas</span></span><span class="lbl" id="mvAhora"></span></div>'+
      '<div class="mv-cad" id="mvCad"></div>'+
      '<div class="mv-ax"><span class="lbl">00:00</span><span class="lbl">06:00</span><span class="lbl">12:00</span><span class="lbl">18:00</span><span class="lbl">23:59</span></div></section>'+
    '<section data-tab="mov" class="card"><div class="hero-r"><span class="mv-dia">Últimos 14 días</span><span class="lbl" id="mvSemL"></span></div><div class="mv-sem" id="mvSem"></div></section>'+
    '<section data-tab="mov" class="card mv-paso"><span class="ico">'+IC.pies+'</span><div class="t"><span class="mv-dia" id="mvPasoT">Paso – cm</span><div id="mvPasoS"></div></div><button class="btn" id="mvCal">Calibrar</button></section>'+
    '<section data-tab="mov" class="mv-acc">'+
      '<a class="btn pri" id="mvRun" href="shortcuts://run-shortcut?name='+encodeURIComponent(ATAJO)+'" style="text-decoration:none">Actualizar desde Salud</a>'+
      '<button class="btn" id="mvPegar">Pegar del Atajo</button><button class="btn" id="mvMano">Cargar a mano</button>'+
      '<button class="btn" id="mvComo" style="grid-column:1/-1">Cómo conectar el Atajo</button>'+
      '<button class="btn" id="mvWid" style="grid-column:1/-1">Widgets para el iPhone</button></section>';
  var tmp=document.createElement("div");tmp.innerHTML=html;
  while(tmp.firstChild)app.insertBefore(tmp.firstChild,foot);

  var d=document.createElement("dialog");d.id="dMov";
  d.innerHTML='<form class="sh" id="fMov"><div class="sh-h"><h3>Movimiento</h3><button type="button" class="ic" data-close aria-label="Cerrar">×</button></div>'+
    '<div class="fila"><label class="fld">Meta de pasos<input class="inp" id="mvIMeta" inputmode="numeric"></label><label class="fld">Altura (cm)<input class="inp" id="mvIAlt" inputmode="numeric"></label></div>'+
    '<label class="fld">Largo de paso (cm, opcional)<input class="inp" id="mvIPaso" inputmode="numeric" placeholder="Si lo dejás vacío lo calculo por tu altura"></label>'+
    '<p class="aviso">Para medirlo: caminá 20 pasos normales, medí la distancia en centímetros y dividila por 20.</p>'+
    '<label class="fld">Pasos de hoy (si querés cargarlos a mano)<input class="inp" id="mvIHoy" inputmode="numeric"></label>'+
    '<button class="btn pri" type="submit">Guardar</button></form>';
  document.body.appendChild(d);
  var u=location.origin+location.pathname;
  var g=document.createElement("dialog");g.id="dAtajo";
  g.innerHTML='<div class="sh mv-pasos"><div class="sh-h"><h3>Conectar con Salud</h3><button type="button" class="ic" data-close aria-label="Cerrar">×</button></div>'+
    '<p class="aviso">Una web no puede leer Salud directo. Un Atajo de iOS lee tus pasos y se los pasa a Nafta. Se arma una sola vez, en la app Atajos:</p>'+
    '<ol>'+
    '<li>Nuevo atajo, llamalo <code>'+esc(ATAJO)+'</code> (así lo encuentra el botón Actualizar).</li>'+
    '<li><b>Buscar muestras de Salud</b>: tipo <code>Pasos</code>, filtro <code>Fecha de inicio · es hoy</code>, <code>Agrupar por: Hora</code>. La primera vez te pide permiso para leer Salud.</li>'+
    '<li><b>Repetir con cada</b> resultado, y adentro una acción <b>Texto</b> con: <code>[Elemento repetido › Fecha de inicio]:[Elemento repetido › Valor]</code>. A la fecha tocala y elegí formato personalizado <code>H</code> (la hora sola).</li>'+
    '<li>Después de Fin de repetir: <b>Combinar texto</b> con separador personalizado <code>;</code>.</li>'+
    '<li>Otra vez <b>Buscar muestras de Salud</b>: <code>Pasos</code>, <code>Fecha de inicio · en los últimos 15 días</code>, <code>Agrupar por: Día</code>. Repetir con cada, Texto <code>[Fecha de inicio]:[Valor]</code> con formato personalizado <code>yyyy-MM-dd</code>, y Combinar texto con <code>;</code>.</li>'+
    '<li>Una acción <b>Texto</b> final:<code class="url">'+esc(u)+'#pasos&amp;h=[Texto combinado 1]&amp;dias=[Texto combinado 2]</code></li>'+
    '<li><b>Abrir URL</b> con ese texto. Si usás Nafta desde el ícono de la pantalla de inicio, cambiá esta acción por <b>Copiar al portapapeles</b> y después tocá <b>Pegar del Atajo</b> acá: el ícono y Safari guardan los datos por separado.</li>'+
    '</ol>'+
    '<p class="aviso">Listo: desde acá tocás Actualizar desde Salud y vuelve con los pasos. Si querés que se sincronice solo, en Atajos › Automatización podés correrlo a una hora fija.</p></div>';
  document.body.appendChild(g);
  var w=document.createElement("dialog");w.id="dWid";
  w.innerHTML='<div class="sh mv-pasos"><div class="sh-h"><h3>Widgets para el iPhone</h3><button type="button" class="ic" data-close aria-label="Cerrar">×</button></div>'+
    '<p class="aviso">Pasos y días de entrenamiento en tu pantalla de inicio o de bloqueo. Una web no puede poner widgets, así que los muestra Scriptable, una app gratis. Se arma una sola vez:</p>'+
    '<ol>'+
    '<li>Instalá <a href="https://apps.apple.com/app/id1405459188" target="_blank" rel="noopener" style="color:inherit">Scriptable</a> desde el App Store.</li>'+
    '<li>Tocá <b>Copiar script</b> acá abajo. En Scriptable tocá <b>+</b>, pegalo y ponele de nombre <code>Nafta</code>.</li>'+
    '<li>Tocá <b>Copiar key de Hevy</b>, volvé a Scriptable y dale ▶ al script: te la pide una vez y la guarda en el llavero del teléfono.</li>'+
    '<li>En Atajos, duplicá <code>'+esc(ATAJO)+'</code> y llamalo <code>Nafta Widget</code>. Borrá la última acción (Abrir URL o Copiar al portapapeles) y en su lugar poné <b>Run Script</b> de Scriptable, con el script <code>Nafta</code> y el Texto final como parámetro.</li>'+
    '<li>En Atajos › Automatización, creá una de tipo <b>App</b>: cuando se abre una app que usás seguido, ejecutar <code>Nafta Widget</code> de inmediato. Así los pasos se actualizan solos. Salud no se puede leer con el teléfono bloqueado, por eso conviene más que una hora fija.</li>'+
    '<li>Agregá el widget de Scriptable en tu pantalla. Mantenelo apretado, <b>Editar widget</b>, elegí el script <code>Nafta</code> y en Parameter escribí <code>pasos</code> o <code>entreno</code>. Si lo dejás vacío, el mediano y el grande muestran los dos.</li>'+
    '</ol>'+
    '<p class="aviso" id="mvWAv" role="status" hidden></p>'+
    '<div class="mv-acc"><button class="btn pri" id="mvWCop" type="button">Copiar script</button><button class="btn" id="mvWKey" type="button" style="grid-column:1/-1">Copiar key de Hevy</button></div>'+
    '</div>';
  document.body.appendChild(w);

  $("mvCal").onclick=$("mvMano").onclick=abrirAjustes;
  $("mvBadge").onclick=$("mvComo").onclick=function(){$("dAtajo").showModal()};
  $("mvPegar").onclick=pegar;
  $("mvWid").onclick=abrirWidgets;
  $("mvWCop").onclick=function(){
    if(!guion){avisoW("Todavía no bajé el script. Revisá la conexión y probá de nuevo.",true);bajarGuion();return}
    copiar(guion.replace(/const META_PASOS = \d+;/,"const META_PASOS = "+(P.meta||10000)+";"),"Script copiado. Pegalo en Scriptable.");
  };
  $("mvWKey").onclick=function(){
    var a=lsGet("ajustes"),k=a&&a.hevy;
    if(k)copiar(k,"Key copiada. Pegala cuando Scriptable te la pida.");
    else avisoW("No tenés la key de Hevy cargada en Ajustes.",true);
  };
  $("fMov").onsubmit=function(ev){
    ev.preventDefault();
    var m=n($("mvIMeta").value),a=n($("mvIAlt").value),p=n($("mvIPaso").value),h=n($("mvIHoy").value);
    P.meta=m>=500?m:10000;P.alt=a>=100&&a<=230?a:0;P.paso=p>=30&&p<=130?p:0;
    if(isFinite(h)&&String($("mvIHoy").value).trim()!==""){var k=hoy(),dd=P.dias[k]||(P.dias[k]={n:0,h:null});if(h!==dd.n){dd.n=h;if(dd.h&&dd.h.reduce(function(s,x){return s+x},0)!==h)dd.h=null;P.sync=Date.now();P.via="mano"}}
    guardar();$("dMov").close();pintar();
  };
}
function abrirAjustes(){
  var dd=P.dias[hoy()];
  $("mvIMeta").value=P.meta||10000;$("mvIAlt").value=altura()||"";$("mvIPaso").value=P.paso||"";$("mvIHoy").value=dd?dd.n:"";
  $("dMov").showModal();
}
/* El script se baja al abrir la guía: Safari solo deja copiar en el mismo toque, sin esperar a la red. */
var guion="";
async function bajarGuion(){
  try{var r=await fetch("nafta-widget.js",{cache:"no-cache"});if(r.ok)guion=await r.text()}catch(e){}
}
function abrirWidgets(){avisoW("");$("dWid").showModal();if(!guion)bajarGuion()}
function avisoW(t,err){var a=$("mvWAv");a.textContent=t;a.className="aviso"+(err?" err":"");a.hidden=!t}
async function copiar(t,ok){
  try{await navigator.clipboard.writeText(t);avisoW(ok)}catch(e){avisoW("No pude copiar. Dale permiso al portapapeles y probá de nuevo.",true)}
}
function aviso(t,err){var a=$("mvAviso");if(!t){a.hidden=true;return}a.textContent=t;a.className="aviso"+(err?" err":"");a.hidden=false}
async function pegar(){
  var t="";
  try{t=await navigator.clipboard.readText()}catch(e){aviso("No pude leer el portapapeles. Dale permiso para pegar y probá de nuevo.",true);return}
  var c=importar(t);
  if(c){aviso("Listo, actualicé "+c+(c===1?" día":" días")+".");pintar()}
  else aviso("Lo que copiaste no parece venir del Atajo. Tiene que empezar con pasos&h=…",true);
}

function pintar(){
  if(!$("mvN"))return;
  var c=calc(),on=P.sync&&Date.now()-P.sync<36*3600*1000;
  $("mvDia").textContent="Hoy, "+c.ahora.toLocaleDateString("es-AR",{day:"numeric",month:"short"}).replace(".","");
  $("mvSync").textContent=hace(P.sync)+(P.sync?" · "+(P.via==="mano"?"a mano":"Salud"):"");
  $("mvDot").className=on?"on":"";
  $("mvBadgeT").textContent=on?"Salud activa":"Conectar";
  $("mvN").textContent=nf.format(c.pasos);$("mvN").className="mv-n"+(c.pasos?"":" cero");
  $("mvPct").textContent=dec(c.pasos/c.meta*100,1)+"%";
  $("mvMeta").textContent="Meta "+nf.format(c.meta);
  $("mvBar").style.width=Math.min(100,c.pasos/c.meta*100)+"%";
  var falta=c.meta-c.pasos;
  if(falta<=0){$("mvRitmo").innerHTML=IC.sube+"Meta cumplida";$("mvFalta").textContent="+"+nf.format(-falta)}
  else if(c.frac<=0){$("mvRitmo").innerHTML=IC.sube+"El ritmo arranca a las 7";$("mvFalta").textContent="Faltan "+nf.format(falta)}
  else{
    $("mvRitmo").innerHTML=(c.dif>=0?IC.sube:IC.baja)+nf.format(Math.abs(c.dif))+" pasos por "+(c.dif>=0?"delante":"detrás")+" del ritmo";
    $("mvFalta").textContent="Faltan "+nf.format(falta);
  }
  $("mvP7").textContent=c.p7?nf.format(c.p7):"–";
  $("mvP14").textContent="7 días previos "+(c.p14?nf.format(c.p14):"–");
  $("mvPD").textContent=c.p7&&c.p14?(c.p7>=c.p14?"+":"−")+dec(Math.abs(c.p7-c.p14)/c.p14*100,1)+"%":"";
  $("mvKm").innerHTML=esc(dec(c.km,c.km<10?1:0))+"<small>KM</small>";
  $("mvPasoL").textContent="Paso "+c.pc+" cm";
  $("mvAct").innerHTML=c.act==null?'<div class="tx">Necesito el detalle por hora del Atajo para estimarlo.</div>':c.act?'<div class="v">'+c.act+'<small>MIN</small></div>':'<div class="tx">Aún no caminaste a buen ritmo hoy.</div>';
  $("mvPico").innerHTML=c.pico?'<div class="v">'+hh(c.pico.h)+'</div><span class="lbl">'+nf.format(c.pico.n)+' pasos en 60 min</span>':'<div class="tx">'+(c.d.h?"Todavía sin pasos hoy.":"Necesito el detalle por hora del Atajo.")+'</div>';
  $("mvAhora").textContent=c.ahora.toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit",hour12:false})+" actual";
  var hs=c.d.h||new Array(24).fill(0),mx=Math.max.apply(null,hs)||1,hn=c.ahora.getHours();
  $("mvCad").innerHTML=hs.map(function(v,i){
    var cl=(!v?"z":(c.pico&&i===c.pico.h?"pk":""))+(i>hn?" fu":"");
    return '<i class="'+cl+'" style="height:'+(v?Math.max(3,Math.round(v/mx*100)):0)+'%" title="'+hh(i)+": "+nf.format(v)+' pasos"></i>';
  }).join("")+'<b style="left:'+((hn+c.ahora.getMinutes()/60)/24*100)+'%"></b>';
  var ks=[];for(var i=13;i>=0;i--)ks.push(shift(c.k,-i));
  var vs=ks.map(function(k){return(P.dias[k]&&P.dias[k].n)||0}),m2=Math.max(c.meta,Math.max.apply(null,vs))||1,ok=vs.filter(function(v){return v>=c.meta}).length;
  $("mvSemL").textContent=ok+" de 14 en meta";
  $("mvSem").innerHTML='<span class="gl" style="bottom:'+(15+Math.round(c.meta/m2*81))+'px"></span>'+ks.map(function(k,i){
    var d=dateOf(k);return '<div title="'+k+": "+nf.format(vs[i])+'"><i class="'+(vs[i]>=c.meta?"ok":"")+'" style="height:'+Math.round(vs[i]/m2*81)+'px"></i><span>'+"DLMMJVS".charAt(d.getDay())+'</span></div>';
  }).join("");
  var a=altura();
  $("mvPasoT").textContent="Paso "+c.pc+" cm";
  $("mvPasoS").textContent=P.paso?"Calibrado a mano":a?"Según tu altura ("+a+" cm)":"Promedio. Cargá tu altura para afinarlo";
}

function deHash(){
  if(!/^#pasos/.test(location.hash))return;
  var c=importar(location.hash),b=document.querySelector('.nav [data-go="mov"]');
  if(b&&document.body.getAttribute("data-t")!=="mov")b.click();
  try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}
  if(c)aviso("Listo, actualicé "+c+(c===1?" día":" días")+" desde Salud.");
  else aviso("Llegó un enlace del Atajo pero no pude leer los pasos. Revisá el formato en Cómo conectar.",true);
  pintar();
}

montar();deHash();pintar();
window.addEventListener("hashchange",deHash);
document.addEventListener("visibilitychange",function(){if(!document.hidden)pintar()});
document.addEventListener("nafta:solapa",function(e){if(e.detail==="mov")pintar()});
setInterval(function(){if(!document.hidden&&document.body.getAttribute("data-t")==="mov")pintar()},60000);
})();
