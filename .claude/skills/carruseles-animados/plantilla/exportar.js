// Exporta cualquier plantilla de slides (carrusel 1080x1350, presentación 1920x1080...).
// Saca un PNG por slide (estado final) y, si lo pides, un MP4 por slide y/o un PDF con todas.
//
// Uso:
//   node plantillas/exportar.js <archivo.html> [--video] [--pdf] [segundos=6] [fps=30] [solo=n]
// Ejemplos:
//   node plantillas/exportar.js proyectos/mi-carrusel/carrusel.html
//   node plantillas/exportar.js proyectos/mi-carrusel/carrusel.html --video 6 30
//   node plantillas/exportar.js proyectos/mi-charla/presentacion.html --pdf
//   node plantillas/exportar.js proyectos/mi-carrusel/carrusel.html --video 6 30 3   (solo la slide 3)
//
// Los resultados se guardan junto al HTML: png/, mp4/ y <nombre>.pdf
// Variable opcional T_PNG: segundo en el que se toma el PNG (por defecto 5.6).
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const { pathToFileURL } = require('url');

(async () => {
  const args = process.argv.slice(2);
  const html = args.find(a => a.endsWith('.html'));
  if (!html) { console.error('Indica el archivo .html. Ejemplo: node plantillas/exportar.js proyectos/x/carrusel.html'); process.exit(1); }
  const video = args.includes('--video'), pdf = args.includes('--pdf');
  const [secs = 6, fps = 30, solo] = args.filter(a => !a.startsWith('--') && !a.endsWith('.html')).map(Number);
  const file = path.resolve(html), dir = path.dirname(file), base = path.basename(file, '.html');
  fs.mkdirSync(path.join(dir, 'png'), { recursive: true });
  if (video) fs.mkdirSync(path.join(dir, 'mp4'), { recursive: true });

  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.goto(pathToFileURL(file).href);
  const { w, h } = await p.evaluate(() => { const s = document.getElementById('stage'); return { w: s.offsetWidth, h: s.offsetHeight }; });
  await p.setViewportSize({ width: w, height: h });
  await p.evaluate(() => dispatchEvent(new Event('resize')));
  await p.addStyleTag({ content: '#nav{display:none}#stage{box-shadow:none}' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(800);

  const n = await p.evaluate(() => document.querySelectorAll('.slide').length);
  const stage = await p.$('#stage');
  const en = t => p.evaluate(t => document.getAnimations().forEach(a => { a.pause(); a.currentTime = t * 1000; }), t);
  const pngs = [];
  for (let k = 0; k < n; k++) {
    if (solo && solo !== k + 1) continue;
    const nom = String(k + 1).padStart(2, '0');
    await p.evaluate(k => show(k), k); await p.waitForTimeout(150);
    await en(+process.env.T_PNG || 5.6);
    const png = path.join(dir, 'png', `slide-${nom}.png`);
    await stage.screenshot({ path: png }); pngs.push(png);
    console.log('PNG', nom);
    if (!video) continue;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-'));
    for (let i = 0; i < secs * fps; i++) { await en(i / fps); await stage.screenshot({ path: path.join(tmp, String(i).padStart(4, '0') + '.png') }); }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, '%04d.png'),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', path.join(dir, 'mp4', `slide-${nom}.mp4`)]);
    fs.rmSync(tmp, { recursive: true });
    console.log('MP4', nom);
  }
  if (pdf && pngs.length) {
    const q = await b.newPage();
    const imgs = pngs.map(f => `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`).join('');
    await q.setContent(`<style>@page{margin:0}body{margin:0}img{display:block;width:${w}px;height:${h}px;page-break-after:always}</style>${imgs}`);
    await q.pdf({ path: path.join(dir, base + '.pdf'), width: w + 'px', height: h + 'px', printBackground: true });
    console.log('PDF', base + '.pdf');
  }
  await b.close();
})();
