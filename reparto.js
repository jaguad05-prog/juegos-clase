// Reparto de crónicas: el profesor sube las crónicas de cada grupo, se reparten en cadena
// (nadie se corrige a sí mismo) y cada alumno abre la que le toca corregir.
"use strict";
const fs = require("fs");
const path = require("path");

const CLAVE = process.env.CLAVE_PANEL || "madrid";
const FICHERO = path.join(__dirname, "data", "reparto.json");
const GRUPOS = ["1", "2"];

const vacio = () => ({ cronicas: [], asign: {}, vistos: {}, repartido: false });
let E = { grupos: { 1: vacio(), 2: vacio() } };
try { const g = JSON.parse(fs.readFileSync(FICHERO, "utf8")); if (g && g.grupos) E = g; } catch (e) {}
GRUPOS.forEach((g) => { if (!E.grupos[g]) E.grupos[g] = vacio(); });

let pendiente = null;
function guardar() {
  if (pendiente) return;
  pendiente = setTimeout(() => { pendiente = null; fs.writeFile(FICHERO, JSON.stringify(E), () => {}); }, 800);
}

const claveOk = (c) => String(c || "").trim().toLowerCase() === CLAVE;
const corta = (s, n) => String(s == null ? "" : s).slice(0, n);
const nid = () => Math.random().toString(36).slice(2, 10);

function barajar(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Corrigen los que han venido (con crónica o sin ella). Se corrigen todas las crónicas que se pueda,
// primero las de los que han venido y después las de los que faltan. Nadie se corrige a sí mismo
// y, si se puede, dos alumnos no se corrigen entre ellos.
function repartir(lista) {
  const corr = lista.filter((c) => c.vino !== false).map((c) => c.id);
  const presentes = barajar(lista.filter((c) => !c.sinCronica && c.vino !== false).map((c) => c.id));
  const ausentes = barajar(lista.filter((c) => !c.sinCronica && c.vino === false).map((c) => c.id));
  const textos = presentes.concat(ausentes);
  if (corr.length < 1 || !textos.length) return { error: "hacen falta alumnos que hayan venido y crónicas que corregir" };
  if (corr.length === 1 && textos.length === 1 && corr[0] === textos[0]) return { error: "solo hay una crónica y es del único alumno que ha venido" };
  const meta = [];
  if (textos.length >= corr.length) meta.push(...textos.slice(0, corr.length));
  else for (let k = 0; meta.length < corr.length; k++) meta.push(textos[k % textos.length]);
  let mejor = null, mejorMal = Infinity;
  for (let t = 0; t < 3000; t++) {
    const m = barajar(meta.slice()), a = {};
    let self = false, mal = 0;
    corr.forEach((id, i) => { a[id] = m[i]; if (m[i] === id) self = true; });
    if (self) continue;
    corr.forEach((id) => { if (a[a[id]] === id) mal++; });
    if (mal < mejorMal) { mejor = a; mejorMal = mal; }
    if (!mal) break;
  }
  if (!mejor) return { error: "no he podido repartir sin que alguien se corrija a sí mismo" };
  return { asign: mejor };
}

function accion(n, d) {
  const g = GRUPOS.includes(String(d.grupo)) ? String(d.grupo) : null;

  // ── alumnos ──
  if (n === "nombres") {
    if (!g) return { ok: false, error: "grupo desconocido" };
    const G = E.grupos[g];
    if (!G.repartido) return { ok: true, repartido: false, nombres: [] };
    return { ok: true, repartido: true, nombres: G.cronicas.filter((c) => G.asign[c.id]).map((c) => ({ id: c.id, autor: c.autor })).sort((a, b) => a.autor.localeCompare(b.autor, "es")) };
  }
  if (n === "mia") {
    if (!g) return { ok: false, error: "grupo desconocido" };
    const G = E.grupos[g];
    if (!G.repartido) return { ok: false, error: "todavía no se han repartido las crónicas" };
    const otro = G.asign[d.id];
    const c = G.cronicas.find((x) => x.id === otro);
    if (!c) return { ok: false, error: "no encuentro tu nombre en el reparto" };
    G.vistos[d.id] = new Date().toISOString(); guardar();
    return { ok: true, cronica: { autor: c.autor, titulo: c.titulo, subtitulo: c.subtitulo, texto: c.texto } };
  }

  // ── profesor ──
  if (n === "entrar") return { ok: claveOk(d.clave) };
  if (!claveOk(d.clave)) return { ok: false, error: "clave incorrecta" };
  if (n === "estado") return { ok: true, grupos: E.grupos };
  if (!g) return { ok: false, error: "grupo desconocido" };
  const G = E.grupos[g];
  if (n === "guardar") {
    const lista = Array.isArray(d.cronicas) ? d.cronicas.slice(0, 120) : [];
    G.cronicas = lista.map((c) => ({ id: corta(c.id, 20) || nid(), autor: corta(c.autor, 80).trim() || "Sin nombre",
      titulo: corta(c.titulo, 400), subtitulo: corta(c.subtitulo, 800), texto: corta(c.texto, 40000),
      vino: c.vino !== false, sinCronica: !!c.sinCronica }));
    G.asign = {}; G.vistos = {}; G.repartido = false;
    guardar();
    return { ok: true, grupo: G };
  }
  if (n === "editar") {   // cambia una crónica sin deshacer el reparto
    const c = G.cronicas.find((x) => x.id === d.id);
    if (!c) return { ok: false, error: "no encuentro esa crónica" };
    if (d.autor != null) c.autor = corta(d.autor, 80).trim() || "Sin nombre";
    if (d.titulo != null) c.titulo = corta(d.titulo, 400);
    if (d.subtitulo != null) c.subtitulo = corta(d.subtitulo, 800);
    if (d.texto != null) c.texto = corta(d.texto, 40000);
    if (d.vino != null && (d.vino !== false) !== (c.vino !== false)) { c.vino = d.vino !== false; G.asign = {}; G.vistos = {}; G.repartido = false; }
    guardar();
    return { ok: true, grupo: G };
  }
  if (n === "repartir") {
    const r = repartir(G.cronicas);
    if (r.error) return { ok: false, error: r.error };
    G.asign = r.asign; G.vistos = {}; G.repartido = true;
    guardar();
    return { ok: true, grupo: G };
  }
  if (n === "vaciar") { E.grupos[g] = vacio(); guardar(); return { ok: true, grupo: E.grupos[g] }; }
  return { ok: false, error: "acción desconocida" };
}

function responder(res, obj) {
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function handle(req, res, url) {
  const m = url.pathname.match(/^\/api\/reparto\/(nombres|mia|entrar|estado|guardar|editar|repartir|vaciar)\/?$/);
  if (!m) return false;
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return true; }
  const trozos = []; let tam = 0, cortado = false;
  req.on("data", (c) => {
    tam += c.length;
    if (tam > 10e6) { cortado = true; responder(res, { ok: false, error: "demasiado texto de una vez" }); req.destroy(); return; }
    trozos.push(c);
  });
  req.on("end", () => {
    if (cortado) return;
    let d = {};
    try { d = JSON.parse(Buffer.concat(trozos).toString("utf8") || "{}"); } catch (e) { return responder(res, { ok: false, error: "datos mal enviados" }); }
    try { responder(res, accion(m[1], d)); } catch (e) { responder(res, { ok: false, error: String((e && e.message) || e) }); }
  });
  return true;
}

module.exports = { handle };
