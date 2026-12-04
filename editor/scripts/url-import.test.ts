/**
 * Traer media por enlace: validación de destino (también al redirigir y al conectar),
 * descarga directa, límites, y la vía de yt-dlp con un yt-dlp falso. Solo red local.
 *   node --import tsx --test scripts/url-import.test.ts
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { assertPublicUrl, importFromUrl, isPrivateAddress, ImportUrlError, ytDlpHint, type Resolver } from "../server/urlImportService.js";

const VIDEO = Buffer.alloc(4096, 7);
let server: http.Server;
let port = 0;
let base = "";
let dir = "";
let fakeYtDlp = "";
const hits: string[] = [];

before(async () => {
  dir = await fsp.mkdtemp(path.join(os.tmpdir(), "aieditor-import-"));
  server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    const send = (code: number, type: string, body: string | Buffer = "") => { res.writeHead(code, { "Content-Type": type }); res.end(body); };
    switch (req.url) {
      case "/clip.mp4": case "/%zz.mp4": return send(200, "video/mp4", VIDEO);
      case "/s3/clip.mov": return send(200, "binary/octet-stream", VIDEO);
      case "/s3/sin-extension": return send(200, "application/octet-stream", VIDEO);
      case "/vacio.mp4": return send(200, "video/mp4");
      case "/sin-longitud": res.writeHead(200, { "Content-Type": "video/mp4", "Transfer-Encoding": "chunked" }); res.write(VIDEO); return void res.end(VIDEO);
      case "/salto": res.writeHead(302, { Location: "/clip.mp4" }); return void res.end();
      case "/a-fichero": res.writeHead(302, { Location: "file:///etc/passwd" }); return void res.end();
      case "/a-metadatos": res.writeHead(302, { Location: "http://169.254.169.254/latest/meta-data" }); return void res.end();
      case "/a-interno": res.writeHead(302, { Location: `http://interno.test:${port}/clip.mp4` }); return void res.end();
      case "/datos": return send(200, "application/json", "{}");
      case "/raro": return send(200, "video/x-flv", VIDEO);
      default:
        if (req.url?.startsWith("/pagina")) return send(200, "text/html; charset=utf-8", "<html></html>");
        return send(404, "text/plain", "no");
    }
  });
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  port = (server.address() as { port: number }).port;
  base = `http://127.0.0.1:${port}`;
  // yt-dlp falso: escribe el archivo de salida según la URL que recibe.
  fakeYtDlp = path.join(os.tmpdir(), `yt-dlp-falso-${process.pid}.mjs`);
  await fsp.writeFile(fakeYtDlp, `#!/usr/bin/env node
import fs from "node:fs";
const args = process.argv.slice(2);
const url = args[args.length - 1];
const out = args[args.indexOf("-o") + 1].replace("%(id)s", url.includes("sin-id") ? "" : "vid_123").replace("%(ext)s", "mp4");
if (!args.includes("default,-generic")) { console.error("ERROR: generic extractor allowed"); process.exit(2); }
if (url.includes("vieja")) { console.error("yt-dlp: error: no such option: --use-extractors"); process.exit(2); }
if (url.includes("no-soportada")) { console.error("ERROR: Unsupported URL: " + url); process.exit(1); }
if (url.includes("enorme")) { const fd = fs.openSync(out + ".part", "w"); setInterval(() => fs.writeSync(fd, Buffer.alloc(64 * 1024)), 20); }
else fs.writeFileSync(out, Buffer.alloc(2048, 1));
`);
  await fsp.chmod(fakeYtDlp, 0o755);
});

after(async () => {
  await new Promise(r => server.close(r));
  await fsp.rm(dir, { recursive: true, force: true });
  await fsp.rm(fakeYtDlp, { force: true });
});

// El servidor de prueba vive en 127.0.0.1: allowLoopback deja pasar SOLO el loopback.
const opts = (extra: Record<string, unknown> = {}) => ({ type: "video" as const, dir, maxBytes: 1024 * 1024, allowLoopback: true, ...extra });
const status = (code: number) => (err: unknown) => err instanceof ImportUrlError && err.status === code;
const resolverFor = (map: Record<string, string>): Resolver => async host => {
  if (!(host in map)) throw new Error("ENOTFOUND");
  return [{ address: map[host]!, family: map[host]!.includes(":") ? 6 : 4 }];
};

test("isPrivateAddress: red interna sí, internet no (incluidas IPv6 que esconden una IPv4)", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fd00::1", "fe80::1", "ff02::1", "::ffff:10.0.0.1", "::ffff:7f00:1", "::7f00:1", "64:ff9b::a00:1",
    "2002:7f00:1::", "2001:db8::1", "2001:0:4136::1", "no-es-ip"]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ["93.184.215.14", "8.8.8.8", "172.32.0.1", "2606:4700::1111", "2a00:1450:4003::200e", "::ffff:8.8.8.8"]) {
    assert.equal(isPrivateAddress(ip), false, ip);
  }
});

test("assertPublicUrl: rechaza protocolos raros, credenciales y destinos internos, también escritos en IPv6", async () => {
  for (const u of ["file:///etc/passwd", "ftp://example.com/a.mp4", "https://user:pass@example.com/a.mp4",
    "http://127.0.0.1:3002/api/status", "http://[::1]/", "http://[::ffff:127.0.0.1]:3002/", "http://[::127.0.0.1]/",
    "http://[::ffff:a00:1]/", "http://169.254.169.254/latest/meta-data", "http://0x7f000001/", "http://2130706433/"]) {
    await assert.rejects(assertPublicUrl(u), status(400), u);
  }
  await assert.rejects(assertPublicUrl("https://interno.test/x", { resolver: async () => [{ address: "93.184.215.14", family: 4 }, { address: "10.0.0.5", family: 4 }] }), status(400));
  const ok = await assertPublicUrl("https://publico.test/x.mp4", { resolver: resolverFor({ "publico.test": "93.184.215.14" }) });
  assert.equal(ok.hostname, "publico.test");
});

test("importFromUrl: archivo directo se guarda con su extensión y tamaño", async () => {
  const out = await importFromUrl(`${base}/clip.mp4`, opts());
  assert.equal(out.source, "direct");
  assert.equal(out.size, VIDEO.length);
  assert.match(out.filename, /^\d+_clip\.mp4$/);
  assert.deepEqual(await fsp.readFile(path.join(dir, out.filename)), VIDEO);
});

test("importFromUrl: octet-stream vale si la extensión encaja con el tipo; si no hay extensión, no", async () => {
  assert.match((await importFromUrl(`${base}/s3/clip.mov`, opts())).filename, /_clip\.mov$/);
  await assert.rejects(importFromUrl(`${base}/s3/sin-extension`, opts()), status(415));
});

test("importFromUrl: nombre con escapes rotos no tumba la petición", async () => {
  assert.match((await importFromUrl(`${base}/%zz.mp4`, opts())).filename, /^\d+_zz\.mp4$/);
});

test("importFromUrl: sigue redirecciones y revalida cada salto (protocolo, IP y nombre)", async () => {
  assert.equal((await importFromUrl(`${base}/salto`, opts())).size, VIDEO.length);
  await assert.rejects(importFromUrl(`${base}/a-fichero`, opts()), status(400));
  await assert.rejects(importFromUrl(`${base}/a-metadatos`, opts()), status(400));
  await assert.rejects(importFromUrl(`${base}/a-interno`, opts({ resolver: resolverFor({ "interno.test": "10.0.0.5" }) })), status(400));
});

test("importFromUrl: la IP se comprueba otra vez al conectar (un DNS que cambia no cuela)", async () => {
  let calls = 0;
  const rebinding: Resolver = async () => (++calls === 1 ? [{ address: "93.184.215.14", family: 4 }] : [{ address: "10.0.0.5", family: 4 }]);
  const start = hits.length;
  await assert.rejects(importFromUrl(`http://cambiante.test:${port}/clip.mp4`, opts({ resolver: rebinding })), status(400));
  assert.equal(hits.length, start, "no llegó a pedir nada");
  // Con un nombre que resuelve al loopback permitido, la conexión usa la IP comprobada.
  const out = await importFromUrl(`http://local.test:${port}/clip.mp4`, opts({ resolver: resolverFor({ "local.test": "127.0.0.1" }) }));
  assert.equal(out.size, VIDEO.length);
});

test("importFromUrl: sin la excepción de pruebas no se pide nada a la red local", async () => {
  const start = hits.length;
  await assert.rejects(importFromUrl(`${base}/clip.mp4`, opts({ allowLoopback: false })), status(400));
  assert.equal(hits.length, start);
});

test("importFromUrl: pasar del tamaño máximo da 413 y no deja el archivo a medias; vacío da 502", async () => {
  const files = async () => (await fsp.readdir(dir)).sort();
  const start = await files();
  await assert.rejects(importFromUrl(`${base}/clip.mp4`, opts({ maxBytes: 1000 })), status(413));
  await assert.rejects(importFromUrl(`${base}/sin-longitud`, opts({ maxBytes: 6000 })), status(413));
  await assert.rejects(importFromUrl(`${base}/vacio.mp4`, opts()), status(502));
  assert.deepEqual(await files(), start);
});

test("importFromUrl: tipo que no encaja da 415; error del servidor da 502", async () => {
  await assert.rejects(importFromUrl(`${base}/datos`, opts()), status(415));
  await assert.rejects(importFromUrl(`${base}/raro`, opts()), status(415));
  await assert.rejects(importFromUrl(`${base}/clip.mp4`, opts({ type: "image" })), status(415));
  await assert.rejects(importFromUrl(`${base}/no-existe`, opts()), status(502));
});

test("yt-dlp: una página se baja sin el extractor genérico y queda con el id del vídeo (o el del enlace)", async () => {
  const out = await importFromUrl(`${base}/pagina/mi-video`, opts({ ytDlpBin: fakeYtDlp }));
  assert.equal(out.source, "yt-dlp");
  assert.equal(out.size, 2048);
  assert.match(out.filename, /^\d+_vid_123\.mp4$/);
  assert.match((await importFromUrl(`${base}/pagina/sin-id`, opts({ ytDlpBin: fakeYtDlp }))).filename, /^\d+_sin-id\.mp4$/);
});

test("yt-dlp: sitio no soportado, demasiado grande o no instalado → error claro y sin restos", async () => {
  await assert.rejects(importFromUrl(`${base}/pagina/no-soportada`, opts({ ytDlpBin: fakeYtDlp })),
    (err: unknown) => status(502)(err) && /sitio de vídeo conocido/.test((err as Error).message));
  await assert.rejects(importFromUrl(`${base}/pagina/enorme`, opts({ ytDlpBin: fakeYtDlp, maxBytes: 256 * 1024 })), status(413));
  await assert.rejects(importFromUrl(`${base}/pagina/vieja`, opts({ ytDlpBin: fakeYtDlp })),
    (err: unknown) => status(501)(err) && /yt-dlp -U/.test((err as Error).message));
  await assert.rejects(importFromUrl(`${base}/pagina/x`, opts({ ytDlpBin: "yt-dlp-que-no-existe" })),
    (err: unknown) => status(501)(err) && (err as Error).message.includes(ytDlpHint().install));
  await assert.rejects(importFromUrl(`${base}/pagina/x`, opts({ ytDlpBin: fakeYtDlp, type: "image" })), status(415));
  assert.equal((await fsp.readdir(dir)).some(f => f.startsWith(".import-")), false, "no deja carpetas temporales");
});

test("yt-dlp: el aviso de instalar o actualizar trae la orden del sistema (Windows, Mac o Linux)", () => {
  const win = ytDlpHint("win32");
  assert.match(win.install, /`winget install yt-dlp\.yt-dlp`/);
  assert.match(win.install, /`scoop install yt-dlp`/);
  assert.match(win.install, /vuelve a arrancar el editor/);
  assert.match(win.upgrade, /`winget upgrade yt-dlp\.yt-dlp`/);
  assert.match(ytDlpHint("darwin").install, /`brew install yt-dlp`/);
  assert.match(ytDlpHint("darwin").upgrade, /`brew upgrade yt-dlp`/);
  assert.match(ytDlpHint("linux").install, /`pipx install yt-dlp`/);
  assert.match(ytDlpHint("linux").upgrade, /`pipx upgrade yt-dlp`/);
});
