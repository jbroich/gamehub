import { readFileSync } from "node:fs";

export function readContractFile(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

export function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readContractFile(path)) as Record<string, unknown>;
}
