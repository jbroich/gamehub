import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";

import type { Shop, ShopItemDetails } from "../../api/hub";
import {
  createEmptyAnswer,
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

const shopCall = "GET /me/shop";
const lookCall = "PUT /me/look";
const buyCall = "PUT /me/look?buyMissing=true";

const pirate: ShopItemDetails = {
  item: "PICTURE_PIRATE",
  kind: "PICTURE",
  price: 300,
  owned: false,
};
const king: ShopItemDetails = {
  item: "PICTURE_KING",
  kind: "PICTURE",
  price: 800,
  owned: false,
};
const golden: ShopItemDetails = {
  item: "PICTURE_GOLDEN",
  kind: "PICTURE",
  achievement: "HUNDRED_SESSIONS",
  owned: false,
};
const neon: ShopItemDetails = {
  item: "FRAME_NEON",
  kind: "FRAME",
  price: 400,
  owned: true,
};

/** Mia wears a title and could wear a frame. */
function startHubWithShop(changes: Partial<Shop> = {}) {
  const hub = startHub();
  const shop: Shop = {
    balance: 720,
    look: { title: "TITLE_LUCKY" },
    items: [pirate, king, golden, neon],
    ...changes,
  };
  hub.answers[shopCall] = () => Response.json(shop);
  hub.answers["GET /me/look"] = () => Response.json(shop.look);
  hub.answers[lookCall] = createEmptyAnswer;
  hub.answers[buyCall] = () => {
    shop.balance -= 300;
    shop.items = [{ ...pirate, owned: true }, king, golden, neon];
    return createEmptyAnswer();
  };
  return hub;
}

const findItem = (name: RegExp) => screen.findByRole("button", { name });

/** The one in the header, which is always there. */
const getOwnPicture = () =>
  within(screen.getByRole("banner")).getByRole("presentation");

test("the navigation leads to the workshop", async () => {
  startHubWithShop();
  openPage("/");
  await findButton("Log out");
  fireEvent.click(screen.getByRole("link", { name: "Workshop" }));

  expect(await screen.findByText("720 volts")).toBeInTheDocument();
  expect(screen.getByText("Lucky one")).toBeInTheDocument();
});

test("a player tries something on, buys it and wears it", async () => {
  const hub = startHubWithShop();
  openPage("/shop");
  fireEvent.click(await findItem(/^Pirate/));

  expect(screen.getByText("Trying on: Pirate")).toBeInTheDocument();
  expect(hub.calls).not.toContain(buyCall);
  expect(getOwnPicture()).toHaveAttribute("src", "/robots/classic.svg");

  fireEvent.click(getButton("Buy for 300 volts"));

  expect(
    await screen.findByText("Pirate is yours now, and you are wearing it."),
  ).toHaveFocus();
  // What the player wore before stays.
  expect(hub.bodies[buyCall]).toEqual({
    picture: "PICTURE_PIRATE",
    title: "TITLE_LUCKY",
  });
  expect(screen.getByText("420 volts")).toBeInTheDocument();
  expect(await findItem(/^Pirate/)).toHaveAttribute("aria-pressed", "true");
  expect(getOwnPicture()).toHaveAttribute("src", "/robots/pirate.svg");
});

test("own items are worn right away and can be taken off", async () => {
  const hub = startHubWithShop();
  openPage("/shop");
  fireEvent.click(await findItem(/^Frames$/));
  fireEvent.click(await findItem(/^Neon/));
  await waitFor(() =>
    expect(getButton("NeonWearing")).toHaveAttribute("aria-pressed", "true"),
  );
  expect(hub.bodies[lookCall]).toEqual({
    frame: "FRAME_NEON",
    title: "TITLE_LUCKY",
  });

  fireEvent.click(await findItem(/^No frame/));

  await waitFor(() =>
    expect(hub.bodies[lookCall]).toEqual({ title: "TITLE_LUCKY" }),
  );
});

test("says how many volts are missing", async () => {
  startHubWithShop();
  openPage("/shop");
  fireEvent.click(await findItem(/^King/));

  expect(
    screen.getByText("Your battery is too low, you need 80 more volts."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /^Buy/ }),
  ).not.toBeInTheDocument();

  fireEvent.click(getButton("Stop trying on"));
  expect(screen.getByText("This is how others see you")).toBeInTheDocument();
});

test("some things are not for sale", async () => {
  startHubWithShop();
  openPage("/shop");
  fireEvent.click(await findItem(/^Golden/));

  expect(screen.getByText(/with the achievement “Legend”/)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /^Buy/ }),
  ).not.toBeInTheDocument();
});

test("volts that were spent on another device do not buy anything", async () => {
  const hub = startHubWithShop();
  openPage("/shop");
  fireEvent.click(await findItem(/^Pirate/));
  hub.answers[buyCall] = () => createProblem(409, "NOT_ENOUGH_VOLTS");
  hub.answers[shopCall] = () =>
    Response.json({ balance: 20, look: {}, items: [pirate] });

  fireEvent.click(getButton("Buy for 300 volts"));

  expect(await screen.findByRole("alert")).toHaveTextContent("too low");
  expect(await screen.findByText("20 volts")).toBeInTheDocument();
  expect(hub.calls).not.toContain(lookCall);
});

test("nobody has debts", async () => {
  startHubWithShop({ balance: -50 });
  openPage("/shop");
  expect(await screen.findByText("0 volts")).toBeInTheDocument();
});

test("a lost connection can be tried again", async () => {
  const hub = startHubWithShop();
  const answer = hub.answers[shopCall];
  hub.answers[shopCall] = failToConnect;
  openPage("/shop");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "cannot be reached",
  );
  if (answer) hub.answers[shopCall] = answer;
  fireEvent.click(getButton("Try again"));
  expect(await screen.findByText("720 volts")).toBeInTheDocument();
});

test("wearing a background preserves the current title", async () => {
  const hub = startHubWithShop({
    items: [
      { kind: "BACKGROUND", item: "BACKGROUND_SPACE", owned: true, price: 300 },
    ],
  });
  openPage("/shop");
  fireEvent.click(await findItem(/^Space/));
  await waitFor(() =>
    expect(hub.bodies[lookCall]).toEqual({
      title: "TITLE_LUCKY",
      background: "BACKGROUND_SPACE",
    }),
  );
});

test("a whole outfit is confirmed together at the combined price", async () => {
  const hub = startHubWithShop({ items: [pirate, { ...neon, owned: false }] });
  openPage("/shop");
  fireEvent.click(await findItem(/^Pirate/));
  fireEvent.click(getButton("Frames"));
  fireEvent.click(await findItem(/^Neon/));
  expect(hub.calls).not.toContain(buyCall);
  fireEvent.click(getButton("Buy for 700 volts"));
  await waitFor(() =>
    expect(hub.bodies[buyCall]).toEqual({
      picture: "PICTURE_PIRATE",
      frame: "FRAME_NEON",
      title: "TITLE_LUCKY",
    }),
  );
  expect(hub.calls.filter((call) => call === buyCall)).toHaveLength(1);
});
