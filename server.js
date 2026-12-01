// Juegos de clase · servidor para Render
// Ejecuta el mismo código de los servidores de Google Apps Script (Guerra de Titulares,
// Juego de SEO, Carrera de la Redacción, La Vuelta de Deportes, La Liguilla El Ahorcado de los Medios, Serpientes y escaleras, La Liguilla de la Mujer Invisible, El Titular de la Charla, La carrera a la Moncloa, Análisis de columna, La clase contra ChatGPT y La gran carrera madridista), pero en memoria, sin las esperas de Google.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const serpientes = require("./serpientes.js");
const madridista = require("./madridista.js");
const kahootmad = require("./kahootmad.js");
const kahootcronica = require("./kahootcronica.js");   // Elige el párrafo: Kahoot de la crónica de la Clase 5
const noticias = require("./noticias.js");
const reparto = require("./reparto.js");   // Reparto de crónicas: cada alumno abre la crónica que le toca corregir

const PORT = process.env.PORT || 3000;
const PUB = __dirname;
const DATA = path.join(__dirname, "data");
try { fs.mkdirSync(DATA, { recursive: true }); } catch (e) {}

// ── cada juego en su propia caja, con las piezas de Google que usa ──
function cargarJuego(nombre, script) {
  const fichero = path.join(DATA, nombre + ".json");
  let store = {};
  try { store = JSON.parse(fs.readFileSync(fichero, "utf8")); } catch (e) {}
  let pendiente = null;
  const guardarDisco = () => {
    if (pendiente) return;
    pendiente = setTimeout(() => {
      pendiente = null;
      fs.writeFile(fichero, JSON.stringify(store), () => {});
    }, 1500);
  };
  const props = {
    getProperty: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setProperty: (k, v) => { store[k] = String(v); guardarDisco(); return props; },
    deleteProperty: (k) => { delete store[k]; guardarDisco(); return props; },
    getProperties: () => Object.assign({}, store),
  };
  const ctx = {
    PropertiesService: { getScriptProperties: () => props },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (s) => ({ body: s, setMimeType() { return this; } }),
    },
    Logger: { log() {} },
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, (script || nombre) + ".gs.js"), "utf8"), ctx, { filename: nombre });
  return (bodyText) => ctx.doPost({ postData: { contents: bodyText }, parameter: {} }).body;
}

const JUEGOS = {
  guerra: cargarJuego("guerra"),
  seo: cargarJuego("seo"),
  carrera: cargarJuego("carrera"),
  vuelta: cargarJuego("vuelta", "carrera"),   // la Vuelta usa el mismo servidor que la Carrera, con sus propias partidas
  liguilla: cargarJuego("liguilla"),
  liguilla2: cargarJuego("liguilla2"),   // La Liguilla sin pruebas v2: gana el gol quien acierta antes
  ahorcado: cargarJuego("ahorcado"),
  microfono: cargarJuego("microfono"),
  mujer: cargarJuego("mujer"),
  charla: cargarJuego("charla"),   // El Titular de la Charla: cada alumno escribe un titular y vota toda la clase
  moncloa: cargarJuego("moncloa"),   // Mujeres y poder: la carrera a la Moncloa (preguntas, mímica y pruebas)
  columna: cargarJuego("columna"),   // Análisis de columna: concurso con puntuación automática
  torneo: cargarJuego("torneo"),   // La clase contra ChatGPT: torneo de tres juegos de escritura
  vale: cargarJuego("vale"),   // ¿Vale para cualquiera?: el tercer juego del torneo, suelto
  prensamadrid: cargarJuego("prensamadrid"),
  ordena: cargarJuego("ordena"),   // Ordena la crónica: párrafos desordenados, gana quien la deja en verde antes
  marca: cargarJuego("marca"),     // Marca la crónica: desarrollo del titular, jugadas y análisis en tres colores
  mimica: cargarJuego("mimica"),   // Mímica de libros: un equipo representa y los demás adivinan
  general: cargarJuego("general"),   // Clasificación general: suma los puestos de varios juegos   // El Ahorcado del Periodismo Blanco: quién cuenta el Real Madrid
};

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp", ".mp4": "video/mp4",
};

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (serpientes.handle(req, res, url)) return;
  if (madridista.handle(req, res, url)) return;
  if (kahootmad.handle(req, res, url)) return;
  if (kahootcronica.handle(req, res, url)) return;
  if (noticias.handle(req, res, url)) return;
  if (reparto.handle(req, res, url)) return;
  const m = url.pathname.match(/^\/api\/(guerra|seo|carrera|vuelta|liguilla2|liguilla|ahorcado|microfono|mujer|charla|moncloa|columna|torneo|vale|prensamadrid|ordena|marca|mimica|general)\/?$/);
  if (m) {
    cors(res);
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 2e6) req.destroy(); });
    req.on("end", () => {
      if (req.method === "GET") body = JSON.stringify(Object.fromEntries(url.searchParams));
      let out;
      try { out = JUEGOS[m[1]](body || "{}"); }
      catch (e) { out = JSON.stringify({ error: String((e && e.message) || e) }); }
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(out);
    });
    return;
  }
  // direcciones cortas de La gran carrera madridista (llevan siempre a la última versión)
  const corto = { "/noticia": "/noticia_alumno_v1.html", "/noticia/profesor": "/noticia_profesor_v1.html", "/carrera-madridista": "/madridista_pantalla_v10.html", "/carrera-madridista/proyector": "/madridista_pantalla_v10.html", "/carrera-madridista/equipo": "/madridista_equipo_v10.html", "/elige-parrafo": "/elige_parrafo_pantalla_v2.html", "/elige-parrafo/alumno": "/elige_parrafo_alumno_v2.html", "/reparto": "/reparto_alumno_v1.html", "/reparto/profesor": "/reparto_profesor_v1.html" };
  const cp = url.pathname.replace(/\/+$/, "").toLowerCase();
  if (corto[cp]) { res.writeHead(302, { Location: corto[cp], "Cache-Control": "no-store" }); return res.end(); }
  if (url.pathname === "/salud") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); }

  let p = decodeURIComponent(url.pathname);
  if (p === "/" || p === "") p = "/index.html";
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB) || !/\.(html|jpg|jpeg|png|svg|ico|webp|mp4)$/i.test(file)) { res.writeHead(404); return res.end("No encontrado"); }
  // vídeos: se sirven por trozos para que el navegador pueda avanzar y retroceder
  if (/\.mp4$/i.test(file)) {
    return fs.stat(file, (err, st) => {
      if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("No encontrado"); }
      const r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
      if (r) {
        const ini = r[1] ? parseInt(r[1], 10) : 0, fin = r[2] ? Math.min(parseInt(r[2], 10), st.size - 1) : st.size - 1;
        res.writeHead(206, { "Content-Type": "video/mp4", "Content-Range": "bytes " + ini + "-" + fin + "/" + st.size, "Accept-Ranges": "bytes", "Content-Length": fin - ini + 1 });
        return fs.createReadStream(file, { start: ini, end: fin }).pipe(res);
      }
      res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": st.size, "Accept-Ranges": "bytes" });
      fs.createReadStream(file).pipe(res);
    });
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("No encontrado"); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { "Content-Type": TIPOS[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=86400" });
    res.end(data);
  });
});

server.listen(PORT, () => console.log("Juegos de clase en el puerto " + PORT));
