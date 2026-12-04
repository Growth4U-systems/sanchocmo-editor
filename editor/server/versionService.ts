import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { ROOT } from "./config.js";

export type AppVersion = {
  name: string;
  version: string;
  commit: string | null;
  branch: string | null;
};

function gitInfo(cwd: string): { commit: string | null; branch: string | null } {
  try {
    const commit = execSync("git rev-parse --short HEAD", {
      cwd,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "ignore"],
    }).trim();
    const branch = execSync("git rev-parse --abbrev-ref HEAD", {
      cwd,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "ignore"],
    }).trim();
    return { commit: commit || null, branch: branch || null };
  } catch {
    return { commit: null, branch: null };
  }
}

export function getAppVersion(): AppVersion {
  const pkgPath = path.join(ROOT, "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as { name?: string; version?: string };
  const { commit, branch } = gitInfo(ROOT);

  return {
    name: pkg.name ?? "aieditor",
    version: pkg.version ?? "0.0.0",
    commit,
    branch,
  };
}
