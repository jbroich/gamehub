import { useState } from "react";
import { Link } from "react-router";

import {
  buyItem,
  changeLook,
  getShop,
  type Look,
  type Profile,
  type Shop,
  type ShopItemDetails,
  type ShopItemKind,
} from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { Icon } from "../../ui/Icon";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { achievementTexts } from "../achievements/texts";
import { useOwnLook } from "./OwnLookProvider";
import {
  getBackgroundUrl,
  PlayerName,
  PlayerPicture,
  PlayerTitle,
} from "./PlayerLook";
import { shopTexts } from "./texts";

const places = {
  BACKGROUND: "background",
  PICTURE: "picture",
  FRAME: "frame",
  NAME_COLOR: "nameColor",
  TITLE: "title",
} as const satisfies Record<ShopItemKind, keyof Look>;

const kinds = Object.keys(places) as ShopItemKind[];

/** @param item nothing to take off what is there */
function putOn(
  look: Look,
  kind: ShopItemKind,
  item: ShopItemDetails["item"] | undefined,
): Look {
  const { [places[kind]]: takenOff, ...rest } = look;
  void takenOff;
  return item ? { ...rest, [places[kind]]: item } : rest;
}

export function ShopPage() {
  const texts = useTexts(shopTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin>
        {(profile) => <LoadedShop profile={profile} />}
      </RequireLogin>
    </>
  );
}

function LoadedShop({ profile }: { profile: Profile }) {
  const { loading, reload } = useLoading(getShop);
  return (
    <LoadedContent loading={loading} reload={reload}>
      {(shop) => <Shelves shop={shop} profile={profile} reload={reload} />}
    </LoadedContent>
  );
}

function Shelves({
  shop,
  profile,
  reload,
}: {
  shop: Shop;
  profile: Profile;
  reload: () => Promise<void>;
}) {
  const texts = useTexts(shopTexts);
  const { setOwnLook } = useOwnLook();
  const [look, setLook] = useState(shop.look);
  const { isRunning, error, run, clearError } = useAction();
  const [triedOn, setTriedOn] = useState<ShopItemDetails>();
  const [boughtName, setBoughtName] = useState<string>();
  const shownLook = triedOn ? putOn(look, triedOn.kind, triedOn.item) : look;

  function showLook(newLook: Look) {
    setLook(newLook);
    setOwnLook(newLook);
  }

  async function wear(newLook: Look) {
    const hasWorked = await run((csrf) => changeLook(csrf, newLook));
    if (hasWorked) showLook(newLook);
  }

  function choose(kind: ShopItemKind, details: ShopItemDetails | undefined) {
    clearError();
    setBoughtName(undefined);
    if (details && !details.owned) {
      setTriedOn(details);
      return;
    }
    setTriedOn(undefined);
    void wear(putOn(look, kind, details?.item));
  }

  async function buy(details: ShopItemDetails) {
    const newLook = putOn(look, details.kind, details.item);
    const hasWorked = await run(async (csrf) => {
      await buyItem(csrf, details.item);
      await changeLook(csrf, newLook);
    });
    // Also after a failure: the volts may have been spent on another device.
    await reload();
    if (!hasWorked) return;
    showLook(newLook);
    setTriedOn(undefined);
    setBoughtName(texts.items[details.item]);
  }

  return (
    <>
      <section className="panel fitting-room">
        <div className="shown-look">
          <PlayerPicture look={shownLook} />
          <div>
            <p className="muted">
              {triedOn
                ? texts.tryingOn(texts.items[triedOn.item])
                : texts.yourLook}
            </p>
            <p className="shown-name">
              <PlayerName name={profile.displayName} look={shownLook} />
            </p>
            <PlayerTitle look={shownLook} />
          </div>
        </div>
        <Battery balance={shop.balance} />
      </section>
      {kinds.map((kind) => (
        <Shelf
          key={kind}
          kind={kind}
          items={shop.items.filter((details) => details.kind === kind)}
          ownLook={look}
          triedOn={triedOn}
          name={profile.displayName}
          isRunning={isRunning}
          onChoose={(details) => choose(kind, details)}
        />
      ))}
      {(triedOn || error || boughtName) && (
        <section className="panel offer" aria-label={texts.fittingRoom}>
          <PlayerPicture look={shownLook} />
          <div>
            <ChangeResult error={error}>
              {boughtName && texts.bought(boughtName)}
            </ChangeResult>
            {triedOn && (
              <Offer
                details={triedOn}
                balance={shop.balance}
                isRunning={isRunning}
                onBuy={() => void buy(triedOn)}
                onTakeOff={() => {
                  clearError();
                  setTriedOn(undefined);
                }}
              />
            )}
          </div>
        </section>
      )}
    </>
  );
}

function Battery({ balance }: { balance: number }) {
  const texts = useTexts(shopTexts);
  const { language } = useLanguage();
  return (
    <div className="battery">
      <p className="muted">{texts.balance}</p>
      <p className="amount">
        <Icon name="bolt" />
        {/* The hub may count less than before, and nobody has debts here. */}
        {texts.volts(
          new Intl.NumberFormat(language).format(Math.max(balance, 0)),
        )}
      </p>
      <p className="muted">{texts.explanation}</p>
      <Link to="/achievements">{texts.toAchievements}</Link>
    </div>
  );
}

/** What it takes to keep what the player is trying on. */
function Offer({
  details,
  balance,
  isRunning,
  onBuy,
  onTakeOff,
}: {
  details: ShopItemDetails;
  balance: number;
  isRunning: boolean;
  onBuy: () => void;
  onTakeOff: () => void;
}) {
  const texts = useTexts(shopTexts);
  const { descriptions } = useTexts(achievementTexts);
  const { price, achievement } = details;
  return (
    <>
      <p role="status">
        <strong>{texts.items[details.item]}</strong>{" "}
        {achievement && texts.locked(descriptions[achievement].name)}
        {price !== undefined &&
          price > balance &&
          texts.missing(String(price - balance))}
      </p>
      <div className="row">
        {price !== undefined && price <= balance && (
          <button
            type="button"
            className="primary"
            disabled={isRunning}
            onClick={onBuy}
          >
            {texts.buy(String(price))}
          </button>
        )}
        <button type="button" disabled={isRunning} onClick={onTakeOff}>
          {texts.takeOff}
        </button>
      </div>
    </>
  );
}

function Shelf({
  kind,
  items,
  ownLook,
  triedOn,
  name,
  isRunning,
  onChoose,
}: {
  kind: ShopItemKind;
  items: ShopItemDetails[];
  ownLook: Look;
  triedOn: ShopItemDetails | undefined;
  name: string;
  isRunning: boolean;
  /** @param details nothing for what everybody has */
  onChoose: (details: ShopItemDetails | undefined) => void;
}) {
  const texts = useTexts(shopTexts);
  const wornItem = ownLook[places[kind]];
  const triedOnItem = triedOn?.kind === kind ? triedOn.item : undefined;
  const choices = [undefined, ...items];
  return (
    <section>
      <h2>{texts.kinds[kind].name}</h2>
      <ul className="wares">
        {choices.map((details) => {
          const item = details?.item;
          return (
            <li key={item ?? "WITHOUT"}>
              <button
                type="button"
                className={
                  item && item === triedOnItem ? "tried-on" : undefined
                }
                aria-pressed={item === wornItem}
                disabled={isRunning}
                onClick={() => onChoose(details)}
              >
                <Sample
                  kind={kind}
                  // Frames are shown around the picture of the player.
                  look={putOn(
                    kind === "FRAME" ? { picture: ownLook.picture } : {},
                    kind,
                    item,
                  )}
                  name={name}
                />
                <span className="item-name">
                  {item ? texts.items[item] : texts.kinds[kind].without}
                </span>
                <PriceTag details={details} isWorn={item === wornItem} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Sample({
  kind,
  look,
  name,
}: {
  kind: ShopItemKind;
  look: Look;
  name: string;
}) {
  if (kind === "BACKGROUND")
    return (
      <span
        className="backdrop-sample"
        style={{ backgroundImage: getBackgroundUrl(look.background) }}
      />
    );
  if (kind === "PICTURE" || kind === "FRAME") {
    return <PlayerPicture look={look} />;
  }
  // A title is nothing but its name, which stands below anyway.
  if (kind === "TITLE") return null;
  return (
    <span aria-hidden="true" className="sample-name">
      <PlayerName name={name} look={look} />
    </span>
  );
}

function PriceTag({
  details,
  isWorn,
}: {
  details: ShopItemDetails | undefined;
  isWorn: boolean;
}) {
  const texts = useTexts(shopTexts);
  const { descriptions } = useTexts(achievementTexts);
  if (isWorn) return <span className="price">{texts.worn}</span>;
  if (!details) return <span className="price">{texts.free}</span>;
  if (details.owned) return <span className="price">{texts.owned}</span>;
  if (details.achievement) {
    return (
      <span className="price">
        {texts.onlyWith(descriptions[details.achievement].name)}
      </span>
    );
  }
  return (
    <span className="price">
      <Icon name="bolt" />
      {texts.volts(String(details.price))}
    </span>
  );
}
