import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
  createEmptyAnswer,
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "./test/hub";

const findLoginLink = () => screen.findByRole("link", { name: "Log in" });

const loginAddress = "/oauth2/authorization/keycloak?language=en";

describe("login", () => {
  test.each([
    ["/", loginAddress],
    ["/games/quiz", `${loginAddress}&returnTo=%2Fgames%2Fquiz`],
    ["/join/ABCD2345", `${loginAddress}&returnTo=%2Fjoin%2FABCD2345`],
    ["/lobby/new", `${loginAddress}&returnTo=%2Flobby%2Fnew`],
    ["/leaderboard", `${loginAddress}&returnTo=%2Fleaderboard`],
    ["/profile", `${loginAddress}&returnTo=%2Fprofile`],
    ["/nowhere", `${loginAddress}&returnTo=%2Fnowhere`],
  ])(
    "visitors of %s get to the login and see nothing before",
    async (path, address) => {
      const hub = startHub({ isLoggedIn: false });
      const { replacePage } = openPage(path);
      expect(document.body).toHaveTextContent(/^Loading…$/);

      await waitFor(() => expect(replacePage).toHaveBeenCalledWith(address));

      // Only a way to go there if the browser does not.
      expect(document.body).toHaveTextContent(/^Log in$/);
      expect(document.querySelector("img, svg")).toBeNull();
      expect(hub.calls).toEqual(["GET /me"]);
    },
  );

  test("a failed login is explained once and does not start again", async () => {
    startHub({ isLoggedIn: false });
    const { replacePage } = openPage("/?login=failed");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The login did not work",
    );
    expect(await findLoginLink()).toHaveAttribute("href", loginAddress);
    expect(replacePage).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });

  test("logging out leads back to the login", async () => {
    startHub();
    const { replacePage } = openPage("/");
    fireEvent.click(await findButton("Log out"));
    await waitFor(() => expect(replacePage).toHaveBeenCalledWith(loginAddress));
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  test("the login service did not confirm the logout", async () => {
    const hub = startHub();
    hub.answers["POST /logout"] = () => {
      hub.profile = undefined;
      return createProblem(502, "LOGOUT_INCOMPLETE");
    };
    const { replacePage } = openPage("/");
    fireEvent.click(await findButton("Log out"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Close all windows of this browser",
    );
    expect(await findLoginLink()).toBeInTheDocument();
    // It would log the player in again.
    expect(replacePage).not.toHaveBeenCalled();
  });

  test.each(["/invitation#code", "/password#code"])(
    "%s works without a login, but does not show the hub",
    async (path) => {
      const hub = startHub({ isLoggedIn: false });
      hub.answers["POST /invitations/check"] = createEmptyAnswer;
      hub.answers["POST /password-resets/check"] = () =>
        Response.json({ username: "mia" });
      const { replacePage } = openPage(path);
      expect(await screen.findByLabelText("Repeat password")).toBeVisible();
      expect(
        within(screen.getByRole("navigation")).queryByRole("link"),
      ).toBeNull();
      expect(replacePage).not.toHaveBeenCalled();
    },
  );
});

describe("trouble while the hub is open", () => {
  test("a login that ended starts again instead of an error", async () => {
    const hub = startHub({ roles: ["PLAYER", "DEVELOPER"] });
    const { replacePage } = openPage("/");
    fireEvent.click(await screen.findByRole("link", { name: "My games" }));
    await screen.findByRole("alert");

    hub.profile = undefined;
    hub.answers["GET /developer/games"] = () =>
      createProblem(401, "UNAUTHENTICATED");
    fireEvent.click(getButton("Try again"));

    await waitFor(() =>
      expect(replacePage).toHaveBeenCalledWith(
        `${loginAddress}&returnTo=%2Fdeveloper`,
      ),
    );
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
    { roles: ["PLAYER"], accountLinks: ["My profile", "Friends"] },
    {
      roles: ["PLAYER", "DEVELOPER"],
      accountLinks: ["My profile", "Friends", "My games"],
    },
    {
      roles: ["PLAYER", "ADMIN"],
      accountLinks: ["My profile", "Friends", "Approvals", "People"],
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
    const { replacePage } = openPage("/");
    await waitFor(() =>
      expect(replacePage).toHaveBeenCalledWith(
        "/oauth2/authorization/keycloak?language=de",
      ),
    );
    expect(document.documentElement).toHaveAttribute("lang", "de");
    vi.restoreAllMocks();
  });

  test("the choice of a visitor stays on this device", async () => {
    const hub = startHub({ isLoggedIn: false });
    hub.answers["POST /invitations/check"] = createEmptyAnswer;
    openPage("/invitation#code");
    fireEvent.click(await findButton("Deutsch"));
    expect(await findButton("Konto anlegen")).toBeInTheDocument();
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
    openPage("/invitation");
    fireEvent.click(getButton("Deutsch"));
    sendProfile();
    expect(await screen.findByText(/angemeldet/)).toBeInTheDocument();
    await waitFor(() => expect(hub.profile?.language).toBe("DE"));
  });

  test("a browser that blocks storage still shows the hub", async () => {
    const storage = vi
      .spyOn(window, "localStorage", "get")
      .mockImplementation(() => {
        throw new DOMException("Blocked", "SecurityError");
      });
    startHub();
    openPage("/");
    fireEvent.click(await findButton("Deutsch"));
    expect(
      await screen.findByRole("heading", { name: "Alle Spiele" }),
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
