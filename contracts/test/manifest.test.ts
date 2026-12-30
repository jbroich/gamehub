import { readdirSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, test } from "vitest";
import { readJson } from "../validation/files.ts";

const validate = new Ajv2020({ allErrors: true, strict: true }).compile(
  readJson("game-manifest/v1.schema.json"),
);

const examples = readdirSync(
  new URL("../game-manifest/examples", import.meta.url),
);

function quizWith(changes: Record<string, unknown>) {
  return { ...readJson("game-manifest/examples/quiz-battle.json"), ...changes };
}

function errorsOf(manifest: unknown): string[] {
  validate(manifest);
  return (validate.errors ?? []).map((e) => `${e.instancePath} ${e.keyword}`);
}

describe("manifest schema", () => {
  test.each(examples)("accepts the example %s", (file) => {
    expect(errorsOf(readJson(`game-manifest/examples/${file}`))).toEqual([]);
  });

  test.each([
    ["contract version of another major", { contractVersion: "2" }, "const"],
    ["id with capital letters", { id: "Quiz" }, "pattern"],
    ["id ending with a hyphen", { id: "quiz-" }, "pattern"],
    ["blank name", { name: "   " }, "pattern"],
    ["version without patch number", { version: "1.0" }, "pattern"],
    // An image tag cannot contain a plus sign.
    ["version with build metadata", { version: "1.0.0+5" }, "pattern"],
    ["image without registry", { image: "quiz-battle:1.0.0" }, "pattern"],
    ["image with an implied registry", { image: "dev/quiz:1" }, "pattern"],
    ["image without tag", { image: "ghcr.io/dev/quiz" }, "pattern"],
    ["image given as a URL", { image: "https://ghcr.io/d/q:1" }, "pattern"],
    ["no players", { minPlayers: 0 }, "minimum"],
    ["fraction of a player", { maxPlayers: 2.5 }, "type"],
    ["late join as text", { lateJoin: "yes" }, "type"],
    ["port as text", { port: "8080" }, "type"],
    ["port that needs root", { port: 80 }, "minimum"],
    ["port that does not exist", { port: 65536 }, "maximum"],
    ["health endpoint without slash", { healthEndpoint: "up" }, "pattern"],
    ["health endpoint on a host", { healthEndpoint: "//evil/x" }, "pattern"],
    [
      "duration above 240 minutes",
      { maxSessionDurationMinutes: 241 },
      "maximum",
    ],
  ])("rejects: %s", (_, change, keyword) => {
    expect(errorsOf(quizWith(change))).toEqual([
      `/${Object.keys(change)[0]} ${keyword}`,
    ]);
  });

  test.each([
    ["cpu in whole cores", { cpu: "1", memory: "256Mi" }, "/resources/cpu"],
    ["memory in bytes", { cpu: "250m", memory: "256" }, "/resources/memory"],
    ["no memory at all", { cpu: "250m", memory: "0Mi" }, "/resources/memory"],
  ])("rejects: %s", (_, resources, path) => {
    expect(errorsOf(quizWith({ resources }))).toEqual([`${path} pattern`]);
  });

  const achievement = {
    id: "all-correct",
    name: "Know-it-all",
    description: "Answer every question correctly",
  };

  test("accepts achievements, which are optional", () => {
    expect(errorsOf(quizWith({ achievements: [achievement] }))).toEqual([]);
    expect(errorsOf(quizWith({ achievements: [] }))).toEqual([]);
  });

  test.each([
    ["more than ten", Array(11).fill(achievement), " maxItems"],
    ["a list of IDs", ["all-correct"], "/0 type"],
    ["a blank name", [{ ...achievement, name: " " }], "/0/name pattern"],
    ["an ID with spaces", [{ ...achievement, id: "all c" }], "/0/id pattern"],
    [
      "volts of its own",
      [{ ...achievement, volts: 9000 }],
      "/0 additionalProperties",
    ],
    [
      "no description",
      [{ id: "all-correct", name: "Know-it-all" }],
      "/0 required",
    ],
  ])("rejects achievements with %s", (_, achievements, error) => {
    expect(errorsOf(quizWith({ achievements }))).toEqual([
      `/achievements${error}`,
    ]);
  });

  test("accepts late join, which is optional", () => {
    expect(errorsOf(quizWith({ lateJoin: true }))).toEqual([]);
    expect(errorsOf(quizWith({ lateJoin: false }))).toEqual([]);
  });

  test("rejects unknown fields, so typos are noticed", () => {
    expect(errorsOf(quizWith({ maxPlayer: 8 }))).toEqual([
      " additionalProperties",
    ]);
  });

  test("requires every field and reports all missing ones at once", () => {
    validate({});
    expect(validate.errors?.map((e) => e.params["missingProperty"])).toEqual([
      "contractVersion",
      "id",
      "name",
      "version",
      "image",
      "minPlayers",
      "maxPlayers",
      "port",
      "healthEndpoint",
      "resources",
      "maxSessionDurationMinutes",
    ]);
  });
});
