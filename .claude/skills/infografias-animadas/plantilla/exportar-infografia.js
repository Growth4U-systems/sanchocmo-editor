// Exporta una infografía animada (una sola página) a MP4 y GIF.
// La página debe tener un #stage con su tamaño, window.TOTAL (segundos) y window.seek(t).
// Uso: node plantillas/infografia/exportar-infografia.js <archivo.html> [fps=30] [ancho=1080]
// Resultado junto al HTML: <nombre>.mp4 y <nombre>.gif (GIF a 15 fps, más ligero)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const { pathToFileURL } = require('url');
(async () => {
  const file = path.resolve(process.argv[2] || ''), fps = +(process.argv[3] || 30), ancho = +(process.argv[4] || 1080);
  if (!file.endsWith('.html')) { console.error('Indica el archivo .html'); process.exit(1); }
  const b = await chromium.launch();
  let p = await b.newPage();
  await p.goto(pathToFileURL(file).href);
  const { w, h, T } = await p.evaluate(() => { const s = document.getElementById('stage'); return { w: s.offsetWidth, h: s.offsetHeight, T: window.TOTAL || 10 }; });
  await p.close();
  p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: ancho / w });
  await p.goto(pathToFileURL(file).href);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'info-')), n = Math.round(T * fps);
  for (let i = 0; i < n; i++) { await p.evaluate(t => seek(t), i / fps); await p.screenshot({ path: path.join(tmp, `f${String(i).padStart(4, '0')}.png`) }); }
  await b.close();
  const out = file.replace(/\.html$/, ''), inp = ['-framerate', String(fps), '-i', path.join(tmp, 'f%04d.png')];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inp, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', out + '.mp4']);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inp, '-vf', 'fps=15,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a', out + '.gif']);
  fs.rmSync(tmp, { recursive: true });
  console.log('OK', out + '.mp4', out + '.gif');
})();
