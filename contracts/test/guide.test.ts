import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, test } from "vitest";
import { readContractFile, readJson } from "../validation/files.ts";
import {
  operations,
  requestErrors,
  responseErrors,
} from "../validation/game-api.ts";

const guide = readContractFile("GAME_CONTRACT.md");

function codeBlocks(text: string, language: string): string[] {
  const fence = new RegExp("^```" + language + "\\n([\\s\\S]*?)^```$", "gm");
  return [...text.matchAll(fence)].map((match) => match[1] ?? "");
}

interface Message {
  startLine: string;
  headers: string;
  body: unknown;
}

function parseMessage(text: string): Message {
  const [head = "", ...rest] = text.trim().split("\n\n");
  const [startLine = "", ...headers] = head.split("\n");
  const body = rest.join("\n\n");
  return {
    startLine,
    headers: headers.join("\n"),
    body:
      body && headers.some((h) => /^content-type:.*json/i.test(h))
        ? JSON.parse(body)
        : undefined,
  };
}

// Each block holds one request, optionally followed by its response.
const exchanges = codeBlocks(guide, "http")
  .map((block) => {
    const [request = "", response] = block.split(/^(?=HTTP\/1\.1 )/m);
    return {
      request: parseMessage(request),
      response: response ? parseMessage(response) : undefined,
    };
  })
  .filter(({ request }) => request.startLine.includes(" /game-api/v1/"))
  .map((exchange) => ({
    ...exchange,
    operation: exchange.request.startLine
      .replace("/game-api/v1", "")
      .replace(" HTTP/1.1", "")
      .replace(/\/rounds\/\d+$/, "/rounds/{round}"),
  }));

describe("guide for game developers", () => {
  test("shows valid manifests", () => {
    const validate = new Ajv2020().compile(
      readJson("game-manifest/v1.schema.json"),
    );
    const manifests = codeBlocks(guide, "json").map(
      (block) => JSON.parse(block) as unknown,
    );
    expect(manifests).not.toHaveLength(0);
    for (const manifest of manifests) {
      validate(manifest);
      expect(validate.errors).toBeNull();
    }
  });

  test("shows valid optional parts of the manifest", () => {
    const validate = new Ajv2020().compile(
      readJson("game-manifest/v1.schema.json"),
    );
    const parts = codeBlocks(guide, "jsonc").map(
      (block) => JSON.parse(`{${block}}`) as Record<string, unknown>,
    );
    expect(parts.flatMap((part) => Object.keys(part))).toEqual([
      "lateJoin",
      "achievements",
    ]);
    for (const part of parts) {
      validate({
        ...readJson("game-manifest/examples/quiz-battle.json"),
        ...part,
      });
      expect(validate.errors).toBeNull();
    }
  });

  test("shows every call of the Game API", () => {
    const shown = new Set(exchanges.map(({ operation }) => operation));
    expect([...shown].toSorted()).toEqual(operations.toSorted());
  });

  test.each(exchanges)(
    "$operation matches the Game API",
    ({ operation, request, response }) => {
      expect(request.headers).toMatch(/^Authorization: Bearer \S+$/m);
      expect(requestErrors(operation, request.body)).toEqual([]);
      if (response) {
        const status = response.startLine.split(" ")[1] ?? "";
        expect(responseErrors(operation, status, response.body)).toEqual([]);
      }
    },
  );

  test("gives an example for each of the nine obligations", () => {
    const obligations = guide.split(/^### (?=\d+\. )/m).slice(1);
    expect(obligations.map((text) => text.split(".")[0])).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
    ]);
    for (const obligation of obligations) {
      const [ownText = ""] = obligation.split(/^## /m);
      expect(ownText).toMatch(/^```\w+$/m);
    }
  });
});
