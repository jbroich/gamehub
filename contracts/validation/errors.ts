import type { ErrorObject } from "ajv";

/** For example `players[0].placement: must be >= 1`. */
export function describeError(error: ErrorObject): string {
  const path = error.instancePath
    .slice(1)
    .replace(/\/(\d+)/g, "[$1]")
    .replaceAll("/", ".");
  const field =
    error.keyword === "additionalProperties"
      ? ` '${String(error.params["additionalProperty"])}'`
      : "";
  return `${path ? `${path}: ` : ""}${error.message ?? error.keyword}${field}`;
}
