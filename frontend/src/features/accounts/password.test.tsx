import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";

import {
  createEmptyAnswer,
  createProblem,
  failToConnect,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

const checkCall = "POST /password-resets/check";
const redeemCall = "POST /password-resets/redeem";

function startHubForPlayer() {
  const hub = startHub({ isLoggedIn: false });
  hub.answers[checkCall] = () => Response.json({ username: "lena" });
  hub.answers[redeemCall] = createEmptyAnswer;
  return hub;
}

async function fillIn(password: string, repeated: string) {
  fireEvent.change(await screen.findByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("Repeat password"), {
    target: { value: repeated },
  });
  fireEvent.click(getButton("Save password"));
}

test("the link leads to a new password", async () => {
  const hub = startHubForPlayer();
  openPage("/password#secret-code");
  expect(await screen.findByText(/your account lena/)).toBeInTheDocument();
  await fillIn("battery staple", "battery staple");

  expect(await screen.findByText("Your new password works")).toHaveFocus();
  expect(hub.bodies[checkCall]).toEqual({ code: "secret-code" });
  expect(hub.bodies[redeemCall]).toEqual({
    code: "secret-code",
    password: "battery staple",
  });
  expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
});

test("a typing error is noticed", async () => {
  const hub = startHubForPlayer();
  openPage("/password#secret-code");
  await fillIn("battery staple", "battery stable");
  expect(await screen.findByRole("alert")).toHaveTextContent("not the same");
  expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
    /not the same/,
  );
  expect(hub.calls).not.toContain(redeemCall);
});

test("a password that is too short can be corrected", async () => {
  const hub = startHubForPlayer();
  hub.answers[redeemCall] = () => createProblem(400, "PASSWORD_INVALID");
  openPage("/password#secret-code");
  await fillIn("short", "short");
  expect(await screen.findByRole("alert")).toHaveTextContent("at least 8");

  hub.answers[redeemCall] = createEmptyAnswer;
  await fillIn("battery staple", "battery staple");
  expect(await screen.findByText("Your new password works")).toBeVisible();
});

test("a link that no longer works is explained", async () => {
  const hub = startHubForPlayer();
  hub.answers[checkCall] = () => createProblem(404, "PASSWORD_LINK_INVALID");
  openPage("/password#secret-code");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Ask an admin for a new one",
  );
  expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
});

test("a lost connection does not lose the link", async () => {
  const hub = startHubForPlayer();
  hub.answers[redeemCall] = failToConnect;
  openPage("/password#secret-code");
  await fillIn("battery staple", "battery staple");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "cannot be reached",
  );
  await waitFor(() => expect(getButton("Save password")).toBeEnabled());
});

test("somebody who is logged in does not use it by accident", async () => {
  const hub = startHub();
  openPage("/password#secret-code");
  expect(await screen.findByText(/logged in as mia/)).toBeInTheDocument();
  expect(hub.calls).not.toContain(checkCall);
});
