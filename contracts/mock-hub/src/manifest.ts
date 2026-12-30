import { Ajv2020 } from "ajv/dist/2020.js";
import { describeError } from "../../validation/errors.ts";
import { readJson } from "../../validation/files.ts";

export interface Manifest {
  id: string;
  name: string;
  version: string;
  image: string;
  minPlayers: number;
  maxPlayers: number;
  port: number;
  healthEndpoint: string;
  resources: { cpu: string; memory: string };
  maxSessionDurationMinutes: number;
  lateJoin?: boolean;
  achievements?: { id: string; name: string; description: string }[];
}

const validate = new Ajv2020({ allErrors: true }).compile<Manifest>(
  readJson("game-manifest/v1.schema.json"),
);

/** Throws an error that lists every problem at once. */
export function parseManifest(content: unknown): Manifest {
  if (!validate(content)) {
    const problems = (validate.errors ?? []).map(describeError);
    throw new Error(`The manifest is not valid:\n- ${problems.join("\n- ")}`);
  }
  if (content.minPlayers > content.maxPlayers) {
    throw new Error(
      "The manifest is not valid:\n- minPlayers exceeds maxPlayers",
    );
  }
  const ids = (content.achievements ?? []).map(({ id }) => id);
  if (new Set(ids).size < ids.length) {
    throw new Error(
      "The manifest is not valid:\n- achievements: two of them have the same id",
    );
  }
  return content;
}
