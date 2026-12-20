import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
export const run = (args, opts = {}) => spawnSync("npx", ["wrangler", ...args], { encoding: "utf8", shell: process.platform === "win32", ...opts });
export const toml = () => readFileSync("wrangler.toml", "utf8");
export const tomlVar = (name) => (toml().match(new RegExp(`^${name}\\s*=\\s*"([^"]*)"`, "m")) ?? [])[1] ?? "";
export const log = { ok: (m) => console.log(`✔ ${m}`), warn: (m) => console.log(`⚠ ${m}`), err: (m) => console.error(`✖ ${m}`), info: (m) => console.log(`… ${m}`) };
