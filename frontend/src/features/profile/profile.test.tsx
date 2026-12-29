import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";

import {
  createProblem,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

test("the display name can be changed", async () => {
  startHub();
  openPage("/profile");
  fireEvent.change(await screen.findByLabelText("Display name"), {
    target: { value: "Mia the Great" },
  });
  fireEvent.click(getButton("Save"));
  expect(await screen.findByText("Saved")).toBeInTheDocument();
  expect(screen.getByRole("banner")).toHaveTextContent("Mia the Great");
});

test("a display name that is not possible is explained", async () => {
  const hub = startHub();
  hub.answers["PATCH /me"] = () => createProblem(400, "DISPLAY_NAME_INVALID");
  openPage("/profile");
  const input = await screen.findByLabelText("Display name");
  fireEvent.change(input, { target: { value: "!!" } });
  fireEvent.click(getButton("Save"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "2 to 20 characters",
  );
  expect(input).toHaveValue("!!");
  expect(input).toHaveAccessibleDescription(/2 to 20 characters/);
});

test("the language can be changed here, too", async () => {
  const hub = startHub();
  openPage("/profile");
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "DE" },
  });
  expect(
    screen.getByRole("heading", { name: "Mein Profil" }),
  ).toBeInTheDocument();
  await waitFor(() => expect(hub.profile?.language).toBe("DE"));
});

test("the account is only deleted after a confirmation", async () => {
  const hub = startHub();
  const { leaveTo } = openPage("/profile");
  fireEvent.click(await findButton("Delete account"));
  expect(hub.calls).not.toContain("DELETE /me");

  fireEvent.click(getButton("Keep account"));
  fireEvent.click(getButton("Delete account"));
  fireEvent.click(getButton("Delete permanently"));

  await waitFor(() =>
    expect(leaveTo).toHaveBeenCalledWith(
      "/oauth2/authorization/keycloak?language=en&action=delete-account",
    ),
  );
  expect(hub.calls).toContain("DELETE /me");
});

test("holding Enter does not confirm the deletion", async () => {
  startHub();
  openPage("/profile");
  fireEvent.click(await findButton("Delete account"));
  expect(document.activeElement).toHaveTextContent("cannot be undone");
  expect(document.activeElement?.tagName).toBe("P");
});

test("an account that could not be deleted stays", async () => {
  const hub = startHub();
  hub.answers["DELETE /me"] = () => createProblem(500, "INTERNAL_ERROR");
  const { leaveTo } = openPage("/profile");
  fireEvent.click(await findButton("Delete account"));
  fireEvent.click(getButton("Delete permanently"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That did not work",
  );
  expect(leaveTo).not.toHaveBeenCalled();
});

test.each([
  ["Save", "PATCH /me"],
  ["Delete permanently", "DELETE /me"],
])("%s never affects an account from another tab", async (name, call) => {
  const hub = startHub();
  const { leaveTo } = openPage("/profile");
  fireEvent.change(await screen.findByLabelText("Display name"), {
    target: { value: "Mia the Great" },
  });
  fireEvent.click(getButton("Delete account"));

  if (hub.profile) hub.profile.displayName = "jonas";
  hub.answers[call] = () => createProblem(403, "CSRF_TOKEN_INVALID");
  fireEvent.click(getButton(name));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "login has changed",
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Display name")).toHaveValue("jonas"),
  );
  // Starts over instead of offering the same click again.
  expect(
    screen.queryByRole("button", { name: "Delete permanently" }),
  ).not.toBeInTheDocument();
  expect(leaveTo).not.toHaveBeenCalled();
});

test("a player can publish just one earned achievement", async () => {
  const hub = startHub();
  hub.answers["GET /me/showcase"] = () => Response.json({ achievements: [] });
  hub.answers["GET /me/achievements"] = () =>
    Response.json({
      achievements: [
        { achievement: "FIRST_WIN", achievedAt: "2026-01-02T10:00:00Z" },
        { achievement: "BIG_WIN" },
      ],
    });
  hub.answers["PUT /me/showcase"] = () => new Response(null, { status: 204 });
  openPage("/profile");
  fireEvent.click(await findButton("My player card"));
  fireEvent.click(await screen.findByLabelText("First win"));
  fireEvent.click(getButton("Save player card"));
  expect(await screen.findByText("Player card saved")).toBeInTheDocument();
  expect(hub.bodies["PUT /me/showcase"]).toEqual({
    shareLook: false,
    achievements: ["FIRST_WIN"],
  });
});
