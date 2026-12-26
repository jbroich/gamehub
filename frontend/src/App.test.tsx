import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { App } from "./App";

/** Answers like the hub. Each test decides what happens to a call. */
const hub = {
  displayName: "mia" as string | undefined,
  calls: [] as string[],
  answers: {} as Record<string, () => Response>,
};

function createProblem(status: number, code: string): Response {
  return Response.json({ title: code, status, code }, { status });
}

const createEmptyAnswer = () => new Response(null, { status: 204 });

beforeEach(() => {
  hub.displayName = "mia";
  hub.calls = [];
  hub.answers = {};
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("fetch", (path: string, init?: RequestInit) => {
    const call = `${init?.method ?? "GET"} ${path}`;
    const headers = new Headers(init?.headers);
    hub.calls.push(call);
    const answer = hub.answers[call];
    if (answer) return Promise.resolve().then(answer);
    if (call !== "GET /api/v1/me") {
      if (headers.get("X-CSRF-TOKEN") !== "csrf-1") {
        return Promise.resolve(createProblem(403, "CSRF_TOKEN_INVALID"));
      }
      if (typeof init?.body === "string") {
        const change = JSON.parse(init.body) as { displayName: string };
        hub.displayName = change.displayName;
      } else {
        hub.displayName = undefined;
      }
      return Promise.resolve(createEmptyAnswer());
    }
    return Promise.resolve(
      hub.displayName === undefined
        ? createProblem(401, "UNAUTHENTICATED")
        : Response.json({
            displayName: hub.displayName,
            roles: ["PLAYER"],
            csrf: { headerName: "X-CSRF-TOKEN", token: "csrf-1" },
          }),
    );
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const getButton = (name: string) => screen.getByRole("button", { name });

test("shows the platform name as the main heading", async () => {
  render(<App />);
  expect(
    screen.getByRole("heading", { level: 1, name: "GameHub" }),
  ).toBeInTheDocument();
  await screen.findByText("mia");
});

test("offers the login to visitors", async () => {
  hub.displayName = undefined;
  render(<App />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading");
  expect(
    await screen.findByRole("link", { name: "Log in or register" }),
  ).toHaveAttribute("href", "/oauth2/authorization/keycloak");
  expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();
});

test("explains a failed login once", async () => {
  hub.displayName = undefined;
  window.history.replaceState(null, "", "/?login=failed");
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The login did not work",
  );
  expect(window.location.search).toBe("");
});

test("a lost connection can be tried again", async () => {
  hub.answers["GET /api/v1/me"] = () => {
    throw new TypeError("Failed to fetch");
  };
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "GameHub cannot be reached",
  );
  hub.answers = {};
  fireEvent.click(getButton("Try again"));
  expect(await screen.findByText("mia")).toBeInTheDocument();
});

test("changes the display name", async () => {
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Display name"), {
    target: { value: "Mia the Great" },
  });
  fireEvent.click(getButton("Save"));
  expect(await screen.findByText("Saved")).toBeInTheDocument();
  expect(screen.getByRole("banner")).toHaveTextContent("Mia the Great");
});

test("explains why a display name is not possible", async () => {
  hub.answers["PATCH /api/v1/me"] = () =>
    createProblem(400, "DISPLAY_NAME_INVALID");
  render(<App />);
  const input = await screen.findByLabelText("Display name");
  fireEvent.change(input, { target: { value: "!!" } });
  fireEvent.click(getButton("Save"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "2 to 20 characters",
  );
  expect(input).toHaveValue("!!");
  expect(input).toHaveAccessibleDescription(/2 to 20 characters/);
});

test("logs out", async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Log out" }));
  expect(
    await screen.findByRole("link", { name: "Log in or register" }),
  ).toBeInTheDocument();
});

test("warns if the login service did not confirm the logout", async () => {
  hub.answers["POST /api/v1/logout"] = () => {
    hub.displayName = undefined;
    return createProblem(502, "LOGOUT_INCOMPLETE");
  };
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Log out" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Close all windows of this browser",
  );
  expect(
    screen.getByRole("link", { name: "Log in or register" }),
  ).toBeInTheDocument();
});

test("a login that ended in the meantime leads back to the start", async () => {
  render(<App />);
  await screen.findByLabelText("Display name");
  hub.displayName = undefined;
  hub.answers["PATCH /api/v1/me"] = () => createProblem(401, "UNAUTHENTICATED");
  fireEvent.click(getButton("Save"));
  expect(
    await screen.findByRole("link", { name: "Log in or register" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("login has changed");
});

test.each([
  ["Save", "PATCH /api/v1/me"],
  ["Delete permanently", "DELETE /api/v1/me"],
])("%s never affects an account from another tab", async (name, call) => {
  const leaveTo = vi.fn();
  render(<App leaveTo={leaveTo} />);
  fireEvent.change(await screen.findByLabelText("Display name"), {
    target: { value: "Mia the Great" },
  });
  fireEvent.click(getButton("Delete account"));

  hub.displayName = "jonas";
  hub.answers[call] = () => createProblem(403, "CSRF_TOKEN_INVALID");
  fireEvent.click(getButton(name));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "login has changed",
  );
  await vi.waitFor(() =>
    expect(screen.getByLabelText("Display name")).toHaveValue("jonas"),
  );
  // Starts over instead of offering the same click again.
  expect(
    screen.queryByRole("button", { name: "Delete permanently" }),
  ).not.toBeInTheDocument();
  expect(leaveTo).not.toHaveBeenCalled();
});

test("holding Enter does not confirm the deletion", async () => {
  render(<App />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Delete account" }),
  );
  expect(document.activeElement).toHaveTextContent("cannot be undone");
  expect(document.activeElement?.tagName).toBe("P");
});

test("deletes the account only after a confirmation", async () => {
  const leaveTo = vi.fn();
  render(<App leaveTo={leaveTo} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Delete account" }),
  );
  expect(hub.calls).toEqual(["GET /api/v1/me"]);

  fireEvent.click(getButton("Keep account"));
  fireEvent.click(getButton("Delete account"));
  fireEvent.click(getButton("Delete permanently"));

  await vi.waitFor(() =>
    expect(leaveTo).toHaveBeenCalledWith(
      "/oauth2/authorization/keycloak?action=delete-account",
    ),
  );
  expect(hub.calls).toContain("DELETE /api/v1/me");
});

test("an account that could not be deleted stays", async () => {
  hub.answers["DELETE /api/v1/me"] = () => createProblem(500, "INTERNAL_ERROR");
  const leaveTo = vi.fn();
  render(<App leaveTo={leaveTo} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Delete account" }),
  );
  fireEvent.click(getButton("Delete permanently"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Your account was not deleted",
  );
  expect(leaveTo).not.toHaveBeenCalled();
});
