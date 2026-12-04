import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm, access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createCodexCliService } from "../server/codexCliService.js";

let dir: string;
let fixture: string;
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "aieditor-codex-tests-"));
  fixture = path.join(dir, "fake-codex.mjs");
  await writeFile(fixture, `
import fs from 'node:fs';
const [mode, ...args] = process.argv.slice(2);
if (args[0] === '--version') { console.log('codex-cli 0.153.4'); process.exit(0); }
if (args[1] === '--help') {
  console.log(mode === 'old' ? '--json' : '--ignore-user-config --ephemeral --output-schema --json'); process.exit(0);
}
if (args[0] === 'login') {
  console.error(mode === 'api' ? 'Logged in using an API key - SECRET' : mode === 'logout' ? 'Not logged in' : 'Logged in using ChatGPT');
  process.exit(mode === 'logout' ? 1 : 0);
}
let prompt = '';
for await (const chunk of process.stdin) prompt += chunk;
const emit = value => console.log(JSON.stringify(value));
if (mode === 'hang') { setInterval(() => {}, 1000); }
else if (mode === 'huge') console.log('x'.repeat(10000));
else if (mode === 'tool') emit({type:'item.started', item:{type:'command_execution'}});
else if (mode === 'quota') emit({type:'turn.failed',error:{message:'usage limit reached SECRET'}});
else if (mode === 'bad-event') console.log('not json');
else {
  const result = mode === 'inspect' ? JSON.stringify({args, cwd:process.cwd(), envNames:Object.keys(process.env), prompt, schema:JSON.parse(fs.readFileSync(args[args.indexOf('--output-schema')+1], 'utf8'))})
    : mode === 'plan' ? JSON.stringify({reply:'Duración ajustada',actions:[{name:'trimClip',args:{clipId:'x',durationSec:5}}]}) : mode === 'bad-json' ? 'not JSON' : mode === 'json' ? '{"actions":[],"reply":"OK"}' : 'OK';
  emit({type:'item.completed',item:{type:'agent_message',text:JSON.stringify({result})}});
  if (mode !== 'incomplete') emit({type:'turn.completed'});
  if (mode === 'exit-error') process.exitCode=1;
}
`);
});
after(async () => { await rm(dir, { recursive: true, force: true }); });

function cli(mode: string, timeoutMs = 2000, maxOutputBytes = 100_000) {
  return createCodexCliService({ command: { bin: process.execPath, prefixArgs: [fixture, mode] }, timeoutMs, maxOutputBytes });
}

test("detecta sesión ChatGPT sin ejecutar generación", async () => {
  const status = await cli("ok").detect();
  assert.equal(status.authenticated, true);
  assert.equal(status.compatible, true);
  assert.equal(status.authMethod, "chatgpt");
});

test("rechaza CLI antiguo, sesión ausente y API key sin filtrar credenciales", async () => {
  for (const mode of ["old", "logout", "api"]) {
    const service = cli(mode);
    const status = await service.detect();
    assert.equal(status.compatible && status.authenticated, false);
    assert.equal(JSON.stringify(status).includes("SECRET"), false);
    await assert.rejects(service.chat({ model: "", prompt: "OK" }));
  }
});

test("CLI inexistente produce un estado recuperable", async () => {
  const status = await createCodexCliService({ command: { bin: path.join(dir, "missing") } }).detect();
  assert.equal(status.installed, false);
});

test("envía prompt por stdin, aísla configuración, limita permisos y limpia temporales", async () => {
  const service = cli("inspect");
  const raw = await service.chat({ model: "model with spaces", prompt: 'No ejecutes $(echo test) ni `echo test`', jsonMode: true });
  const data = JSON.parse(raw) as { args: string[]; cwd: string; envNames: string[]; prompt: string; schema: { additionalProperties: boolean } };
  assert.equal(data.args[data.args.indexOf("--model") + 1], "model with spaces");
  assert.equal(data.args.at(-1), "-");
  assert.equal(data.args.some(a => a.includes("echo test")), false);
  assert.match(data.prompt, /\$\(echo test\)/);
  assert.ok(data.args.includes("--ignore-user-config"));
  assert.ok(data.args.includes('forced_login_method="chatgpt"'));
  assert.ok(data.args.includes("features.shell_tool=false"));
  assert.ok(data.args.includes("features.unified_exec=false"));
  assert.ok(data.args.includes("features.plugins=false"));
  assert.equal(data.args[data.args.indexOf("--sandbox") + 1], "read-only");
  assert.equal(data.envNames.some(k => /API_KEY|AUTH_TOKEN|OPENAI_BASE_URL/.test(k)), false);
  assert.equal(data.schema.additionalProperties, false);
  await assert.rejects(access(data.cwd));
});

test("extrae el resultado, valida el JSON interior y exige finalización correcta", async () => {
  assert.equal(await cli("ok").chat({ model: "", prompt: "OK" }), "OK");
  assert.deepEqual(JSON.parse(await cli("json").chat({ model: "", prompt: "JSON", jsonMode: true })), { actions: [], reply: "OK" });
  for (const mode of ["bad-json", "incomplete", "bad-event", "exit-error", "tool", "quota"]) {
    await assert.rejects(cli(mode).chat({ model: "", prompt: "JSON", jsonMode: true }), e => e instanceof Error && !e.message.includes("SECRET"));
  }
});

test("rechaza salida excesiva y timeout", async () => {
  await assert.rejects(cli("huge", 2000, 100).chat({ model: "", prompt: "OK" }), /tamaño/);
  await assert.rejects(cli("hang", 100).chat({ model: "", prompt: "OK" }), /tiempo de espera/);
});

test("cancelar termina la solicitud y libera el límite de concurrencia", async () => {
  const service = cli("hang");
  await service.detect();
  const controller = new AbortController();
  const pending = service.chat({ model: "", prompt: "OK", signal: controller.signal });
  const rejection = assert.rejects(pending, e => e instanceof Error && e.name === "AbortError");
  await assert.rejects(service.chat({ model: "", prompt: "OK" }), /otra solicitud/);
  setTimeout(() => controller.abort(), 150);
  await rejection;
  const next = new AbortController();
  const retried = assert.rejects(service.chat({ model: "", prompt: "OK", signal: next.signal }), e => e instanceof Error && e.name === "AbortError");
  setTimeout(() => next.abort(), 150);
  await retried;
  const alreadyAborted = AbortSignal.abort();
  await assert.rejects(service.chat({ model: "", prompt: "OK", signal: alreadyAborted }), e => e instanceof Error && e.name === "AbortError");
});


test("integra Codex en generación y plan del chat sin fallback de proveedor", async () => {
  const wrapper = path.join(dir, "codex-wrapper.mjs");
  await writeFile(wrapper, `process.argv.splice(2, 0, 'plan'); await import(${JSON.stringify(pathToFileURL(fixture).href)});`);
  process.env.USER_DATA_DIR = path.join(dir, "workspace");
  process.env.AIEDITOR_CODEX_BIN = wrapper;
  process.env.AI_MOCK = "0";
  const { writeConfig } = await import("../server/userDataService.js");
  const { resolveTaskModel, getAiModelsStatus } = await import("../server/aiModels.js");
  const { generateJson, analyzeImageWithVision } = await import("../server/aiProvider.js");
  const { agentStep, ToolsUnsupportedError } = await import("../server/agentService.js");
  const { planAgentActions } = await import("../server/directorService.js");
  const { claudeToolDefinitions, describeProject, runTimelineTool } = await import("../src/editor/actions/timelineTools.js");
  writeConfig({ anthropicKey: "test-configured-api", preferences: { aiModels: { textProvider: "codex", codexText: "test-model" } } });
  const clips = [{ id: "x", type: "text" as const, startFrame: 0, durationFrames: 30, track: 2, props: { text: "Hello" } }];
  const input = { projectState: describeProject(clips), tools: claudeToolDefinitions(), selectedClipId: "x" };
  assert.deepEqual(resolveTaskModel("chat"), { provider: "codex", model: "test-model" });
  assert.equal(resolveTaskModel("vision").provider, "codex");
  assert.equal(getAiModelsStatus().tasks.vision.ready, false);
  await assert.rejects(agentStep({ ...input, messages: [{ role: "user", content: "Acorta este clip a 5s" }] }), ToolsUnsupportedError);
  const plan = await planAgentActions({ ...input, instruction: "Acorta este clip a 5s" });
  assert.equal(plan.actions[0]?.name, "trimClip");
  const result = runTimelineTool(plan.actions[0].name, clips, plan.actions[0].args);
  assert.equal(result.clips[0].durationFrames, 150);
  assert.equal(clips[0].durationFrames, 30);
  await assert.rejects(analyzeImageWithVision("AA==", "image/png", "Describe", { task: "vision" }), /proveedor de visión/);
  // A lost installation must never redirect to the configured API or retry the CLI.
  process.env.AIEDITOR_CODEX_BIN = path.join(dir, "missing-cli");
  assert.equal(resolveTaskModel("chat").provider, "codex");
  await assert.rejects(generateJson("Plan", { task: "chat" }), /No se encontró Codex/);
});
