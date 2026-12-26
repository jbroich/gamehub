import { request } from "node:http";

const socketPath = "/var/run/docker.sock";
/** Supported since Docker 25. */
const apiVersion = "v1.44";

export class DockerError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ContainerState {
  Running: boolean;
  ExitCode: number;
  OOMKilled: boolean;
}

export interface ContainerSpec {
  Image: string;
  Env: string[];
  Labels: Record<string, string>;
  HostConfig: Record<string, unknown>;
}

/** The few calls of the Docker Engine API that a check needs. */
export class Docker {
  async #call(
    method: string,
    path: string,
    options: { body?: unknown; signal?: AbortSignal } = {},
  ): Promise<Buffer> {
    const { body, signal } = options;
    const { status, content } = await new Promise<{
      status: number;
      content: Buffer;
    }>((resolve, reject) => {
      const call = request(
        {
          socketPath,
          method,
          path: `/${apiVersion}${path}`,
          headers: body ? { "Content-Type": "application/json" } : {},
          ...(signal ? { signal } : {}),
        },
        (response) => {
          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          response.on("error", reject);
          response.on("end", () =>
            resolve({
              status: response.statusCode ?? 0,
              content: Buffer.concat(chunks),
            }),
          );
        },
      );
      call.on("error", (error) =>
        reject(new Error(`Docker is not accessible: ${error.message}`)),
      );
      call.end(body ? JSON.stringify(body) : undefined);
    });
    if (status >= 400) {
      const text = content.toString("utf8");
      let message = text;
      try {
        message = (JSON.parse(text) as { message: string }).message;
      } catch {
        // Not every error is JSON.
      }
      throw new DockerError(status, message);
    }
    return content;
  }

  async #json<T>(method: string, path: string, body?: unknown): Promise<T> {
    const content = await this.#call(method, path, { body });
    return JSON.parse(content.toString("utf8")) as T;
  }

  async cpuCount(): Promise<number> {
    return (await this.#json<{ NCPU: number }>("GET", "/info")).NCPU;
  }

  /** The user the image runs as, or undefined if the image is missing. */
  async userOfImage(image: string): Promise<string | undefined> {
    try {
      const { Config } = await this.#json<{ Config?: { User?: string } }>(
        "GET",
        `/images/${image}/json`,
      );
      return Config?.User ?? "";
    } catch (error) {
      if (error instanceof DockerError && error.status === 404) return;
      throw error;
    }
  }

  async pull(image: string, signal: AbortSignal): Promise<void> {
    // Without a tag, Docker would download every version of the image.
    const reference = /(:[^/]+|@.+)$/.test(image) ? image : `${image}:latest`;
    const path = `/images/create?fromImage=${encodeURIComponent(reference)}`;
    const progress = await this.#call("POST", path, { signal });
    // Errors that occur during the download are part of a successful answer.
    const failed = progress
      .toString("utf8")
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as { error?: string })
      .find((line) => line.error);
    if (failed) throw new Error(failed.error);
  }

  async createInternalNetwork(
    name: string,
    labels: Record<string, string>,
  ): Promise<void> {
    const body = { Name: name, Internal: true, Labels: labels };
    await this.#call("POST", "/networks/create", { body });
  }

  async connect(
    network: string,
    container: string,
    alias: string,
  ): Promise<void> {
    const body = {
      Container: container,
      EndpointConfig: { Aliases: [alias] },
    };
    await this.#call("POST", `/networks/${network}/connect`, { body });
  }

  async disconnect(network: string, container: string): Promise<void> {
    const body = { Container: container, Force: true };
    await this.#call("POST", `/networks/${network}/disconnect`, { body });
  }

  async removeNetwork(name: string): Promise<void> {
    await this.#call("DELETE", `/networks/${name}`);
  }

  async createContainer(spec: ContainerSpec): Promise<string> {
    const path = "/containers/create";
    return (await this.#json<{ Id: string }>("POST", path, spec)).Id;
  }

  async startContainer(id: string): Promise<void> {
    await this.#call("POST", `/containers/${id}/start`);
  }

  async stateOf(id: string): Promise<ContainerState> {
    const path = `/containers/${id}/json`;
    return (await this.#json<{ State: ContainerState }>("GET", path)).State;
  }

  async addressOf(id: string, network: string): Promise<string> {
    const { NetworkSettings } = await this.#json<{
      NetworkSettings: { Networks: Record<string, { IPAddress: string }> };
    }>("GET", `/containers/${id}/json`);
    return NetworkSettings.Networks[network]?.IPAddress ?? "";
  }

  /** The last lines the container wrote. */
  async logsOf(id: string): Promise<string> {
    const path = `/containers/${id}/logs?stdout=1&stderr=1&tail=20`;
    const content = await this.#call("GET", path);
    // Docker puts a header of 8 bytes with the length in front of each part.
    const parts: string[] = [];
    for (let start = 0; start + 8 <= content.length;) {
      const end = start + 8 + content.readUInt32BE(start + 4);
      parts.push(content.toString("utf8", start + 8, end));
      start = end;
    }
    return parts.join("");
  }

  async removeContainer(id: string): Promise<void> {
    await this.#call("DELETE", `/containers/${id}?force=1&v=1`);
  }
}
