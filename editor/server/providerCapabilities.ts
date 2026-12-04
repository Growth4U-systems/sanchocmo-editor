import { createHash } from "node:crypto";
import type { ProviderCreds } from "./llmConfig.js";

type Evidence = { checkedAt: number; model: string; ms: number; capability: "text" };
const probes = new Map<string, Evidence>();
const signature = (creds: ProviderCreds, model: string) => createHash("sha256")
  .update(JSON.stringify([creds.provider, creds.baseUrl, creds.apiKey, model])).digest("hex");
export function recordConnectionTest(creds: ProviderCreds, model: string, ms: number) {
  if (probes.size >= 40) probes.delete(probes.keys().next().value!);
  probes.set(signature(creds, model), { checkedAt: Date.now(), model, ms, capability: "text" });
}
/** Adapter support is distinct from a successful live test of this connection. */
export function providerCapabilities(creds: ProviderCreds, model: string) {
  const local = ["codex", "claude-code"].includes(creds.provider);
  const custom = creds.provider === "custom";
  return {
    adapter: {
      text: "supported", json: "validated-locally",
      tools: local ? "plan-with-repair" : custom ? "unknown" : "native",
      vision: local ? "unsupported" : custom ? "unknown" : "supported",
      streaming: creds.provider === "claude" ? "text" : "status-only",
      cancellation: local ? "process-tree" : "request-abort",
    },
    textTest: probes.get(signature(creds, model)) ?? null,
  };
}
