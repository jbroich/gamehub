import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";
import { describeError } from "./errors.ts";
import { readContractFile } from "./files.ts";

interface Content {
  content?: Record<string, { examples?: Record<string, { value: unknown }> }>;
}

interface Operation {
  requestBody?: Content;
  responses: Record<string, Content & { $ref?: string }>;
}

interface GameApi {
  paths: Record<string, Record<string, Operation>>;
  components: { responses: Record<string, Content> };
}

export const gameApi = parse(
  readContractFile("game-api/v1.openapi.yaml"),
) as GameApi;

// OpenAPI keywords around the schemas are unknown to a JSON Schema validator.
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(gameApi, "game-api");

export const operations = Object.entries(gameApi.paths).flatMap(
  ([path, methods]) =>
    Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`),
);

function pointer(...segments: string[]): string {
  return segments
    .map((s) => "/" + s.replaceAll("~", "~0").replaceAll("/", "~1"))
    .join("");
}

/** Returns nothing if the message is defined without a body. */
function validatorAt(
  location: string[],
  message: Content,
): ValidateFunction | undefined {
  const mediaType = Object.keys(message.content ?? {})[0];
  if (!mediaType) return undefined;
  const path = pointer(...location, "content", mediaType, "schema");
  return ajv.compile({ $ref: `game-api#${encodeURI(path)}` });
}

function findOperation(name: string) {
  const [method = "", path = ""] = name.split(" ");
  const operation = gameApi.paths[path]?.[method.toLowerCase()];
  if (!operation) throw new Error(`${name} is not part of the Game API`);
  return { operation, location: ["paths", path, method.toLowerCase()] };
}

function errors(
  validate: ValidateFunction | undefined,
  body: unknown,
): string[] {
  if (!validate) return body === undefined ? [] : ["unexpected body"];
  validate(body);
  return (validate.errors ?? []).map((e) => `${e.instancePath} ${e.keyword}`);
}

function requestValidator(name: string): ValidateFunction | undefined {
  const { operation, location } = findOperation(name);
  return validatorAt([...location, "requestBody"], operation.requestBody ?? {});
}

export function requestErrors(name: string, body: unknown): string[] {
  return errors(requestValidator(name), body);
}

const resultSchemas = new Map<unknown, string>([
  ["COMPLETED", "CompletedResult"],
  ["ROUNDS_COMPLETED", "RoundsCompletedResult"],
  ["ABORTED", "AbortedResult"],
]);

/** Like requestErrors, but worded for the developer of a game. */
export function describeRequestErrors(name: string, body: unknown): string[] {
  // A result matches one of two schemas. Errors of the other one only confuse.
  const outcome = (body as { outcome?: unknown } | null)?.outcome;
  const schema =
    name === "PUT /result" ? resultSchemas.get(outcome) : undefined;
  const validate = schema
    ? ajv.compile({ $ref: `game-api#/components/schemas/${schema}` })
    : requestValidator(name);
  if (!validate || validate(body)) return [];
  return [...new Set((validate.errors ?? []).map(describeError))];
}

export function responseErrors(
  name: string,
  status: string,
  body: unknown,
): string[] {
  const { operation, location } = findOperation(name);
  const response = operation.responses[status];
  if (!response) throw new Error(`${name} does not define status ${status}`);
  const shared = response.$ref?.split("/").at(-1);
  if (!shared) {
    return errors(
      validatorAt([...location, "responses", status], response),
      body,
    );
  }
  const target = gameApi.components.responses[shared] ?? {};
  return errors(validatorAt(["components", "responses", shared], target), body);
}
