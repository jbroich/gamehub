import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import type { AccountDetails } from "../../api/hub";
import {
  createEmptyAnswer,
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

const accountsCall = "GET /admin/accounts";
const changeCall = "PUT /admin/accounts/jonas/role";

const admin: AccountDetails = {
  username: "zoe",
  displayName: "Zoe",
  role: "ADMIN",
  enabled: true,
  you: true,
};
const jonas: AccountDetails = {
  username: "jonas",
  displayName: "Jonas the Great",
  role: "PLAYER",
  enabled: true,
  you: false,
};

function startHubWith(...accounts: AccountDetails[]) {
  const hub = startHub({ roles: ["PLAYER", "ADMIN"] });
  hub.answers["GET /admin/invitations"] = () => Response.json([]);
  function show(...newAccounts: AccountDetails[]) {
    hub.answers[accountsCall] = () => Response.json(newAccounts);
  }
  show(...accounts);
  return Object.assign(hub, { show });
}

const findRow = (username: RegExp) =>
  screen.findByRole("row", { name: username });

describe("accounts", () => {
  test("show who may do what", async () => {
    startHubWith(admin, jonas, {
      username: "tom",
      role: "DEVELOPER",
      enabled: false,
      you: false,
    });
    openPage("/people");

    expect(await findRow(/^jonas/)).toHaveTextContent(
      "jonasJonas the GreatPlayerChange role",
    );
    expect(await findRow(/^tom/)).toHaveTextContent(
      "tomNever logged inDeveloper Disabled",
    );
  });

  test("nobody changes their own role", async () => {
    startHubWith(admin, jonas);
    openPage("/people");
    const ownRow = await findRow(/^zoe \(you\)/);
    expect(ownRow).toHaveTextContent("Only another admin can change your role");
    expect(within(ownRow).queryByRole("button")).not.toBeInTheDocument();
  });

  test("a new role is saved", async () => {
    const hub = startHubWith(admin, jonas);
    hub.answers[changeCall] = () => {
      hub.show(admin, { ...jonas, role: "DEVELOPER" });
      return createEmptyAnswer();
    };
    openPage("/people");
    fireEvent.click(await findButton("Change role: jonas"));
    const question = screen.getByRole("group", { name: "New role for jonas" });
    expect(within(question).getByLabelText(/^Player/)).toBeChecked();
    expect(within(question).getByLabelText(/^Player/)).toHaveFocus();
    expect(getButton("Save")).toBeDisabled();

    fireEvent.click(within(question).getByLabelText(/^Developer/));
    fireEvent.click(getButton("Save"));

    expect(
      await screen.findByText(/^jonas is now: Developer/),
    ).toBeInTheDocument();
    expect(hub.bodies[changeCall]).toEqual({ role: "DEVELOPER" });
    expect(await findRow(/^jonas/)).toHaveTextContent("Developer");
    expect(
      screen.queryByRole("group", { name: "New role for jonas" }),
    ).not.toBeInTheDocument();
  });

  test("a change can be cancelled", async () => {
    const hub = startHubWith(admin, jonas);
    openPage("/people");
    fireEvent.click(await findButton("Change role: jonas"));
    fireEvent.click(getButton("Cancel"));
    expect(
      screen.queryByRole("group", { name: "New role for jonas" }),
    ).not.toBeInTheDocument();
    expect(hub.calls).not.toContain(changeCall);
  });

  test("a change that did not work can be tried again", async () => {
    const hub = startHubWith(admin, jonas);
    hub.answers[changeCall] = failToConnect;
    openPage("/people");
    fireEvent.click(await findButton("Change role: jonas"));
    fireEvent.click(
      within(
        screen.getByRole("group", { name: "New role for jonas" }),
      ).getByLabelText(/^Admin/),
    );
    fireEvent.click(getButton("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    await waitFor(() => expect(getButton("Save")).toBeEnabled());
  });

  test("an account that was deleted in the meantime disappears", async () => {
    const hub = startHubWith(admin, jonas);
    hub.answers[changeCall] = () => {
      hub.show(admin);
      return createProblem(404, "ACCOUNT_NOT_FOUND");
    };
    openPage("/people");
    fireEvent.click(await findButton("Change role: jonas"));
    fireEvent.click(
      within(
        screen.getByRole("group", { name: "New role for jonas" }),
      ).getByLabelText(/^Admin/),
    );
    fireEvent.click(getButton("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account no longer exists",
    );
    expect(
      screen.queryByRole("button", { name: "Change role: jonas" }),
    ).not.toBeInTheDocument();
  });

  test("an admin gets a link for a new password", async () => {
    const hub = startHubWith(admin, jonas);
    hub.answers["POST /admin/accounts/jonas/password-reset"] = () =>
      Response.json(
        { code: "secret-code", expiresAt: "2026-12-28T12:00:00Z" },
        { status: 201 },
      );
    openPage("/people");
    fireEvent.click(await findButton("Reset password: jonas"));

    expect(
      await screen.findByLabelText("Link for a new password of jonas"),
    ).toHaveValue("http://localhost:3000/password#secret-code");
    expect(
      screen.getByText("The link for jonas is below in the list."),
    ).toHaveFocus();

    // Nobody should send a link to the wrong person.
    fireEvent.click(getButton("Change role: jonas"));
    expect(
      screen.queryByLabelText("Link for a new password of jonas"),
    ).not.toBeInTheDocument();
  });

  test("a lost connection can be tried again", async () => {
    const hub = startHubWith(admin, jonas);
    hub.answers[accountsCall] = failToConnect;
    openPage("/people");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    hub.show(admin, jonas);
    fireEvent.click(getButton("Try again"));
    expect(await findRow(/^jonas/)).toBeInTheDocument();
  });
});
