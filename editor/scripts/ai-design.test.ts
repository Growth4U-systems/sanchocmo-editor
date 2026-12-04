import { test } from "node:test";
import assert from "node:assert/strict";
import { CLIP_META } from "../src/registry/clipMeta";
import { validateClipProps } from "../src/registry/clipSchema";
import type { ClipType } from "../src/compositions/DynamicSequence";
import { professionalPacks } from "../src/elements/professionalCatalog";
import { bindDesign, editableFieldsSchema } from "../src/registry/editableDesign";
import { safeDesignCss, safeDesignHtml } from "../src/registry/safeDesign";
import { normalizeElementPack, parseElementPackImport, exportElementPacksPayload } from "../src/registry/elementPack";
import { runTimelineTool } from "../src/editor/actions/timelineTools";

test("todos los defaults y las 30 variantes del catálogo cumplen su contrato", () => {
  for (const [type, meta] of Object.entries(CLIP_META)) assert.doesNotThrow(() => validateClipProps(type as ClipType, meta.defaultProps), type);
  assert.equal(professionalPacks().length, 30);
  for (const p of professionalPacks()) assert.doesNotThrow(() => validateClipProps(p.clipType, p.props), p.id);
});
test("HTML activo, navegación y CSS no determinista quedan fuera del render", () => {
  const unsafe = '<script>alert(1)</script><iframe src="https://example.com"></iframe><img src="javascript:alert(1)" onerror="x()"><a href="https://example.com">Texto</a><p style="color:red;animation:pulse 1s; background:url(https://example.com)">Seguro</p>';
  const clean = safeDesignHtml(unsafe);
  assert.doesNotMatch(clean, /<script|<iframe|javascript|onerror|href=|animation|url\(/);
  assert.match(clean, /Texto/); assert.match(clean, /color:red/);
  const css = safeDesignCss('@import "evil";@keyframes x{to{opacity:0}} .box{display:flex;color:#fff;transition:all 1s;background:u\\72l(x)}');
  assert.doesNotMatch(css, /@import|@keyframes|transition|background/);
  assert.match(css, /display:flex/);
});
test("bindings escapan texto y atributos y mantienen campos tipados", () => {
  const fields = [{ key: "title", label: "Título", type: "text", value: '<img src=x onerror="evil()">' }];
  assert.equal(bindDesign('<h1>{{title}}</h1>', fields), '<h1>&lt;img src=x onerror="evil()"&gt;</h1>');
  assert.equal(editableFieldsSchema.safeParse([...fields, ...fields]).success, false);
  assert.equal(editableFieldsSchema.safeParse([{ key: "n", label: "N", type: "number", value: "3" }]).success, false);
  assert.equal(editableFieldsSchema.safeParse([{ key: "c", label: "C", type: "color", value: "red" }]).success, false);
});
test("pack legacy conserva original y v2 rechaza versiones futuras sin importar parcialmente", () => {
  const old = { name: "Antiguo", icon: "X", clipType: "freeblock", props: { html: '<h1 onclick="x()">Hola</h1>', legacy: 3 }, durationSec: 3 };
  const pack = normalizeElementPack(old)!;
  assert.equal(pack.version, 2); assert.equal(pack.props.html, old.props.html); assert.equal(pack.props.legacy, 3);
  assert.deepEqual(parseElementPackImport(exportElementPacksPayload([pack]))[0].props, old.props);
  assert.throws(() => parseElementPackImport(JSON.stringify([old, { ...old, version: 99 }])));
  assert.equal(normalizeElementPack({ ...old, durationSec: Infinity }), null);
});
test("herramientas semánticas preservan contenido y fallan atómicamente con bloqueos", () => {
  const scene = runTimelineTool("composeGraphicScene", [], { title: "Conservar", points: ["Uno", "Dos"], startSec: 0, durationSec: 6 }).clips;
  const styled = runTimelineTool("applyVisualStyle", scene, { clipIds: scene.map(c => c.id), foreground: "#ffffff", background: "#123456", motion: "soft" }).clips;
  assert.equal(styled[0].props.titulo, "Conservar"); assert.equal(styled[1].props.items, "Uno\nDos");
  const locked = [styled[0], { ...styled[1], locked: true }];
  assert.throws(() => runTimelineTool("arrangeClips", locked, { clipIds: locked.map(c => c.id), layout: "columns" }), /bloqueado/);
  assert.deepEqual(locked[0], styled[0]);
});
