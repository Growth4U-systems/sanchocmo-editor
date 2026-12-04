import { defineConfig, devices } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workspace = mkdtempSync(join(tmpdir(), "aieditor-playwright-"));
const env = { AI_MOCK: "1", MINIMAX_MOCK: "1", USER_DATA_DIR: workspace, PORT: "3302" };
/** Isolated ports/workspace: never kill or reuse the user's running editor. */
export default defineConfig({
  testDir: "e2e", timeout: 60_000, retries: 0, workers: 1,
  metadata: { workspace }, globalTeardown: "./e2e/teardown.ts",
  use: { baseURL: "http://127.0.0.1:3300", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: [
    { command: "node --import tsx server/index.ts", url: "http://127.0.0.1:3302/api/status", timeout: 120_000, reuseExistingServer: false, env },
    { command: "node_modules/.bin/vite --config vite.editor.config.ts --host 127.0.0.1 --port 3300", url: "http://127.0.0.1:3300", timeout: 120_000, reuseExistingServer: false, env },
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } } }],
});
