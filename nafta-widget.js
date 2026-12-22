// Nafta · widgets de pasos y días de entrenamiento, para la app Scriptable (iPhone).
// Pasos: los manda un Atajo de iOS que corre este script con el texto "pasos&h=…&dias=…" (el mismo que usa Nafta).
// Entrenos: salen de la API de Hevy. La key se guarda en el llavero de Scriptable, no en este archivo.
// Parámetro del widget: "pasos", "entreno" o vacío (los dos juntos en mediano y grande).

const META_PASOS = 10000;
const META_ENTRENOS = 3; // por semana
const ATAJO = "Nafta Widget";

const LLAVE = "nafta.hevy";
const fm = FileManager.local();
const ARCHIVO = fm.joinPath(fm.libraryDirectory(), "nafta-widget.json");

/* ---------- datos ---------- */
function leer() {
  let d = null;
  try { if (fm.fileExists(ARCHIVO)) d = JSON.parse(fm.readString(ARCHIVO)); } catch (e) {}
  return Object.assign({ dias: {}, sync: 0, entrenos: [], hevySync: 0, hevyError: "" }, d || {});
}
function guardar(d) { fm.writeString(ARCHIVO, JSON.stringify(d)); }
function keyHevy() { try { return Keychain.contains(LLAVE) ? Keychain.get(LLAVE) : ""; } catch (e) { return ""; } }

const dos = n => String(n).padStart(2, "0");
const clave = d => d.getFullYear() + "-" + dos(d.getMonth() + 1) + "-" + dos(d.getDate());
const mas = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const lunes = d => mas(d, -((d.getDay() + 6) % 7));
const miles = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ".");
const hora = t => { const d = new Date(t); return dos(d.getHours()) + ":" + dos(d.getMinutes()); };

/* Números como los escribe el Atajo: "8450", "8.450", "8,450" o "120,5" */
function numero(v) {
  v = String(v == null ? "" : v).replace(/[^\d.,]/g, "");
  if (!v) return NaN;
  v = /^\d{1,3}([.,]\d{3})+$/.test(v) ? v.replace(/[.,]/g, "") : v.replace(",", ".");
  const x = parseFloat(v);
  return isFinite(x) ? Math.round(x) : NaN;
}
function fecha(v) {
  v = String(v || "").trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + "-" + dos(m[2]) + "-" + dos(m[3]);
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[3] + "-" + dos(m[2]) + "-" + dos(m[1]) : "";
}
/* Suma a `d` lo que mandó el Atajo. Devuelve cuántos días actualizó. */
function importar(texto, d, ahora) {
  texto = String(texto || "");
  const i = texto.indexOf("pasos");
  if (i < 0) return 0;
  texto = texto.slice(i + 5).replace(/^[&?]/, "");
  try { texto = decodeURIComponent(texto); } catch (e) {}
  const q = {}, tocados = {};
  texto.split("&").forEach(p => { const j = p.indexOf("="); if (j > 0) q[p.slice(0, j).trim().toLowerCase()] = p.slice(j + 1); });
  String(q.dias || "").split(/[;|\n]+/).forEach(e => {
    const j = e.lastIndexOf(":"); if (j < 0) return;
    const k = fecha(e.slice(0, j)), v = numero(e.slice(j + 1));
    if (k && isFinite(v)) { d.dias[k] = v; tocados[k] = 1; }
  });
  const hoy = clave(ahora);
  let suma = 0, hay = false;
  String(q.h || "").split(/[;|\n]+/).forEach(e => {
    const j = e.indexOf(":"); if (j < 0) return;
    const v = numero(e.slice(j + 1));
    if (isFinite(v)) { suma += v; hay = true; }
  });
  if (hay) { d.dias[hoy] = Math.max(tocados[hoy] ? d.dias[hoy] : 0, suma); tocados[hoy] = 1; }
  const n = Object.keys(tocados).length;
  if (n) {
    d.sync = ahora.getTime();
    const limite = clave(mas(ahora, -60));
    Object.keys(d.dias).forEach(k => { if (k < limite) delete d.dias[k]; });
  }
  return n;
}

async function traerHevy(d, forzar) {
  const key = keyHevy();
  if (!key) { d.hevyError = "key"; return; }
  if (!forzar && !d.hevyError && Date.now() - d.hevySync < 20 * 60000) return;
  try {
    const todos = [];
    for (let p = 1; p <= 3; p++) {
      const r = new Request("https://api.hevyapp.com/v1/workouts?page=" + p + "&pageSize=10");
      r.headers = { "api-key": key, "accept": "application/json" };
      r.timeoutInterval = 8;
      const j = await r.loadJSON();
      const st = r.response && r.response.statusCode;
      if (st === 401 || st === 403) { d.hevyError = "rechazada"; guardar(d); return; }
      if (!Array.isArray(j.workouts)) throw new Error("Hevy " + st);
      j.workouts.forEach(w => todos.push({ t: w.title || "Entreno", s: w.start_time }));
      if (p >= (j.page_count || 1)) break;
    }
    d.entrenos = todos; d.hevySync = Date.now(); d.hevyError = "";
    guardar(d);
  } catch (e) { d.hevyError = d.hevySync ? "" : "red"; } // con datos viejos, muestro esos
}

function calcular(d, ahora) {
  const hoy = clave(ahora), l = lunes(ahora);
  const porDia = {};
  d.entrenos.forEach(w => { const k = clave(new Date(w.s)); if (!porDia[k]) porDia[k] = w.t; });
  const semana = [0, 1, 2, 3, 4, 5, 6].map(i => clave(mas(l, i)));
  /* La que sigue: de las rutinas que se repiten, la que hace más que no hacés */
  const veces = {}, orden = [];
  d.entrenos.forEach(w => { if (!veces[w.t]) { veces[w.t] = 0; orden.push(w.t); } veces[w.t]++; });
  const rot = orden.filter(t => veces[t] > 1);
  return {
    hoy, porDia, semana,
    pasos: d.dias[hoy] || 0,
    hayHoy: d.dias[hoy] != null,
    dias: n => Array.from({ length: n }, (_, i) => { const f = mas(ahora, i - n + 1); return { f, n: d.dias[clave(f)] || 0 }; }),
    entrenos: semana.filter(k => porDia[k]).length,
    entrenoHoy: porDia[hoy] || "",
    sigue: rot.length > 1 ? rot[rot.length - 1] : "",
    sync: d.sync, error: d.hevyError
  };
}

/* ---------- dibujo ---------- */
/* Fondo transparente y solo tinta: así también se lee en los modos teñido y transparente de iOS. */
const TINTA = new Color("#f2f2f2"), GRIS = new Color("#8c8c8c"), TENUE = new Color("#5c5c5c"), LINEA = new Color("#303030");
const FONDO = new Color("#0a0a0a");

function lienzo(w, h) {
  const c = new DrawContext();
  c.size = new Size(w, h); c.opaque = false; c.respectScreenScale = true;
  return c;
}
function texto(c, t, x, y, w, font, color, lado) {
  c.setFont(font); c.setTextColor(color);
  if (lado === "der") c.setTextAlignedRight(); else if (lado === "centro") c.setTextAlignedCenter(); else c.setTextAlignedLeft();
  c.drawTextInRect(t, new Rect(x, y, w, 70));
}
const mono = n => Font.boldMonospacedSystemFont(n);
const grande = n => Font.boldSystemFont(n);
function caja(c, x, y, w, h, r, color) {
  if (w <= 0 || h <= 0) return;
  r = Math.min(r, w / 2, h / 2);
  const p = new Path(); p.addRoundedRect(new Rect(x, y, w, h), r, r);
  c.addPath(p); c.setFillColor(color); c.fillPath();
}
function aro(c, cx, cy, r, grosor, frac, color) {
  const pasos = Math.max(2, Math.round(90 * frac)), p = new Path();
  for (let i = 0; i <= pasos; i++) {
    const a = -Math.PI / 2 + 2 * Math.PI * frac * i / pasos, q = new Point(cx + r * Math.cos(a), cy + r * Math.sin(a));
    if (i) p.addLine(q); else p.move(q);
  }
  c.addPath(p); c.setStrokeColor(color); c.setLineWidth(grosor); c.strokePath();
}
/* Tamaño que entra en `w`: los números de San Francisco miden cerca de 0,64 del cuerpo y el punto 0,3 */
function cuerpo(t, w, max) {
  let u = 0; for (const ch of t) u += ch === "." ? 0.3 : 0.64;
  return Math.min(max, Math.floor(w / u));
}
const corto = (t, n) => t.length > n ? t.slice(0, n - 1).trim() + "…" : t;
const LETRAS = ["D", "L", "M", "M", "J", "V", "S"];

function barras(c, m, n, x, y, w, h) {
  const ds = m.dias(n), tope = Math.max(META_PASOS, ...ds.map(d => d.n)), paso = w / n, an = paso - (n > 7 ? 3 : 5);
  ds.forEach((d, i) => {
    const alto = d.n ? Math.max(3, d.n / tope * (h - 13)) : 2, bx = x + i * paso + (paso - an) / 2;
    caja(c, bx, y + h - 13 - alto, an, alto, 2, d.n >= META_PASOS ? TINTA : d.n ? TENUE : LINEA);
    texto(c, LETRAS[d.f.getDay()], bx - 4, y + h - 10, an + 8, mono(8), i === n - 1 ? TINTA : GRIS, "centro");
  });
}

function bloquePasos(c, m, x, y, w) {
  const hoyOk = m.sync && clave(new Date(m.sync)) === m.hoy;
  texto(c, "PASOS", x, y, 60, mono(10), TINTA);
  texto(c, !m.sync ? "SIN DATOS" : hoyOk ? hora(m.sync) : "AYER O ANTES", x + w - 84, y, 84, mono(10), GRIS, "der");
  const t = m.hayHoy ? miles(m.pasos) : "–", s = cuerpo(t, w, 44);
  texto(c, t, x, y + 17 + (44 - s) * 0.6, w + 6, grande(s), m.pasos ? TINTA : TENUE);
  caja(c, x, y + 74, w, 4, 2, LINEA);
  caja(c, x, y + 74, w * Math.min(1, m.pasos / META_PASOS), 4, 2, TINTA);
  const falta = META_PASOS - m.pasos;
  texto(c, !m.hayHoy ? "TOCÁ PARA ACTUALIZAR" : falta > 0 ? "FALTAN " + miles(falta) : "META CUMPLIDA", x, y + 84, w, mono(9), GRIS);
}
function bloqueEntreno(c, m, x, y, w) {
  texto(c, "ENTRENOS", x, y, 70, mono(10), TINTA);
  texto(c, "SEMANA", x + w - 60, y, 60, mono(10), GRIS, "der");
  if (m.error && !m.entrenos && !Object.keys(m.porDia).length) {
    texto(c, m.error === "red" ? "Sin conexión con Hevy" : m.error === "key" ? "Abrí el script y poné tu key de Hevy" : "Hevy rechazó la key", x, y + 26, w, Font.mediumSystemFont(14), GRIS);
    return;
  }
  const t = String(m.entrenos);
  texto(c, t, x, y + 17, 60, grande(44), m.entrenos ? TINTA : TENUE);
  texto(c, "/" + META_ENTRENOS, x + 31 * t.length, y + 35, 60, grande(22), GRIS);
  const listo = m.entrenos >= META_ENTRENOS;
  const a = m.entrenoHoy ? "HOY " + corto(m.entrenoHoy.toUpperCase(), 6) : "";
  const b = m.sigue ? "SIGUE " + corto(m.sigue.toUpperCase(), a ? 6 : 18) : "";
  texto(c, [a, b].filter(Boolean).join(" · ") || (listo ? "SEMANA CUMPLIDA" : "FALTAN " + (META_ENTRENOS - m.entrenos)), x, y + 84, w + 8, mono(9), GRIS);
  caja(c, x, y + 74, w, 4, 2, LINEA);
  caja(c, x, y + 74, w * Math.min(1, m.entrenos / META_ENTRENOS), 4, 2, TINTA);
}
function semana(c, m, x, y, w) {
  const paso = w / 7, d = 14;
  m.semana.forEach((k, i) => {
    const cx = x + i * paso + (paso - d) / 2, esHoy = k === m.hoy;
    marca(c, cx, y, d, !!m.porDia[k], esHoy, k > m.hoy);
    texto(c, LETRAS[(i + 1) % 7], cx - 4, y + 19, d + 8, mono(8), esHoy ? TINTA : GRIS, "centro");
  });
}
function marca(c, x, y, d, hecho, hoy, futuro) {
  const r = new Rect(x, y, d, d);
  if (hecho) { c.setFillColor(TINTA); c.fillEllipse(r); return; }
  if (hoy) { c.setStrokeColor(TINTA); c.setLineWidth(1.5); c.strokeEllipse(new Rect(x + 1, y + 1, d - 2, d - 2)); return; }
  c.setFillColor(futuro ? LINEA : TENUE);
  const p = 4; c.fillEllipse(new Rect(x + (d - p) / 2, y + (d - p) / 2, p, p));
}
function mes(c, m, x, y, w, ahora) {
  const l = lunes(ahora), paso = w / 7;
  for (let s = 0; s < 5; s++) for (let i = 0; i < 7; i++) {
    const k = clave(mas(l, (s - 4) * 7 + i));
    marca(c, x + i * paso + (paso - 14) / 2, y + s * 21, 14, !!m.porDia[k], k === m.hoy, k > m.hoy);
  }
  for (let i = 0; i < 7; i++) texto(c, LETRAS[(i + 1) % 7], x + i * paso, y + 107, paso, mono(8), GRIS, "centro");
}

function dibujar(familia, que, m, ahora) {
  let c;
  if (familia === "accessoryCircular") {
    c = lienzo(72, 72);
    const f = que === "entreno" ? m.entrenos / META_ENTRENOS : m.pasos / META_PASOS;
    aro(c, 36, 36, 32, 6, 1, new Color("#ffffff", 0.25));
    if (f > 0) aro(c, 36, 36, 32, 6, Math.min(1, f), Color.white());
    const t = que === "entreno" ? m.entrenos + "/" + META_ENTRENOS : !m.hayHoy ? "–" : m.pasos >= 1000 ? (m.pasos / 1000).toFixed(1).replace(".", ",") : String(m.pasos);
    texto(c, t, 6, 20, 60, grande(20), Color.white(), "centro");
    texto(c, que === "entreno" ? "GYM" : m.pasos >= 1000 ? "MIL" : "PASOS", 6, 44, 60, mono(9), Color.white(), "centro");
    return c.getImage();
  }
  if (familia === "accessoryRectangular") {
    c = lienzo(160, 72);
    texto(c, m.hayHoy ? miles(m.pasos) : "–", 0, 0, 110, grande(24), Color.white());
    texto(c, "PASOS", 100, 10, 60, mono(10), Color.white(), "der");
    caja(c, 0, 31, 160, 4, 2, new Color("#ffffff", 0.25));
    caja(c, 0, 31, 160 * Math.min(1, m.pasos / META_PASOS), 4, 2, Color.white());
    m.semana.forEach((k, i) => {
      const x = i * 17;
      if (m.porDia[k]) { c.setFillColor(Color.white()); c.fillEllipse(new Rect(x, 48, 12, 12)); }
      else { c.setStrokeColor(new Color("#ffffff", k === m.hoy ? 1 : 0.4)); c.setLineWidth(1.5); c.strokeEllipse(new Rect(x + 1, 49, 10, 10)); }
    });
    texto(c, m.entrenos + "/" + META_ENTRENOS, 120, 45, 40, grande(15), Color.white(), "der");
    return c.getImage();
  }
  if (familia === "small") {
    c = lienzo(170, 170);
    if (que === "entreno") { bloqueEntreno(c, m, 16, 16, 138); semana(c, m, 16, 124, 138); }
    else { bloquePasos(c, m, 16, 16, 138); barras(c, m, 7, 16, 118, 138, 35); }
    return c.getImage();
  }
  const alto = familia === "large" ? 382 : 170;
  c = lienzo(364, alto);
  if (familia !== "large" && que === "pasos") { bloquePasos(c, m, 18, 16, 150); barras(c, m, 14, 186, 16, 162, 140); return c.getImage(); }
  if (familia !== "large" && que === "entreno") { bloqueEntreno(c, m, 18, 16, 150); semana(c, m, 18, 124, 150); mes(c, m, 192, 24, 154, ahora); return c.getImage(); }
  bloquePasos(c, m, 18, 16, 150); barras(c, m, 7, 18, 118, 150, 35);
  bloqueEntreno(c, m, 196, 16, 150); semana(c, m, 196, 124, 150);
  if (familia === "large") {
    caja(c, 18, 182, 328, 1, 0, LINEA);
    texto(c, "14 DÍAS", 18, 200, 150, mono(10), TINTA);
    const ds = m.dias(14).slice(0, 13).filter(d => d.n), pr = ds.length ? ds.reduce((s, d) => s + d.n, 0) / ds.length : 0;
    texto(c, pr ? "PROM " + miles(pr) : "", 68, 200, 100, mono(10), GRIS, "der");
    barras(c, m, 14, 18, 226, 150, 138);
    texto(c, "5 SEMANAS", 196, 200, 150, mono(10), TINTA);
    const n = Array.from({ length: 35 }, (_, i) => clave(mas(lunes(ahora), i - 28))).filter(k => m.porDia[k]).length;
    texto(c, n + (n === 1 ? " DÍA" : " DÍAS"), 266, 200, 80, mono(10), GRIS, "der");
    mes(c, m, 196, 240, 150, ahora);
  }
  return c.getImage();
}

function armar(familia, que, m, ahora) {
  const w = new ListWidget();
  w.refreshAfterDate = new Date(ahora.getTime() + 15 * 60000);
  if (familia === "accessoryInline") {
    w.addText((m.hayHoy ? miles(m.pasos) : "–") + " pasos · " + m.entrenos + "/" + META_ENTRENOS + " entrenos");
    return w;
  }
  w.setPadding(0, 0, 0, 0);
  if (!familia.startsWith("accessory")) w.backgroundColor = FONDO;
  /* Tocarlo corre el Atajo, que lee Salud y actualiza los pasos */
  if (que !== "entreno") w.url = "shortcuts://run-shortcut?name=" + encodeURIComponent(ATAJO);
  const im = w.addImage(dibujar(familia, que, m, ahora));
  im.applyFittingContentMode(); im.centerAlignImage();
  return w;
}

/* ---------- arranque ---------- */
async function pedirKey() {
  const a = new Alert();
  a.title = "Key de Hevy";
  a.message = "Es la misma que usás en Nafta. Queda guardada en el llavero de este iPhone.";
  a.addSecureTextField("Pegala acá");
  a.addAction("Guardar"); a.addCancelAction("Ahora no");
  if (await a.presentAlert() !== 0) return false;
  const k = a.textFieldValue(0).trim();
  if (k) Keychain.set(LLAVE, k);
  return !!k;
}
async function menu(datos) {
  if (!keyHevy()) await pedirKey();
  await traerHevy(datos, true);
  const a = new Alert();
  a.title = "Widgets de Nafta";
  a.message = (datos.hevyError ? (datos.hevyError === "key" ? "Falta la key de Hevy." : datos.hevyError === "red" ? "No pude conectar con Hevy." : "Hevy rechazó la key.") : "Hevy conectado: " + datos.entrenos.length + " entrenos.") +
    "\n" + (datos.sync ? "Pasos actualizados a las " + hora(datos.sync) + "." : "Todavía no llegaron pasos del Atajo.");
  ["Ver pasos", "Ver entrenos", "Ver los dos", "Ver grande", "Cambiar key de Hevy"].forEach(t => a.addAction(t));
  a.addCancelAction("Listo");
  const i = await a.presentSheet(), ahora = new Date(), m = calcular(datos, ahora);
  if (i === 0) await armar("small", "pasos", m, ahora).presentSmall();
  if (i === 1) await armar("small", "entreno", m, ahora).presentSmall();
  if (i === 2) await armar("medium", "", m, ahora).presentMedium();
  if (i === 3) await armar("large", "", m, ahora).presentLarge();
  if (i === 4 && await pedirKey()) await menu(datos);
}

const datos = leer();
if (config.runsInWidget || config.runsInAccessoryWidget) {
  await traerHevy(datos, false);
  const ahora = new Date(), p = String(args.widgetParameter || "").trim().toLowerCase();
  const que = p.startsWith("paso") ? "pasos" : p.startsWith("entren") ? "entreno" : "";
  Script.setWidget(armar(config.widgetFamily || "small", que, calcular(datos, ahora), ahora));
} else if (args.shortcutParameter != null) {
  const n = importar(args.shortcutParameter, datos, new Date());
  if (n) guardar(datos);
  Script.setShortcutOutput(n ? "Listo, actualicé " + n + (n === 1 ? " día." : " días.") : "No encontré pasos en el texto del Atajo.");
} else {
  await menu(datos);
}
Script.complete();
