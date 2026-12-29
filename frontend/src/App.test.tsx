import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "./test/hub";

const findLoginLink = () => screen.findByRole("link", { name: "Log in" });

describe("login", () => {
  test("visitors can log in, in the language they see", async () => {
    startHub({ isLoggedIn: false });
    openPage("/");
    expect(await findLoginLink()).toHaveAttribute(
      "href",
      "/oauth2/authorization/keycloak?language=en",
    );
  });

  test("a failed login is explained once", async () => {
    startHub({ isLoggedIn: false });
    openPage("/?login=failed");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The login did not work",
    );
    expect(window.location.search).toBe("");
  });

  test("logging out", async () => {
    startHub();
    openPage("/");
    fireEvent.click(await findButton("Log out"));
    expect(await findLoginLink()).toBeInTheDocument();
  });

  test("the login service did not confirm the logout", async () => {
    const hub = startHub();
    hub.answers["POST /logout"] = () => {
      hub.profile = undefined;
      return createProblem(502, "LOGOUT_INCOMPLETE");
    };
    openPage("/");
    fireEvent.click(await findButton("Log out"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Close all windows of this browser",
    );
    expect(await findLoginLink()).toBeInTheDocument();
  });
});

describe("trouble while the hub is open", () => {
  test("a login that ended is offered again instead of an error", async () => {
    const hub = startHub({ roles: ["PLAYER", "DEVELOPER"] });
    openPage("/");
    fireEvent.click(await screen.findByRole("link", { name: "My games" }));
    await screen.findByRole("alert");

    hub.profile = undefined;
    hub.answers["GET /developer/games"] = () =>
      createProblem(401, "UNAUTHENTICATED");
    fireEvent.click(getButton("Try again"));

    expect(
      await screen.findByText(
        "Please log in to see this page. Accounts are by invitation only.",
      ),
    ).toBeInTheDocument();
  });

  test("a login that could not be loaded can be loaded on every page", async () => {
    const hub = startHub();
    hub.answers["GET /me"] = failToConnect;
    openPage("/");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    delete hub.answers["GET /me"];
    fireEvent.click(getButton("Try again"));
    expect(await findButton("Log out")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("navigation", () => {
  test.each([
    { roles: ["PLAYER"], accountLinks: ["My profile"] },
    {
      roles: ["PLAYER", "DEVELOPER"],
      accountLinks: ["My profile", "My games"],
    },
    {
      roles: ["PLAYER", "ADMIN"],
      accountLinks: ["My profile", "Approvals", "People"],
    },
  ] as const)(
    "$roles find $accountLinks in the menu of their account",
    async ({ roles, accountLinks }) => {
      startHub({ roles: [...roles] });
      openPage("/");
      const accountMenu = (await screen.findByLabelText("My account"))
        .parentElement as HTMLElement;
      const readLinks = (area: HTMLElement) =>
        within(area)
          .getAllByRole("link")
          .map((link) => link.textContent);
      expect(readLinks(accountMenu)).toEqual(accountLinks);
      // Everybody sees the same tabs.
      expect(readLinks(screen.getByRole("navigation"))).toEqual([
        "Games",
        "Lobby",
        "Leaderboard",
        "Achievements",
        "Workshop",
      ]);
    },
  );

  test("the menu of the account closes with Escape and outside of it", async () => {
    startHub();
    openPage("/");
    const summary = await screen.findByLabelText("My account");
    const accountMenu = summary.parentElement as HTMLDetailsElement;

    accountMenu.open = true;
    fireEvent.keyDown(getButton("Log out"), { key: "Escape" });
    expect(accountMenu.open).toBe(false);
    expect(summary).toHaveFocus();

    accountMenu.open = true;
    fireEvent.pointerDown(screen.getByRole("main"));
    expect(accountMenu.open).toBe(false);
  });

  test("a new lobby belongs to the games, not to the lobby", async () => {
    startHub();
    openPage("/lobby/new");
    expect(
      await screen.findByRole("link", { name: "Lobby" }),
    ).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Games" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("a page that needs a login offers it", async () => {
    startHub({ isLoggedIn: false });
    openPage("/profile");
    expect(
      await screen.findByText(
        "Please log in to see this page. Accounts are by invitation only.",
      ),
    ).toBeInTheDocument();
  });

  test("an address that does not exist leads back to the games", async () => {
    startHub();
    openPage("/nowhere");
    fireEvent.click(await screen.findByRole("link", { name: "To the games" }));
    expect(
      await screen.findByRole("heading", { name: "All games" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
  });
});

describe("language", () => {
  test("visitors get the language of their browser", async () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("de-AT");
    startHub({ isLoggedIn: false });
    openPage("/");
    expect(
      await screen.findByRole("link", { name: "Anmelden" }),
    ).toHaveAttribute("href", "/oauth2/authorization/keycloak?language=de");
    expect(document.documentElement).toHaveAttribute("lang", "de");
    vi.restoreAllMocks();
  });

  test("the choice of a visitor stays on this device", async () => {
    const hub = startHub({ isLoggedIn: false });
    openPage("/");
    fireEvent.click(await findButton("Deutsch"));
    expect(
      screen.getByRole("heading", { name: "Alle Spiele" }),
    ).toBeInTheDocument();
    expect(localStorage.getItem("gamehub.language")).toBe("DE");
    expect(hub.calls).not.toContain("PATCH /me");
  });

  test("the account decides once someone is logged in", async () => {
    const hub = startHub();
    if (hub.profile) hub.profile.language = "DE";
    openPage("/");
    expect(await findButton("Abmelden")).toBeInTheDocument();
  });

  test("the choice is stored in the account", async () => {
    const hub = startHub();
    openPage("/");
    await findButton("Log out");
    fireEvent.click(getButton("Deutsch"));
    expect(await findButton("Abmelden")).toBeInTheDocument();
    await waitFor(() => expect(hub.profile?.language).toBe("DE"));
  });

  test("a choice made before the login is known wins", async () => {
    const hub = startHub();
    let sendProfile = () => {};
    hub.answers["GET /me"] = () =>
      new Promise((resolve) => {
        sendProfile = () => resolve(Response.json(hub.profile));
      });
    openPage("/");
    fireEvent.click(getButton("Deutsch"));
    sendProfile();
    expect(await findButton("Abmelden")).toBeInTheDocument();
    await waitFor(() => expect(hub.profile?.language).toBe("DE"));
  });

  test("a browser that blocks storage still shows the hub", async () => {
    const storage = vi
      .spyOn(window, "localStorage", "get")
      .mockImplementation(() => {
        throw new DOMException("Blocked", "SecurityError");
      });
    startHub({ isLoggedIn: false });
    openPage("/");
    fireEvent.click(await findButton("Deutsch"));
    expect(
      screen.getByRole("heading", { name: "Alle Spiele" }),
    ).toBeInTheDocument();
    storage.mockRestore();
  });

  test("a new account takes over what the visitor saw", async () => {
    localStorage.setItem("gamehub.language", "DE");
    const hub = startHub();
    delete hub.profile?.language;
    openPage("/");
    expect(await findButton("Abmelden")).toBeInTheDocument();
    await waitFor(() => expect(hub.profile?.language).toBe("DE"));
  });
});

test("a lost connection can be tried again", async () => {
  const hub = startHub();
  hub.answers["GET /me"] = failToConnect;
  openPage("/profile");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "GameHub cannot be reached",
  );
  delete hub.answers["GET /me"];
  fireEvent.click(getButton("Try again"));
  expect(await screen.findByLabelText("Display name")).toHaveValue("mia");
});
