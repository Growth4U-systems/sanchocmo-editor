import type { FullConfig } from "@playwright/test";
import { rm } from "node:fs/promises";
import { basename } from "node:path";
export default async function teardown(config: FullConfig) {
  const workspace = config.metadata.workspace as string;
  if (basename(workspace).startsWith("aieditor-playwright-")) await rm(workspace, { recursive: true, force: true });
}
