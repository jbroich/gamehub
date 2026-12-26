// Smallest game that fulfills the contract: everyone joins, then the host ends
// it. MISTAKE makes it break one rule, so that the check can prove itself.
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const { PORT, GAMEHUB_API_URL, GAMEHUB_INSTANCE_TOKEN, MISTAKE } = process.env;

async function hub(method, path, body) {
  const response = await fetch(GAMEHUB_API_URL + path, {
    method,
    headers: {
      Authorization: `Bearer ${GAMEHUB_INSTANCE_TOKEN}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

async function submitResult(result) {
  for (let delay = 1000; ; delay = Math.min(delay * 2, 30_000)) {
    const status = await hub("PUT", "/result", result).then(
      (answer) => answer.status,
      () => undefined,
    );
    if (status !== undefined && status < 500 && status !== 429) return;
    if (MISTAKE === "gives-up") return;
    await sleep(delay);
  }
}

async function heartbeat() {
  await hub("POST", "/heartbeat").catch(() => {});
}

if (MISTAKE === "crash") throw new Error("This game does not even start");

// Proves the restrictions of the container from the inside.
writeFileSync("/tmp/state", "writable");
for (const forbidden of [
  () => writeFileSync("/app/state", "read-only"),
  () => fetch("https://example.com", { signal: AbortSignal.timeout(3000) }),
]) {
  const worked = await Promise.resolve()
    .then(forbidden)
    .then(
      () => true,
      () => false,
    );
  if (worked) throw new Error("The container is not restricted");
}

const session = (await hub("GET", "/session")).body;
if (MISTAKE !== "no-heartbeat") {
  await heartbeat();
  setInterval(heartbeat, 15_000);
}

async function readBody(request) {
  let text = "";
  for await (const chunk of request) text += chunk;
  return JSON.parse(text);
}

// Takes the code out of the address bar, as the guide shows.
const page = `<!doctype html>
<title>Smallest game</title>
<h1>Joining…</h1>
<button>End the game</button>
<script type="module">
  const ticket = new URLSearchParams(location.hash.slice(1)).get("gamehub_ticket");
  history.replaceState(null, "", location.pathname);
  document.querySelector("button").onclick = () => fetch("/end", { method: "POST" });
  if (ticket) {
    const response = await fetch("/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket }),
    });
    document.querySelector("h1").textContent = "Hello " + (await response.text());
  }
</script>`;

createServer(async (request, response) => {
  const answer = (status, text = "") => response.writeHead(status).end(text);
  switch (`${request.method} ${request.url}`) {
    case "GET /health":
      return answer(MISTAKE === "never-ready" ? 503 : 200);
    case "GET /":
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return answer(200, page);
    case "POST /join": {
      const { ticket } = await readBody(request);
      if (MISTAKE === "ignores-code") return answer(204);
      const player = await hub("POST", "/tickets/redeem", { ticket });
      return answer(player.status, player.body.displayName);
    }
    case "POST /end": {
      const players = session.players.map(({ playerId }, i) => ({
        playerId,
        placement: i + 1,
      }));
      if (MISTAKE === "forgets-player") players.pop();
      void submitResult({ outcome: "COMPLETED", players });
      return answer(202);
    }
    default:
      return answer(404);
  }
}).listen(PORT);
