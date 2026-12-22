/* Nafta · Ejercicios
   Un muñeco animado por código que hace cada ejercicio en loop. No usa imágenes, videos ni librerías.
   El esqueleto es 3D: x = hacia adelante, y = arriba, z = hacia la derecha del muñeco, en cm.
   Cada ejercicio define pose(u), con u de 0 (posición inicial) a 1 (final), y de ahí se resuelven codos y rodillas.
   Para sumar uno: agregalo en EJ con el exercise_template_id de Hevy.  */
(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
function lsGet(k){try{return JSON.parse(localStorage.getItem("morfi:"+k))}catch(e){return null}}

/* ---------- vectores ---------- */
var RAD=Math.PI/180;
function sum(a,b,k){k=k==null?1:k;return[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]}
function res(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
function pto(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function largo(a){return Math.sqrt(pto(a,a))}
function uni(a){var l=largo(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}
function mix(a,b,u){return a+(b-a)*u}
function mix3(a,b,u){return[mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u)]}
/* dirección en el plano del costado: 0 = abajo, 90 = adelante, 180 = arriba */
function dir(g){return[Math.sin(g*RAD),-Math.cos(g*RAD),0]}
function esp(v,lado){return[v[0],v[1],lado?-v[2]:v[2]]}

/* ---------- esqueleto ---------- */
var L={muslo:44,pierna:43,torso:50,brazo:30,ante:29,hombro:18,cadera:9};
/* articulación del medio (codo o rodilla) de una cadena de dos huesos que sale de a, llega a b y se dobla hacia polo */
function dobla(a,b,l1,l2,polo){
  var d=res(b,a),D=largo(d),e=uni(d),max=(l1+l2)*.999;
  if(D>max){D=max;b=sum(a,e,D)}
  var x=(l1*l1-l2*l2+D*D)/(2*D),h=Math.sqrt(Math.max(0,l1*l1-x*x)),p=uni(sum(polo,e,-pto(polo,e)));
  return{m:sum(sum(a,e,x),p,h),b:b,o:p};
}
/* p: {P cadera, lean inclinación del torso, cab cabeza, y por lado (o en R/L): m mano, c polo del codo, t tobillo, r polo de la rodilla, pie ángulo} */
function armar(p){
  var J={P:p.P,S:[],E:[],M:[],H:[],K:[],A:[],oB:[],oP:[],pie:[]},g=p.lean||0;
  J.T=[Math.sin(g*RAD),Math.cos(g*RAD),0];J.F=[J.T[1],-J.T[0],0];
  J.C=sum(p.P,J.T,L.torso);
  var gc=g+(p.cab||0);J.cab=sum(sum(J.C,J.T,5),[Math.sin(gc*RAD),Math.cos(gc*RAD),0],17);J.cue=sum(J.C,J.T,3);
  [0,1].forEach(function(i){
    var q=Object.assign({},p,i?p.L:p.R),propio=i?p.L||{}:p.R||{},s=i?-1:1;
    var v=function(k){return propio[k]?propio[k]:esp(q[k],i)};
    J.S[i]=sum(J.C,[0,0,s*L.hombro]);J.H[i]=sum(p.P,[0,0,s*L.cadera]);
    var b=dobla(J.S[i],v("m"),L.brazo,L.ante,v("c"));J.E[i]=b.m;J.M[i]=b.b;J.oB[i]=b.o;
    var k=dobla(J.H[i],v("t"),L.muslo,L.pierna,v("r"));J.K[i]=k.m;J.A[i]=k.b;J.oP[i]=k.o;J.pie[i]=q.pie||0;
  });
  return J;
}
/* mano a partir de los ángulos del brazo y el antebrazo */
function mano(p,z,a,b){
  var S=sum(sum(p.P,[Math.sin(p.lean*RAD),Math.cos(p.lean*RAD),0],L.torso),[0,0,L.hombro]);
  var h=sum(sum(S,dir(a),L.brazo),dir(b),L.ante);if(z!=null)h[2]=z;return h;
}

/* ---------- piezas: todo es el contorno de un grupo de esferas ---------- */
var COL={fondo:"#141414",aparato:"#2b2b2b",aparatoL:"#4d4d4d",disco:"rgba(20,20,20,.62)",ink:"#f2f2f2",barra:"#a8a8a8",cable:"#8c8c8c"};
function pieza(s,o){return Object.assign({s:s},o)}
function caja(c,ang,lx,ly,lz,o){ /* caja inclinada: ang es la dirección de lx en el plano del costado */
  var a=[Math.cos(ang*RAD),Math.sin(ang*RAD),0],n=[-a[1],a[0],0],s=[];
  [-1,1].forEach(function(i){[-1,1].forEach(function(j){[-1,1].forEach(function(k){
    var v=sum(sum(c,a,i*(lx/2-1.5)),n,j*(ly/2-1.5));v[2]+=k*(lz/2-1.5);s.push([v,1.5])})})});
  return pieza(s,Object.assign({f:COL.aparato,t:COL.aparatoL},o));
}
function tubo(a,b,r,o){return pieza([[a,r],[b,r]],Object.assign({f:COL.aparato,t:COL.aparatoL},o))}
function cable(a,b,o){return pieza([[a,.45],[b,.45]],Object.assign({f:COL.cable},o))}
function disco(c,eje,r,g,o){ /* disco de radio r y espesor g, perpendicular a eje */
  eje=uni(eje);var u=uni(Math.abs(eje[1])>.9?[1,0,0]:[eje[2],0,-eje[0]]);
  if(!largo(u))u=[1,0,0];
  var w=[eje[1]*u[2]-eje[2]*u[1],eje[2]*u[0]-eje[0]*u[2],eje[0]*u[1]-eje[1]*u[0]],s=[];
  [-1,1].forEach(function(k){for(var i=0;i<36;i++){var t=i/18*Math.PI;s.push([sum(sum(sum(c,u,r*Math.cos(t)),w,r*Math.sin(t)),eje,k*g/2),0])}});
  return pieza(s,Object.assign({f:COL.disco,t:COL.ink},o));
}
function barra(x,y,o){ /* barra olímpica, a lo ancho */
  o=o||{};var r=o.r||15,l=o.l||58;
  return[tubo([x,y,-l-9],[x,y,l+9],1.3,{f:COL.barra}),disco([x,y,l],[0,0,1],r,5),disco([x,y,-l],[0,0,1],r,5)];
}
function mancuerna(c,eje){
  eje=uni(eje);return[tubo(sum(c,eje,-8),sum(c,eje,8),1.5,{f:COL.barra}),disco(sum(c,eje,9),eje,7,6),disco(sum(c,eje,-9),eje,7,6)];
}
function dosMancuernas(J,eje){return mancuerna(J.M[0],eje).concat(mancuerna(J.M[1],esp(eje,1)))}
function polea(x,y,z){return[disco([x,y,z||0],[0,0,1],5,3,{t:COL.aparatoL,f:COL.aparato})]}
function columna(x,z,alto){return[tubo([x,2,z||0],[x,alto||205,z||0],3,{b:-20}),caja([x,2,z||0],0,34,4,40,{b:-40})]}
function banco(x0,x1,y){var m=(x0+x1)/2;return[caja([m,y-3.5,0],0,x1-x0,7,28,{b:-14}),tubo([x0+12,y-7,0],[x0+12,2,0],2,{b:-24}),tubo([x1-12,y-7,0],[x1-12,2,0],2,{b:-24}),tubo([x0+12,2,-15],[x0+12,2,15],2,{b:-24}),tubo([x1-12,2,-15],[x1-12,2,15],2,{b:-24})]}
/* respaldo pegado a la espalda, desde la cadera P con la inclinación del torso */
function respaldo(P,lean,largoR,o){
  var T=[Math.sin(lean*RAD),Math.cos(lean*RAD),0],F=[T[1],-T[0],0];
  return caja(sum(sum(P,T,largoR/2-4),F,-14),90-lean,largoR,7,30,Object.assign({b:-16},o));
}

/* ---------- poses que se repiten ---------- */
var ATRAS=[-1,-.25,.15],RODI=[1,.1,.12];
function parado(o){return Object.assign({P:[-1,94.7,0],lean:2,t:[0,8,11],r:RODI,c:ATRAS,m:[4,86,22]},o)}
function sentado(o){return Object.assign({P:[0,55,0],lean:0,t:[46,8,14],r:[.6,1,.1],c:ATRAS,m:[4,54,24]},o)}
/* pierna sentada con el tobillo guiado por el ángulo de la pierna */
function maquinaPierna(g){
  var P=[0,60,0],K=sum(P,[Math.sqrt(1-.0025)*L.muslo,.05*L.muslo,0]),A=sum(K,dir(g),L.pierna);
  return{P:P,lean:-14,cab:8,t:[A[0],A[1],9],r:[.3,1,0],pie:g*.9,m:[6,50,23],c:ATRAS,rod:K};
}
function asientoPierna(J,g,atras){
  var K=[J.K[0][0],J.K[0][1]-4,0],r=sum(sum(K,dir(g),36),dir(g+90),atras?-9:9);
  return[caja([18,48,0],3,48,8,34,{b:-16}),respaldo([0,60,0],-14,60),tubo([4,44,0],[4,2,0],3,{b:-30}),caja([8,2,0],0,60,4,34,{b:-40}),
    tubo([K[0],K[1],25],[r[0],r[1],25],2),tubo([r[0],r[1],25],[r[0],r[1],-20],1.5),tubo([r[0],r[1],-19],[r[0],r[1],19],5,{f:"#3a3a3a"})];
}
function sentadilla(u,o){
  return Object.assign({P:[mix(-1,-25,u),mix(93,51,u),0],lean:mix(4,38,u),cab:mix(0,-22,u),t:[0,8,16],r:[1,.1,mix(.2,.45,u)],c:[-.6,-1,.1]},o);
}
function barraEspalda(p){var T=[Math.sin(p.lean*RAD),Math.cos(p.lean*RAD),0],F=[T[1],-T[0],0];return sum(sum(p.P,T,51),F,-11)}

/* ---------- ejercicios ----------
   f: qué se hace de 0 a 1 y de 1 a 0. baja: true cuando 0 a 1 es la parte lenta (bajar el peso). */
var EJ=[
{id:"79D0BB3A",n:"Press de banca",k:"Barra",mus:"Pecho, tríceps, hombro anterior",g:["pecho","triceps"],yaw:-32,pit:16,f:["Bajá","Empujá"],baja:1,
 tips:["Juntá las escápulas y dejá los pies firmes en el piso.","Bajá la barra controlada a la parte baja del pecho.","Codos a unos 45 a 70 grados del torso, no abiertos del todo."],
 pose:function(u){return{P:[10,55,0],lean:-90,t:[50,8,20],r:[.7,1,.2],m:[mix(-38,-27,u),mix(110,69,u),38],c:[.55,-1,.8]}},
 props:function(J){return banco(-72,22,45).concat(barra(J.M[0][0],J.M[0][1]+1))}},
{id:"55E6546F",n:"Remo inclinado",k:"Barra",mus:"Dorsales, espalda media, bíceps",g:["dorsal","espalda","biceps"],yaw:28,pit:9,f:["Tirá","Bajá"],
 tips:["Espalda recta y torso quieto, inclinado unos 45 grados.","Llevá la barra hacia el ombligo, no hacia el pecho.","Pensá en tirar con los codos, no con las manos."],
 pose:function(u){return{P:[-17,84,0],lean:52,cab:-24,t:[0,8,12],r:RODI,m:[mix(22,5,u),mix(60,86,u),25],c:[-.7,.8,.35]}},
 props:function(J){return barra(J.M[0][0],J.M[0][1])}},
{id:"422B08F1",n:"Elevación lateral",k:"Mancuernas",mus:"Hombro lateral",g:["delt"],yaw:-68,pit:8,f:["Subí","Bajá"],
 tips:["Subí hasta la altura de los hombros, no más.","Codos apenas flexionados todo el recorrido.","Sin impulso: si balanceás el cuerpo, bajá el peso."],
 pose:function(u){var a=mix(10,86,u)*RAD;return parado({m:[mix(6,12,u),144-Math.cos(a)*57,18+Math.sin(a)*57],c:[-1,mix(0,.35,u),.1]})},
 props:function(J){return dosMancuernas(J,[1,0,.1])}},
{id:"0393F233",n:"Remo sentado agarre V",k:"Polea",mus:"Espalda media, dorsales, bíceps",g:["espalda","dorsal","biceps"],yaw:26,pit:12,f:["Tirá","Volvé"],
 tips:["Llevá el agarre al abdomen con el pecho arriba.","Apretá las escápulas un segundo al final.","Volvé despacio y dejá que la espalda se estire."],
 pose:function(u){return{P:[-20,50,0],lean:mix(14,-5,u),cab:mix(-8,3,u),t:[55,38,12],r:[0,1,.1],pie:78,m:[mix(47,2,u),mix(80,73,u),4],c:[-.8,-.6,.35]}},
 props:function(J){var m=[J.M[0][0]+3,J.M[0][1],0];return[caja([-16,37,0],0,56,7,30,{b:-14}),tubo([-16,33,0],[-16,2,0],3,{b:-24}),tubo([-16,3,0],[88,3,0],3,{b:-30}),caja([67,38,0],78,34,4,46,{b:-10}),
   tubo([92,2,0],[92,112,0],3,{b:-20}),tubo([m[0],m[1],-6],[m[0],m[1],6],1.6,{f:COL.barra}),cable(m,[90,66,0])].concat(polea(90,66))}},
{id:"75A4F6C4",n:"Extensión de pierna",k:"Máquina",mus:"Cuádriceps",g:["cuad"],yaw:-26,pit:11,f:["Extendé","Bajá"],
 tips:["Alineá la rodilla con el eje de la máquina.","Extendé hasta arriba y sostené un segundo.","Bajá lento, sin dejar caer el peso."],
 pose:function(u){return maquinaPierna(mix(-12,84,u))},props:function(J,u){return asientoPierna(J,mix(-12,84,u))}},
{id:"11A123F3",n:"Curl de pierna sentado",k:"Máquina",mus:"Isquios",g:["isquio"],yaw:-26,pit:11,f:["Flexioná","Volvé"],
 tips:["Ajustá la traba bien firme sobre los muslos.","Llevá los talones hacia abajo del asiento.","Volvé controlando, sin que la pesa golpee."],
 pose:function(u){return maquinaPierna(mix(80,-24,u))},
 props:function(J,u){return asientoPierna(J,mix(80,-24,u),1).concat([tubo([34,75,-19],[34,75,19],4.5,{f:"#3a3a3a"}),tubo([34,75,25],[34,48,25],1.8),tubo([34,75,19],[34,75,25],1.5)])}},
{id:"93A552C6",n:"Jalón de tríceps",k:"Polea",mus:"Tríceps",g:["triceps"],yaw:22,pit:8,f:["Empujá","Volvé"],
 tips:["Codos pegados al cuerpo y quietos.","Extendé del todo y apretá el tríceps abajo.","Subí hasta que el antebrazo pase la horizontal."],
 pose:function(u){var p=parado({P:[-9,93,0],lean:9,cab:-4});p.m=mano(p,12,mix(8,2,u),mix(118,9,u));return p},
 props:function(J){var m=[J.M[0][0],J.M[0][1],0];return columna(58).concat([tubo([58,205,0],[36,205,0],2.5)],polea(36,199),[cable(m,[36,199,0]),tubo([m[0],m[1],-20],[m[0],m[1],20],1.6,{f:COL.barra})])}},
{id:"ADA8623C",n:"Curl de bíceps",k:"Polea",mus:"Bíceps",g:["biceps"],yaw:-28,pit:8,f:["Subí","Bajá"],
 tips:["Codos fijos al costado del torso.","Subí sin tirar el cuerpo para atrás.","Bajá hasta estirar casi del todo el brazo."],
 pose:function(u){var p=parado({P:[-4,94.6,0],lean:0});p.m=mano(p,17,mix(2,10,u),mix(16,138,u));return p},
 props:function(J){var m=[J.M[0][0],J.M[0][1],0];return columna(66,0,150).concat(polea(58,14),[cable(m,[58,14,0]),tubo([m[0],m[1],-26],[m[0],m[1],26],1.6,{f:COL.barra})])}},
{id:"B33B526E",n:"Curl a un brazo",k:"Polea",mus:"Bíceps",g:["biceps:0"],yaw:-34,pit:8,f:["Subí","Bajá"],
 tips:["Codo quieto, que solo se mueva el antebrazo.","Girá la palma hacia arriba al subir.","Hacé las mismas repeticiones con cada brazo."],
 pose:function(u){var p=parado({P:[-4,94.6,0],lean:0});p.R={m:mano(p,20,mix(-4,8,u),mix(14,138,u))};p.L={m:[0,97,-22],c:[-.5,0,-1]};return p},
 props:function(J){var m=J.M[0];return columna(66,20,150).concat(polea(58,14,20),[cable(m,[58,14,20]),tubo([m[0],m[1],13],[m[0],m[1],27],1.8,{f:COL.barra})])}},
{id:"073032BB",n:"Press militar",k:"Barra, de pie",mus:"Hombros, tríceps",g:["delt","triceps"],yaw:-38,pit:7,f:["Empujá","Bajá"],
 tips:["Apretá glúteos y abdomen para no arquear la espalda.","La barra sube pegada a la cara.","Arriba, la barra queda sobre la mitad del pie."],
 pose:function(u){return parado({lean:mix(-5,1,u),cab:mix(-4,2,u),m:[u<.55?14:mix(14,1,(u-.55)/.45),mix(147,200,u),25],c:[.45,-1,.35]})},
 props:function(J){return barra(J.M[0][0],J.M[0][1]+1)}},
{id:"1B2B1E7C",n:"Dominada",k:"Peso corporal",mus:"Dorsales, bíceps, espalda media",g:["dorsal","espalda","biceps"],yaw:154,pit:4,f:["Subí","Bajá"],
 tips:["Arrancá llevando los hombros hacia abajo.","Subí hasta pasar la pera por arriba de la barra.","Bajá controlado hasta estirar los brazos."],
 pose:function(u){return{P:[mix(-3,-17,u),mix(119,152,u),0],lean:mix(0,-11,u),cab:mix(4,-4,u),t:[mix(-30,-40,u),mix(46,78,u),9],r:[1,-.4,.1],pie:-55,m:[0,226,38],c:[-.15,-1,.5]}},
 props:function(){return[tubo([0,227,-62],[0,227,62],1.6,{f:COL.barra}),tubo([0,227,-62],[0,2,-62],2.6),tubo([0,227,62],[0,2,62],2.6),tubo([-24,2,-62],[24,2,-62],2.6),tubo([-24,2,62],[24,2,62],2.6)]}},
{id:"C7973E0E",n:"Press de piernas",k:"Máquina",mus:"Cuádriceps, glúteos",g:["cuad","gluteo"],yaw:26,pit:9,f:["Bajá","Empujá"],baja:1,
 tips:["Bajá hasta donde la cadera no se despegue del asiento.","Rodillas en la misma línea que los pies.","Empujá con todo el pie y no trabes las rodillas arriba."],
 pose:function(u){var l=mix(83,49,u)*.7071;return{P:[0,33,0],lean:-52,cab:14,t:[l+2,33+l,13],r:[-.7,.7,.12],pie:135,m:[8,24,25],c:ATRAS}},
 props:function(J){var c=sum([J.A[0][0],J.A[0][1],0],[.7071,.7071,0],12),b=sum(c,[.7071,.7071,0],17);
   return[respaldo([0,33,0],-52,66),caja([6,19,0],8,30,7,32,{b:-16}),tubo([10,4,-27],[100,94,-27],2,{b:-10}),tubo([10,4,27],[100,94,27],2,{b:-4}),tubo([-40,2,0],[100,2,0],2.6,{b:-40}),tubo([100,94,-27],[100,2,-27],2.2,{b:-10}),tubo([100,94,27],[100,2,27],2.2,{b:-4}),
     caja(c,135,46,5,50,{b:-6}),disco([b[0],b[1],35],[0,0,1],15,8),disco([b[0],b[1],-35],[0,0,1],15,8)]}},
{id:"B5D3A742",n:"Sentadilla búlgara",k:"Mancuernas",mus:"Cuádriceps, glúteos",g:["cuad:0","gluteo"],yaw:-26,pit:9,f:["Bajá","Subí"],baja:1,
 tips:["El peso va en el pie de adelante; el de atrás solo acompaña.","Bajá derecho hasta que el muslo quede horizontal.","Dejá la rodilla en línea con la punta del pie."],
 pose:function(u){return{P:[mix(-6,-17,u),mix(89,55,u),0],lean:mix(8,20,u),cab:mix(-4,-14,u),c:ATRAS,m:[mix(2,2,u),mix(82,46,u),25],
   R:{t:[18,8,9],r:[1,.1,.05]},L:{t:[-60,51,-9],r:[.5,-1,0],pie:180}}},
 props:function(J){return dosMancuernas(J,[1,0,0]).concat([caja([-66,42,0],0,34,7,56,{b:-14}),tubo([-66,38,-20],[-66,2,-20],2,{b:-20}),tubo([-66,38,20],[-66,2,20],2,{b:-20})])}},
{id:"08A2974E",n:"Remo en T",k:"Barra",mus:"Espalda media, dorsales, bíceps",g:["espalda","dorsal","biceps"],yaw:30,pit:10,f:["Tirá","Bajá"],
 tips:["Espalda recta y rodillas apenas flexionadas.","Llevá el agarre al abdomen y juntá las escápulas.","No subas el torso para ayudarte con el envión."],
 pose:function(u){var a=mix(29,45,u)*RAD;return{P:[-17,84,0],lean:50,cab:-22,t:[0,8,19],r:[1,.1,.2],m:[-78+100*Math.cos(a),8+100*Math.sin(a),6],c:[-.7,.8,.5]}},
 props:function(J){var piv=[-78,6,0],m=[J.M[0][0],J.M[0][1]-1,0],e=uni(res(m,piv)),f=sum(m,e,42);
   return[tubo(piv,f,1.6,{f:COL.barra}),disco(sum(m,e,30),e,17,6),tubo([m[0],m[1],-9],[m[0],m[1],9],1.6,{f:COL.barra}),caja([-78,3,0],0,14,6,22)]}},
{id:"78683336",n:"Aperturas",k:"Máquina",mus:"Pecho",g:["pecho"],yaw:-56,pit:14,f:["Cerrá","Abrí"],
 tips:["Espalda y hombros apoyados en el respaldo.","Cerrá como si abrazaras un árbol.","Abrí solo hasta sentir el estiramiento, sin forzar el hombro."],
 pose:function(u){var a=mix(2,104,u)*RAD;return sentado({m:[Math.sin(a)*54,101,18+Math.cos(a)*54],c:[-.6,-.35,1]})},
 props:function(J){var o=[caja([12,43,0],0,42,7,34,{b:-16}),tubo([8,40,0],[8,2,0],3,{b:-24}),respaldo([0,55,0],0,66),tubo([-24,2,0],[-24,172,0],3,{b:-20}),tubo([-24,170,-20],[-24,170,20],3,{b:-20}),caja([0,2,0],0,60,4,40,{b:-40})];
   [0,1].forEach(function(i){var m=J.M[i],s=i?-1:1,q=[-6,166,s*18],w=[m[0],150,m[2]];o.push(tubo([-24,170,s*18],q,2.4),tubo(q,w,2.2),tubo(w,[m[0],m[1]-8,m[2]],2,{f:COL.barra}))});return o}},
{id:"875F585F",n:"Press francés",k:"Barra",mus:"Tríceps",g:["triceps"],yaw:-24,pit:14,f:["Bajá","Extendé"],baja:1,
 tips:["El brazo queda quieto: solo se mueve el antebrazo.","Bajá la barra hacia la frente o apenas atrás.","No abras los codos."],
 pose:function(u){var a=mix(20,118,u)*RAD;return{P:[10,55,0],lean:-90,t:[50,8,20],r:[.7,1,.2],m:[-45-29*Math.sin(a),84.5+29*Math.cos(a),14],c:[1,.35,.12]}},
 props:function(J){return banco(-72,22,45).concat(barra(J.M[0][0],J.M[0][1],{r:11,l:36}))}},
{id:"C01F58D1",n:"Curl martillo inclinado",k:"Mancuernas",mus:"Bíceps, antebrazo",g:["biceps","ante"],yaw:-36,pit:9,f:["Subí","Bajá"],
 tips:["Espalda apoyada y brazos colgando.","Palmas enfrentadas todo el recorrido.","Dejá el codo atrás: no lo adelantes al subir."],
 pose:function(u){var p={P:[0,55,0],lean:-36,cab:14,t:[48,8,16],r:[.6,1,.1],c:ATRAS};p.ang=mix(4,132,u);p.m=mano(p,25,mix(-6,2,u),p.ang);return p},
 props:function(J){var e=dir(Math.atan2(J.M[0][0]-J.E[0][0],-(J.M[0][1]-J.E[0][1]))/RAD+90);return dosMancuernas(J,e).concat([respaldo([0,55,0],-36,74),caja([12,42,0],6,34,7,30,{b:-16}),tubo([8,38,0],[8,2,0],2.6,{b:-24}),tubo([-32,72,0],[-32,2,0],2.6,{b:-24}),tubo([-44,2,0],[30,2,0],2.6,{b:-40})])}},
{id:"D04AC939",n:"Sentadilla",k:"Barra",mus:"Cuádriceps, glúteos",g:["cuad","gluteo"],yaw:-34,pit:8,f:["Bajá","Subí"],baja:1,
 tips:["Tomá aire y apretá el abdomen antes de bajar.","Bajá hasta que el muslo quede paralelo al piso, o más.","Rodillas hacia la punta de los pies y todo el pie apoyado."],
 pose:function(u){var p=sentadilla(u),b=barraEspalda(p);p.m=[b[0]+1,b[1]-1,33];return p},
 props:function(J){return barra(J.M[0][0]-1,J.M[0][1]+1)}},
{id:"DDCC3821",n:"Sentadilla Smith",k:"Máquina Smith",mus:"Cuádriceps, glúteos",g:["cuad","gluteo"],yaw:-34,pit:8,f:["Bajá","Subí"],baja:1,
 tips:["Pies un poco más adelante que en la sentadilla libre.","Bajá derecho, siguiendo la guía de la barra.","Dejá los topes de seguridad puestos."],
 pose:function(u){var p=sentadilla(u,{lean:mix(3,17,u),cab:mix(0,-8,u),t:[16,8,15]});p.P=[-13+11-50*Math.sin(p.lean*RAD)+11*Math.cos(p.lean*RAD)-11,mix(91,52,u),0];var b=barraEspalda(p);p.m=[b[0]+1,b[1]-1,33];return p},
 props:function(J){var x=J.M[0][0]-1;return barra(x,J.M[0][1]+1,{l:66}).concat([tubo([x,2,-50],[x,195,-50],2,{b:-6}),tubo([x,2,50],[x,195,50],2,{b:-6}),tubo([x,195,-50],[x,195,50],2),caja([x,2,-50],0,60,4,8),caja([x,2,50],0,60,4,8)])}},
{id:"2B4B7310",n:"Peso muerto rumano",k:"Barra",mus:"Isquios, glúteos, espalda baja",g:["isquio","gluteo","lumbar"],yaw:28,pit:8,f:["Bajá","Subí"],baja:1,
 tips:["Llevá la cadera hacia atrás, no las rodillas hacia adelante.","La barra baja pegada a las piernas.","Frená cuando sientas el estiramiento en los isquios."],
 pose:function(u){return{P:[mix(-2,-29,u),mix(94,84,u),0],lean:mix(2,70,u),cab:mix(0,-22,u),t:[0,8,11],r:RODI,m:[mix(11,13,u),mix(86,42,u),23],c:ATRAS}},
 props:function(J){return barra(J.M[0][0],J.M[0][1])}},
{id:"5F4E6DD3",n:"Peso muerto",k:"Mancuernas",mus:"Glúteos, isquios, espalda baja",g:["gluteo","isquio","lumbar"],yaw:28,pit:8,f:["Bajá","Subí"],baja:1,
 tips:["Espalda recta desde que arrancás hasta que terminás.","Las mancuernas viajan al costado de las piernas.","Subí empujando el piso y terminá apretando glúteos."],
 pose:function(u){return{P:[mix(-2,-28,u),mix(94,66,u),0],lean:mix(2,54,u),cab:mix(0,-22,u),t:[0,8,11],r:RODI,m:[mix(4,9,u),mix(86,38,u),26],c:ATRAS}},
 props:function(J){return dosMancuernas(J,[1,0,0])}},
{id:"07B38369",n:"Press inclinado",k:"Mancuernas",mus:"Pecho superior, hombro anterior, tríceps",g:["pecho","delt","triceps"],yaw:-34,pit:12,f:["Bajá","Empujá"],baja:1,
 tips:["Banco a unos 30 grados.","Bajá las mancuernas al costado del pecho.","Arriba acercalas sin chocarlas."],
 pose:function(u){return{P:[5,52,0],lean:-60,cab:6,t:[50,8,20],r:[.7,1,.2],m:[mix(-36,-27,u),mix(134,92,u),mix(16,42,u)],c:[.45,-1,.75]}},
 props:function(J){return dosMancuernas(J,[.15,0,1]).concat([respaldo([5,52,0],-60,78),caja([16,39,0],6,32,7,30,{b:-16}),tubo([10,36,0],[10,2,0],2.6,{b:-24}),tubo([-42,62,0],[-42,2,0],2.6,{b:-24}),tubo([-54,2,0],[30,2,0],2.6,{b:-40})])}},
{id:"BE289E45",n:"Elevación lateral",k:"Polea",mus:"Hombro lateral",g:["delt:0"],yaw:-68,pit:8,f:["Subí","Bajá"],
 tips:["Parate de costado, con la polea del lado contrario.","Subí hasta la altura del hombro.","Controlá la bajada, que el cable no te tire."],
 pose:function(u){var a=mix(-14,86,u)*RAD;return parado({R:{m:[mix(17,10,u),144-Math.cos(a)*56,18+Math.sin(a)*56],c:[-1,mix(0,.35,u),.1]},L:{m:[0,97,-22],c:[-.5,0,-1]}})},
 props:function(J){return columna(10,-78,150).concat(polea(12,14,-68),[cable(J.M[0],[12,14,-68],{b:18}),tubo(sum(J.M[0],[-6,0,0]),sum(J.M[0],[6,0,0]),1.8,{f:COL.barra})])}},
{id:"D2387AB1",n:"Jalón brazos rectos",k:"Polea",mus:"Dorsales",g:["dorsal","triceps"],yaw:28,pit:8,f:["Tirá","Volvé"],
 tips:["Torso apenas inclinado y brazos casi estirados.","Llevá la barra hasta los muslos en arco.","Sentí el trabajo en los dorsales, no en los brazos."],
 pose:function(u){var p={P:[-19,91,0],lean:24,cab:-12,t:[0,8,11],r:RODI,c:[-.7,.3,.5]};p.m=mano(p,20,mix(118,12,u),mix(124,20,u));return p},
 props:function(J){var m=[J.M[0][0],J.M[0][1],0];return columna(82).concat([tubo([82,205,0],[64,205,0],2.5)],polea(64,199),[cable(m,[64,199,0]),tubo([m[0],m[1],-28],[m[0],m[1],28],1.6,{f:COL.barra})])}},
{id:"32C4D4A2",n:"Curl martillo cruzado",k:"Mancuernas",mus:"Bíceps, antebrazo",g:["biceps:l","ante:l"],yaw:-60,pit:8,f:["Subí","Bajá"],alterna:1,
 tips:["Cruzá la mancuerna hacia el hombro contrario.","Palma mirando al cuerpo, sin girar la muñeca.","Alterná los brazos y dejá el codo quieto."],
 pose:function(u,l){var a=[4,87,23],b=[mix(4,24,Math.sin(u*Math.PI/2)),mix(87,130,u)-Math.sin(u*Math.PI)*4,mix(23,-3,u)];
   b[0]+=Math.sin(u*Math.PI)*12;var o={};o[l?"L":"R"]={m:esp(b,l)};return parado(Object.assign({m:a,c:[-.8,-.6,.45]},o))},
 props:function(J){var o=[];[0,1].forEach(function(i){var d=uni(res(J.M[i],J.E[i])),e=[-d[1],d[0],0];o=o.concat(mancuerna(J.M[i],largo(e)<.2?[1,0,0]:e))});return o}}
];
var PORID={};EJ.forEach(function(e){PORID[e.id]=e});

/* ---------- cuerpo ---------- */
var CUERPO="#8a8a8a",LEJOS="#565656",MUSC=["#c4c4c4","#ffffff"];
function hex(a,b,t){var o="#";for(var i=1;i<7;i+=2){var x=parseInt(a.substr(i,2),16),y=parseInt(b.substr(i,2),16);o+=("0"+Math.round(x+(y-x)*t).toString(16)).slice(-2)}return o}
function cuerpo(J,e,act,lado){
  var o=[],c=function(s,x){o.push(pieza(s,Object.assign({cuerpo:1},x)))},T=J.T,F=J.F;
  var en=function(alto,fr,z){var v=sum(sum(J.P,T,alto),F,fr);v[2]+=z;return v};
  c([[J.cue,4.6],[sum(J.cab,res(J.cab,J.cue),-.3),4.6]],{b:-9});
  c([[J.cab,9],[sum(J.cab,uni(res(J.cab,J.cue)),3.5),8.6]]);
  var tor=o.length;c([[en(48,0,-13),7],[en(48,0,13),7],[en(36,1,-10),9],[en(36,1,10),9],[en(17,0,-6),8],[en(17,0,6),8]]);
  c([[en(17,0,-6),8],[en(17,0,6),8],[en(1,-1,-8),9.5],[en(1,-1,8),9.5]]);
  var pel=o.length-1,mus=[],bra=[],ant=[];
  [0,1].forEach(function(i){
    var A=J.A[i],f=J.pie[i],t=[Math.cos(f*RAD),Math.sin(f*RAD),0],s=[t[1],-t[0],0],abre=(i?-1:1)*(f?0:.18);
    var tal=sum(sum(A,s,4.6),t,-4),pun=sum(sum(A,s,5.4),t,16);pun[2]+=abre*16;
    mus[i]=o.length;c([[J.H[i],8.6],[J.K[i],5.8]]);c([[J.K[i],5.6],[sum(J.K[i],res(A,J.K[i]),.3),5.9],[A,3.6]]);c([[A,3.6],[tal,3.4],[pun,2.6]]);
    bra[i]=o.length;c([[J.S[i],6.4],[J.E[i],4.4]]);ant[i]=o.length;c([[J.E[i],4.4],[J.M[i],3.2]]);c([[J.M[i],4.2]],{b:3});
  });
  /* músculos que trabajan, en blanco y más llenos cuanto más contraídos */
  /* cada músculo va pegado a su parte del cuerpo (de) y mira hacia hac: si mira para el otro lado, queda tapado */
  var m=function(de,hac,s){s.forEach(function(q){q[1]*=1+.14*act});o.push(pieza(s,{f:hex(MUSC[0],MUSC[1],act),de:o[de],hac:hac}))},atr=sum([0,0,0],F,-1);
  (e.g||[]).forEach(function(g){
    var q=g.split(":"),solo=q[1]==null?-1:q[1]==="l"?lado:+q[1];
    [0,1].forEach(function(i){
      if(solo>=0&&i!==solo)return;
      var s=i?-1:1,S=J.S[i],E=J.E[i],H=J.H[i],K=J.K[i],M=J.M[i],oB=J.oB[i],oP=J.oP[i];
      var tr=function(a,b,t,off,k){return sum(sum(a,res(b,a),t),off,k)};
      var ob=uni(sum(oB,uni(res(E,S)),-pto(oB,uni(res(E,S))))),op=uni(sum(oP,uni(res(K,H)),-pto(oP,uni(res(K,H)))));
      if(q[0]==="cuad")m(mus[i],op,[[tr(H,K,.24,op,3.4),5],[tr(H,K,.55,op,3.2),5.2],[tr(H,K,.88,op,2),3.4]]);
      if(q[0]==="isquio")m(mus[i],sum([0,0,0],op,-1),[[tr(H,K,.26,op,-3.6),4.6],[tr(H,K,.6,op,-3),4.4],[tr(H,K,.92,op,-2.2),2.6]]);
      if(q[0]==="gluteo")m(pel,atr,[[en(1,-5,s*8),6.8],[tr(H,K,.12,op,-3.5),5.6]]);
      if(q[0]==="biceps")m(bra[i],sum([0,0,0],ob,-1),[[tr(S,E,.32,ob,-2),2.8],[tr(S,E,.6,ob,-2.4),3.7],[tr(S,E,.85,ob,-1.6),2.4]]);
      if(q[0]==="triceps")m(bra[i],ob,[[tr(S,E,.22,ob,2),3],[tr(S,E,.5,ob,2.4),3.7],[tr(S,E,.85,ob,1.2),2.3]]);
      if(q[0]==="ante")m(ant[i],null,[[tr(E,M,.1,[0,0,0],0),3.6],[tr(E,M,.38,[0,0,0],0),3.7],[tr(E,M,.75,[0,0,0],0),2.4]]);
      if(q[0]==="delt")m(bra[i],null,[[sum(S,[0,1.6,s*1.5]),5.6],[tr(S,E,.36,[0,0,0],0),3.6]]);
      if(q[0]==="pecho")m(tor,F,[[en(42,6,s*3.6),3.4],[en(35,7,s*4),4],[en(41,4.5,s*13),4.6]]);
      if(q[0]==="dorsal")m(tor,atr,[[en(38,-4.5,s*13),4.6],[en(28,-5,s*9),4.6],[en(14,-5,s*4.5),3]]);
      if(q[0]==="espalda")m(tor,atr,[[en(46,-5,s*4),3.2],[en(38,-6.6,s*5),3.8],[en(27,-6.4,s*3),2.6]]);
      if(q[0]==="lumbar")m(tor,atr,[[en(22,-5.6,s*3),3],[en(8,-6.4,s*3.4),3.4]]);
    });
  });
  return o;
}

/* ---------- dibujo ---------- */
function camara(yaw,pit){
  var c=Math.cos(yaw*RAD),s=Math.sin(yaw*RAD),q=Math.cos(pit*RAD),w=Math.sin(pit*RAD);
  return function(p){var d=-p[0]*s+p[2]*c;return[p[0]*c+p[2]*s,-(p[1]*q-d*w),d*q+p[1]*w]};
}
/* contorno convexo (Andrew) */
function contorno(P){
  P.sort(function(a,b){return a[0]-b[0]||a[1]-b[1]});
  var cr=function(o,a,b){return(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])},h=[],i,t;
  for(i=0;i<P.length;i++){while(h.length>1&&cr(h[h.length-2],h[h.length-1],P[i])<=0)h.pop();h.push(P[i])}
  for(i=P.length-2,t=h.length+1;i>=0;i--){while(h.length>=t&&cr(h[h.length-2],h[h.length-1],P[i])<=0)h.pop();h.push(P[i])}
  h.pop();return h;
}
var CIR=[];for(var ci=0;ci<40;ci++)CIR.push([Math.cos(ci/20*Math.PI),Math.sin(ci/20*Math.PI)]);
function escena(e,u,lado){
  var J=armar(e.pose(u,lado));
  return cuerpo(J,e,e.baja?1-u*.75:.25+u*.75,lado).concat(e.props?e.props(J,u):[]);
}
/* encuadre fijo por ejercicio, para que el muñeco no salte de tamaño durante el loop */
function encuadre(e){
  if(e.cua)return e.cua;
  var pr=camara(e.yaw,e.pit),c=[1e9,1e9,-1e9,-1e9];
  [0,.35,.7,1].forEach(function(u){[0,1].forEach(function(l){if(l&&!e.alterna)return;
    escena(e,u,l).forEach(function(p){p.s.forEach(function(q){var v=pr(q[0]),r=q[1];
      c[0]=Math.min(c[0],v[0]-r);c[1]=Math.min(c[1],v[1]-r);c[2]=Math.max(c[2],v[0]+r);c[3]=Math.max(c[3],v[1]+r)})})})});
  return e.cua=c;
}
function dibujar(cv,e,u,o){
  o=o||{};var dpr=Math.min(3,window.devicePixelRatio||1),W=cv.clientWidth||o.w||150,Hh=cv.clientHeight||o.h||150;
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(Hh*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(Hh*dpr)}
  var x=cv.getContext("2d"),q=encuadre(e),mg=o.margen||10,k=Math.min((W-mg*2)/(q[2]-q[0]),(Hh-mg*2)/(q[3]-q[1]),o.max||9);
  x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,Hh);
  /* al girar, el eje de giro queda en el lugar que tenía en la vista inicial */
  var pr=camara(o.yaw==null?e.yaw:o.yaw,e.pit),ox=W/2-(q[0]+q[2])/2*k,oy=Hh/2-(q[1]+q[3])/2*k;
  /* piso */
  var cen=pr([e.piso||0,0,0]),lum=x.createRadialGradient(0,0,0,0,0,92*k);lum.addColorStop(0,"rgba(255,255,255,.1)");lum.addColorStop(1,"rgba(255,255,255,0)");
  x.save();x.translate(ox+cen[0]*k,oy+cen[1]*k);x.scale(1,Math.sin(Math.max(6,e.pit)*RAD));x.fillStyle=lum;x.beginPath();x.arc(0,0,92*k,0,7);x.fill();x.restore();
  var ps=escena(e,u,o.lado||0),med=0,n=0;
  ps.forEach(function(p){var z=0;p.v=p.s.map(function(s){var v=pr(s[0]);z+=v[2];return[v[0],v[1],s[1]]});p.z=z/p.s.length;if(p.cuerpo){med+=p.z;n++}p.o=p.z+(p.b||0)});
  var cero=pr([0,0,0])[2];ps.forEach(function(p){if(p.de)p.o=p.de.o+(p.hac&&pr(p.hac)[2]-cero<-.25?-.5:.5)});
  med/=n||1;ps.sort(function(a,b){return a.o-b.o});
  x.lineJoin="round";var paso=W>200?1:2; /* menos puntos en las miniaturas */
  ps.forEach(function(p){
    var P=[];p.v.forEach(function(v){if(!v[2]){P.push([v[0],v[1]]);return}for(var i=0;i<40;i+=paso)P.push([v[0]+CIR[i][0]*v[2],v[1]+CIR[i][1]*v[2]])});
    var h=contorno(P);x.beginPath();h.forEach(function(v,i){x[i?"lineTo":"moveTo"](ox+v[0]*k,oy+v[1]*k)});x.closePath();
    if(p.cuerpo){x.fillStyle=hex(LEJOS,CUERPO,Math.max(0,Math.min(1,.62+(p.z-med)/34)));x.strokeStyle=COL.fondo;x.lineWidth=Math.max(1,1.5*k)}
    else{x.fillStyle=p.f;x.strokeStyle=p.t||COL.fondo;x.lineWidth=p.t===COL.ink?Math.max(1,.9*k):p.t?Math.max(.8,.6*k):0}
    if(x.lineWidth&&(p.cuerpo||p.t))x.stroke();
    x.fill();
    if(p.t===COL.ink)x.stroke();
  });
}

/* ---------- tiempo: sube con ganas, baja lento, con una pausa en cada punta ---------- */
var FUERZA=950,LENTO=1700,PAUSA=280;
function momento(e,ms){
  var a=e.baja?LENTO:FUERZA,b=e.baja?FUERZA:LENTO,tot=a+b+PAUSA*2,vuelta=Math.floor(ms/tot),t=ms-vuelta*tot,s=function(v){return(1-Math.cos(v*Math.PI))/2};
  var r=t<a?[s(t/a),0]:t<a+PAUSA?[1,0]:t<a+PAUSA+b?[1-s((t-a-PAUSA)/b),1]:[0,1];
  return{u:r[0],fase:r[1],lado:e.alterna?vuelta%2:0};
}

/* ---------- pantalla ---------- */
var quieto=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
var css='.ej-sub{font-size:13.5px;color:var(--muted);margin:-4px 0 12px}'+
'.ej-ch{display:flex;gap:6px;overflow-x:auto;margin:0 -16px 10px;padding:0 16px;scrollbar-width:none}.ej-ch::-webkit-scrollbar,.ej-tira::-webkit-scrollbar{display:none}'+
'.ej-ch button{flex:none;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:8px;padding:9px 13px;font-family:var(--mono);font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}'+
'.ej-ch button[aria-pressed="true"]{background:var(--ink);color:var(--bg);border-color:var(--ink)}'+
'.ej-tira{display:flex;gap:8px;overflow-x:auto;margin:0 -16px;padding:0 16px 2px;scroll-padding:16px;scroll-snap-type:x proximity;scrollbar-width:none}'+
'.ej-t{flex:none;width:148px;scroll-snap-align:start;border:0;background:var(--surface2);border-radius:12px;padding:0 0 12px;text-align:left;color:var(--ink)}'+
'.ej-t canvas{display:block;width:148px;height:148px;margin-bottom:6px}'+
'.ej-t b{display:block;padding:0 12px;font-size:13.5px;font-weight:600;line-height:1.25}.ej-t span{display:block;padding:3px 12px 0;font-size:12px;color:var(--muted)}'+
'.ej-esc{position:relative;background:var(--bg);border-radius:14px;overflow:hidden}.ej-esc canvas{display:block;width:100%;height:min(340px,42vh);touch-action:pan-y;cursor:grab}'+
'.ej-fase{position:absolute;left:14px;top:12px;font-family:var(--mono);font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}'+
'.ej-gira{position:absolute;right:14px;top:12px;font-size:12px;color:var(--muted);pointer-events:none}'+
'.ej-pp{position:absolute;right:8px;bottom:8px;width:44px;height:44px;border:0;border-radius:50%;background:var(--surface2);display:grid;place-items:center}.ej-pp svg{width:18px;height:18px;fill:currentColor}'+
'.ej-d{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0;font-size:14px}.ej-d dt{color:var(--muted)}.ej-d dd{margin:0}'+
'.ej-tips{margin:0;padding-left:18px;font-size:14.5px;line-height:1.45;display:flex;flex-direction:column;gap:6px}.ej-tips li::marker{color:var(--dim)}'+
'.an-ex .ej-ok{cursor:pointer;text-decoration:underline;text-decoration-color:var(--dim);text-underline-offset:3px}';
var PAU='<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',PLA='<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>';
var X={e:null,ms:0,yaw:0,anda:true,filtro:"",firma:""},visibles=[],ojo=null,ultimo=0;

function historial(){var h=lsGet("hevy");return h&&Array.isArray(h.workouts)?h.workouts:[]}
/* rutinas recientes, para filtrar por día (A, B, C) */
function dias(W){
  var o=[],v={};W.slice(0,8).forEach(function(w){var k=w.rid||w.title;if(v[k])return;
    var ids=(w.ex||[]).map(function(e){return e.id}).filter(function(i){return PORID[i]});if(ids.length){v[k]=1;o.push({k:k,t:w.title,ids:ids})}});
  return o.slice(0,4).sort(function(a,b){return a.t.localeCompare(b.t,"es")});
}
function orden(W){
  var c={};W.forEach(function(w){(w.ex||[]).forEach(function(e){c[e.id]=(c[e.id]||0)+1})});
  return EJ.slice().sort(function(a,b){return(c[b.id]||0)-(c[a.id]||0)}).map(function(e){return e.id});
}
function pintar(){
  var W=historial(),D=dias(W),act=D.filter(function(d){return d.k===X.filtro})[0],ids=act?act.ids:orden(W);
  if(!act)X.filtro="";
  var f=X.filtro+"|"+D.map(function(d){return d.k+d.t}).join()+"|"+ids.join();if(f===X.firma)return;X.firma=f;
  $("ejCh").hidden=!D.length;
  $("ejCh").innerHTML=[{k:"",t:"Todos"}].concat(D).map(function(d){return'<button data-dia="'+esc(d.k)+'" aria-pressed="'+(d.k===X.filtro)+'">'+esc(d.t)+'</button>'}).join("");
  $("ejTira").innerHTML=ids.map(function(i){var e=PORID[i];return'<button class="ej-t" data-ej="'+i+'"><canvas aria-hidden="true"></canvas><b>'+esc(e.n)+'</b><span>'+esc(e.k)+'</span></button>'}).join("");
  $("ejTira").scrollLeft=0;
  visibles=[];if(ojo)ojo.disconnect();
  ojo=new IntersectionObserver(function(L){L.forEach(function(l){
    var i=visibles.indexOf(l.target);if(l.isIntersecting&&i<0){visibles.push(l.target);mini(l.target)}else if(!l.isIntersecting&&i>=0)visibles.splice(i,1)});despertar()});
  Array.prototype.forEach.call($("ejTira").querySelectorAll("canvas"),function(c){ojo.observe(c)});
}
function mini(c,ms){var e=PORID[c.parentNode.dataset.ej],m=ms==null?{u:.5,lado:0}:momento(e,ms);dibujar(c,e,m.u,{lado:m.lado,margen:12})}

function grande(){
  var m=momento(X.e,X.ms);dibujar($("ejCv"),X.e,m.u,{lado:m.lado,yaw:X.yaw,margen:22});
  if($("ejFase").textContent!==X.e.f[m.fase])$("ejFase").textContent=X.e.f[m.fase];
}
function boton(){$("ejPP").innerHTML=X.anda?PAU:PLA;$("ejPP").setAttribute("aria-label",X.anda?"Pausar":"Reproducir")}
function abrir(id){
  var e=PORID[id];if(!e)return;X.e=e;X.ms=0;X.yaw=e.yaw;X.anda=!quieto;
  $("ejN").textContent=e.n;
  var W=historial(),u=null;W.some(function(w){return(w.ex||[]).some(function(x){if(x.id===id){u={d:new Date(w.start),t:x.top,n:x.n};return true}})});
  $("ejD").innerHTML='<dt>Con</dt><dd>'+esc(e.k)+'</dd><dt>Trabaja</dt><dd>'+esc(e.mus)+'</dd>'+
    (u&&u.t?'<dt>Última vez</dt><dd>'+esc(u.d.toLocaleDateString("es-AR",{day:"numeric",month:"short"}))+", "+u.n+(u.n===1?" serie":" series")+", mejor "+esc(u.t)+'</dd>':'');
  $("ejTips").innerHTML=e.tips.map(function(t){return"<li>"+esc(t)+"</li>"}).join("");
  boton();if(!$("dEj").open)$("dEj").showModal();$("dEj").scrollTop=0;grande();despertar();
}

/* un solo loop para todo; se duerme cuando no hay nada a la vista */
var corriendo=false;
function despertar(){if(!corriendo){corriendo=true;ultimo=0;requestAnimationFrame(tic)}}
function tic(t){
  var dt=ultimo?Math.min(60,t-ultimo):0,abierto=$("dEj").open;ultimo=t;
  if(abierto){if(!X.anda){corriendo=false;return}X.ms+=dt;grande()}
  else{if(quieto||!visibles.length){corriendo=false;return}visibles.forEach(function(c){mini(c,t)})}
  requestAnimationFrame(tic);
}

function iniciar(){
  var st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
  var s=document.createElement("section");s.className="card";s.id="ejCard";s.setAttribute("data-tab","entreno");
  s.innerHTML='<h2>Ejercicios</h2><p class="ej-sub">Tocá uno para ver cómo se hace.</p><div class="ej-ch" id="ejCh" hidden></div><div class="ej-tira" id="ejTira"></div>';
  var box=$("hevyBox"),ent=box&&box.closest("section");if(ent)ent.after(s);else document.querySelector(".app").appendChild(s);
  var d=document.createElement("dialog");d.id="dEj";d.setAttribute("aria-labelledby","ejN");
  d.innerHTML='<div class="sh"><div class="sh-h"><h3 id="ejN"></h3><button type="button" class="ic" id="ejX" aria-label="Cerrar">×</button></div>'+
    '<div class="ej-esc"><canvas id="ejCv" role="img" aria-label="Animación del ejercicio"></canvas><div class="ej-fase" id="ejFase"></div><div class="ej-gira">Arrastrá para girar</div><button type="button" class="ej-pp" id="ejPP"></button></div>'+
    '<dl class="ej-d" id="ejD"></dl><h4>Cómo hacerlo</h4><ul class="ej-tips" id="ejTips"></ul></div>';
  document.body.appendChild(d);
  $("ejX").onclick=function(){d.close()};
  d.addEventListener("click",function(ev){if(ev.target===d)d.close()});
  d.addEventListener("close",despertar);
  $("ejPP").onclick=function(){X.anda=!X.anda;boton();despertar()};
  var cv=$("ejCv"),x0=null;
  cv.addEventListener("pointerdown",function(ev){x0=ev.clientX;cv.setPointerCapture(ev.pointerId)});
  cv.addEventListener("pointermove",function(ev){if(x0==null)return;X.yaw+=(ev.clientX-x0)*.6;x0=ev.clientX;if(!X.anda)grande()});
  ["pointerup","pointercancel"].forEach(function(n){cv.addEventListener(n,function(){x0=null})});
  $("ejTira").onclick=function(ev){var b=ev.target.closest("[data-ej]");if(b)abrir(b.dataset.ej)};
  $("ejCh").onclick=function(ev){var b=ev.target.closest("[data-dia]");if(b){X.filtro=b.dataset.dia;pintar()}};
  /* la lista de Hevy se redibuja sola: marco los ejercicios que tienen animación */
  if(box){
    var marcar=function(){
      Array.prototype.forEach.call(box.querySelectorAll("[data-ej]"),function(n){if(PORID[n.dataset.ej]&&!n.classList.contains("ej-ok")){n.classList.add("ej-ok");n.setAttribute("role","button");n.tabIndex=0}});pintar()};
    new MutationObserver(marcar).observe(box,{childList:true});
    var ir=function(ev){var n=ev.target.closest(".ej-ok");if(n&&(ev.type==="click"||ev.key==="Enter"||ev.key===" ")){ev.preventDefault();abrir(n.dataset.ej)}};
    box.addEventListener("click",ir);box.addEventListener("keydown",ir);marcar();
  }else pintar();
}
window.NaftaEj={lista:EJ,dibujar:dibujar,abrir:abrir};
iniciar();
})();
