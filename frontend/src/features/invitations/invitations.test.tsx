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
} from "../../test/hub";

const checkCall = "POST /invitations/check";
const redeemCall = "POST /invitations/redeem";

describe("for admins", () => {
  const invitation = {
    id: "11111111-1111-1111-1111-111111111111",
    createdAt: "2026-12-27T12:00:00Z",
    expiresAt: "2027-01-03T12:00:00Z",
    role: "PLAYER",
    maxUses: 1,
    useCount: 0,
  };

  function startHubWithInvitations() {
    const hub = startHub({ roles: ["PLAYER", "ADMIN"] });
    const open = [invitation];
    hub.answers["GET /admin/invitations"] = () => Response.json(open);
    hub.answers["GET /admin/accounts"] = () => Response.json([]);
    hub.answers["POST /admin/invitations"] = () => {
      const created = {
        ...invitation,
        id: "22222222-2222-2222-2222-222222222222",
      };
      open.push(created);
      return Response.json(
        { invitation: created, code: "secret-code" },
        { status: 201 },
      );
    };
    hub.answers[`DELETE /admin/invitations/${invitation.id}`] = () => {
      open.shift();
      return createEmptyAnswer();
    };
    return hub;
  }

  const findRows = async () =>
    within(
      await screen.findByRole("region", { name: "Open invitations" }),
    ).getAllByRole("row").length - 1;

  test("a new invitation shows its link", async () => {
    startHubWithInvitations();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    openPage("/");
    fireEvent.click(await screen.findByRole("link", { name: "People" }));
    fireEvent.click(await findButton("Create invitation"));

    const link = "http://localhost:3000/invitation#secret-code";
    expect(
      await screen.findByLabelText("Link for the new invitation"),
    ).toHaveValue(link);
    expect(await findRows()).toBe(2);

    fireEvent.click(getButton("Copy"));
    expect(
      await screen.findByText("The link has been copied."),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(link);
  });

  test("a player is invited unless somebody chooses another role", async () => {
    const hub = startHubWithInvitations();
    const createCall = "POST /admin/invitations";
    openPage("/people");
    fireEvent.click(await findButton("Create invitation"));
    await screen.findByLabelText("Link for the new invitation");
    expect(hub.bodies[createCall]).toEqual({
      role: "PLAYER",
      forGroup: false,
    });

    fireEvent.click(screen.getByLabelText(/^Developer/));
    fireEvent.click(await findButton("Create invitation"));
    await waitFor(() =>
      expect(hub.bodies[createCall]).toEqual({
        role: "DEVELOPER",
        forGroup: false,
      }),
    );
  });

  test("inviting an admin comes with a warning", async () => {
    const hub = startHubWithInvitations();
    openPage("/people");
    await findButton("Create invitation");
    expect(screen.queryByText(/gets all rights/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/^Admin/));
    expect(screen.getByText(/gets all rights/)).toBeInTheDocument();
    fireEvent.click(getButton("Create invitation"));

    await screen.findByLabelText("Link for the new invitation");
    expect(hub.bodies["POST /admin/invitations"]).toEqual({
      role: "ADMIN",
      forGroup: false,
    });
    // The next invitation is for a player again.
    expect(screen.getByLabelText(/^Player/)).toBeChecked();
  });

  test("a group gets one link, but no admins", async () => {
    const hub = startHubWithInvitations();
    openPage("/people");
    await findButton("Create invitation");
    fireEvent.click(screen.getByLabelText(/^Admin/));

    fireEvent.click(screen.getByLabelText(/^A group/));
    expect(screen.queryByLabelText(/^Admin/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Player/)).toBeChecked();
    fireEvent.click(getButton("Create invitation"));

    await screen.findByLabelText("Link for the new invitation");
    expect(hub.bodies["POST /admin/invitations"]).toEqual({
      role: "PLAYER",
      forGroup: true,
    });
  });

  test("shows how many of a group have joined", async () => {
    const hub = startHubWithInvitations();
    hub.answers["GET /admin/invitations"] = () =>
      Response.json([{ ...invitation, maxUses: 20, useCount: 3 }]);
    openPage("/people");
    expect(
      await screen.findByText("Group, 3 of 20 joined"),
    ).toBeInTheDocument();
  });

  test("an invitation can be revoked", async () => {
    startHubWithInvitations();
    openPage("/people");
    fireEvent.click(await screen.findByRole("button", { name: /^Revoke Dec/ }));
    expect(
      await screen.findByText(/The invitation is revoked/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("There are no open invitations."),
    ).toBeInTheDocument();
  });

  test("an invitation that was used in the meantime disappears", async () => {
    const hub = startHubWithInvitations();
    hub.answers[`DELETE /admin/invitations/${invitation.id}`] = () => {
      hub.answers["GET /admin/invitations"] = () => Response.json([]);
      return createProblem(404, "INVITATION_NOT_FOUND");
    };
    openPage("/people");
    fireEvent.click(await screen.findByRole("button", { name: /^Revoke Dec/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Maybe somebody has just created an account",
    );
    expect(
      screen.getByText("There are no open invitations."),
    ).toBeInTheDocument();
  });

  test("players do not see the page", async () => {
    startHub();
    openPage("/people");
    expect(
      await screen.findByText("You are not allowed to see this page."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "People" }),
    ).not.toBeInTheDocument();
  });
});

describe("for the person who was invited", () => {
  function startHubForGuest() {
    const hub = startHub({ isLoggedIn: false });
    hub.answers[checkCall] = createEmptyAnswer;
    hub.answers[redeemCall] = createEmptyAnswer;
    return hub;
  }

  async function fillIn(username: string, password: string, repeated: string) {
    const enter = (label: string, text: string) =>
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: text },
      });
    await screen.findByLabelText("Username");
    enter("Username", username);
    enter("Password", password);
    enter("Repeat password", repeated);
    fireEvent.click(getButton("Create account"));
  }

  test("the link leads to an account", async () => {
    const hub = startHubForGuest();
    openPage("/invitation#secret-code");
    await fillIn("lena", "correct horse", "correct horse");

    expect(
      await screen.findByText("Now log in with the username lena."),
    ).toBeInTheDocument();
    expect(hub.bodies[checkCall]).toEqual({ code: "secret-code" });
    expect(hub.bodies[redeemCall]).toEqual({
      code: "secret-code",
      username: "lena",
      password: "correct horse",
    });
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  test("a typing error in the password is noticed", async () => {
    const hub = startHubForGuest();
    openPage("/invitation#secret-code");
    await fillIn("lena", "correct horse", "correct hose");

    expect(await screen.findByRole("alert")).toHaveTextContent("not the same");
    expect(hub.calls).not.toContain(redeemCall);
  });

  test("a username that is taken can be corrected", async () => {
    const hub = startHubForGuest();
    hub.answers[redeemCall] = () => createProblem(409, "USERNAME_TAKEN");
    openPage("/invitation#secret-code");
    await fillIn("mia", "correct horse", "correct horse");

    expect(await screen.findByRole("alert")).toHaveTextContent("already has");
    const username = screen.getByLabelText("Username");
    expect(username).toHaveAccessibleDescription(/already has/);
    expect(username).toHaveValue("mia");

    hub.answers[redeemCall] = createEmptyAnswer;
    fireEvent.change(username, { target: { value: "mia2" } });
    fireEvent.click(getButton("Create account"));
    expect(await screen.findByText(/username mia2/)).toBeInTheDocument();
  });

  test("an invitation that is no longer valid is explained", async () => {
    const hub = startHubForGuest();
    hub.answers[checkCall] = () => createProblem(404, "INVITATION_INVALID");
    openPage("/invitation#secret-code");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ask for a new one",
    );
    expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
  });

  test("a lost connection does not lose the invitation", async () => {
    const hub = startHubForGuest();
    hub.answers[redeemCall] = failToConnect;
    openPage("/invitation#secret-code");
    await fillIn("lena", "correct horse", "correct horse");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    await waitFor(() => expect(getButton("Create account")).toBeEnabled());
  });

  test("somebody with an account cannot use it by accident", async () => {
    const hub = startHub();
    openPage("/invitation#secret-code");
    expect(
      await screen.findByText(/already logged in as mia/),
    ).toBeInTheDocument();
    expect(hub.calls).not.toContain(checkCall);
  });
});
