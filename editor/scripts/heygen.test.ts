/**
 * HeyGen: cuerpo de la petición y mensajes de error (sin red).
 *   node --import tsx --test scripts/heygen.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHeygenVideoBody, formatHeygenError, HEYGEN_SCRIPT_MAX } from "../server/heygenService.js";

const base = { script: "Hola, soy un avatar.", avatarId: "lk_1", voiceId: "v_1" };

test("buildHeygenVideoBody: mínimo válido usa la API v3 de tipo avatar en 16:9", () => {
  assert.deepEqual(buildHeygenVideoBody(base), {
    type: "avatar",
    avatar_id: "lk_1",
    script: "Hola, soy un avatar.",
    voice_id: "v_1",
    aspect_ratio: "16:9",
    title: "Hola, soy un avatar.",
  });
});

test("buildHeygenVideoBody: opciones válidas se envían; las inválidas se descartan en vez de romper la petición", () => {
  const body = buildHeygenVideoBody({
    ...base, aspectRatio: "9:16", resolution: "1080p", speed: 1.234, engine: "avatar_iv", backgroundColor: "#00B140",
  });
  assert.equal(body.aspect_ratio, "9:16");
  assert.equal(body.resolution, "1080p");
  assert.deepEqual(body.voice_settings, { speed: 1.23 });
  assert.deepEqual(body.engine, { type: "avatar_iv" });
  assert.deepEqual(body.background, { type: "color", value: "#00B140" });

  const loose = buildHeygenVideoBody({
    ...base, aspectRatio: "21:9", resolution: "8k", speed: 1, engine: "otro", backgroundColor: "verde",
  });
  assert.equal(loose.aspect_ratio, "16:9");
  for (const k of ["resolution", "voice_settings", "engine", "background"]) assert.ok(!(k in loose), k);
});

test("buildHeygenVideoBody: la velocidad se acota al rango de HeyGen (0.5–1.5)", () => {
  assert.deepEqual(buildHeygenVideoBody({ ...base, speed: 3 }).voice_settings, { speed: 1.5 });
  assert.deepEqual(buildHeygenVideoBody({ ...base, speed: 0.1 }).voice_settings, { speed: 0.5 });
});

test("buildHeygenVideoBody: falta guion, avatar o voz → error para el usuario antes de gastar créditos", () => {
  assert.throws(() => buildHeygenVideoBody({ ...base, script: "   " }), /guion/);
  assert.throws(() => buildHeygenVideoBody({ ...base, avatarId: "" }), /avatar/);
  assert.throws(() => buildHeygenVideoBody({ ...base, voiceId: "" }), /voz/);
  assert.throws(() => buildHeygenVideoBody({ ...base, script: "a".repeat(HEYGEN_SCRIPT_MAX + 1) }), /demasiado largo/);
});

test("buildHeygenVideoBody: el título se recorta a 80 caracteres", () => {
  const body = buildHeygenVideoBody({ ...base, script: "palabra ".repeat(40) });
  assert.equal(String(body.title).length, 80);
});

test("formatHeygenError: key rechazada, saldo, límite y avatar no usable tienen mensaje propio", () => {
  assert.match(formatHeygenError(401, "unauthorized"), /rechazó la API key/);
  assert.match(formatHeygenError(402, undefined, "Insufficient credit"), /saldo/);
  assert.match(formatHeygenError(429, "rate_limit_exceeded"), /limitando/);
  assert.match(formatHeygenError(400, "avatar_not_usable", "x"), /no se puede usar/);
  assert.match(formatHeygenError(400, "invalid_parameter", "voice_id is required"), /voice_id is required/);
  assert.match(formatHeygenError(500), /\(500\)/);
});
