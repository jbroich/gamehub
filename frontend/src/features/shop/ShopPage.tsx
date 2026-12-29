import { useState } from "react";
import { Link } from "react-router";

import {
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
import { StageBar } from "../../ui/StageBar";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { achievementTexts } from "../achievements/texts";
import { useOwnLook } from "./OwnLookProvider";
import { createPictureUrl, getBackgroundUrl, PlayerName } from "./PlayerLook";
import { PlayerLane } from "./PlayerLane";
import "./workshop.css";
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
    <div className="stage-page">
      <h1>{texts.title}</h1>
      <RequireLogin>
        {(profile) => <LoadedShop profile={profile} />}
      </RequireLogin>
    </div>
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
  const { setOwnLook, refreshBalance } = useOwnLook();
  const [look, setLook] = useState(shop.look);
  const { language } = useLanguage();
  const { isRunning, error, run, clearError } = useAction();
  const { descriptions } = useTexts(achievementTexts);
  const [active, setActive] = useState<ShopItemKind>(
    kinds.find((kind) => shop.items.some((item) => item.kind === kind)) ??
      "BACKGROUND",
  );
  const [preview, setPreview] = useState<Look>();
  const [boughtName, setBoughtName] = useState<string>();
  const shown = preview ?? look;
  const missing = shop.items.filter(
    (details) => !details.owned && shown[places[details.kind]] === details.item,
  );
  const names = missing.map((details) => texts.items[details.item]).join(", ");
  const price = missing.reduce(
    (total, details) => total + (details.price ?? 0),
    0,
  );
  const locked = missing.flatMap(({ achievement }) =>
    achievement ? [descriptions[achievement].name] : [],
  );
  // The hub may count less than before, and nobody has debts here.
  const balance = Math.max(shop.balance, 0);
  const shortfall = price - balance;
  const canWear = locked.length === 0 && shortfall <= 0;
  const formatVolts = (volts: number) =>
    texts.volts(new Intl.NumberFormat(language).format(volts));

  function describePreview(): { headline: string; details: string } {
    if (!preview) return texts.yourLook;
    if (locked.length > 0) {
      return {
        headline: texts.lockedHeadline,
        details: locked.map((name) => texts.locked(name)).join(" "),
      };
    }
    if (price === 0) return texts.newLook;
    return shortfall > 0
      ? {
          headline: texts.missing(formatVolts(shortfall)),
          details: texts.tryingOn(names),
        }
      : {
          headline: texts.total(formatVolts(price)),
          details: `${texts.tryingOn(names)}. ${texts.remaining(formatVolts(balance - price))}`,
        };
  }

  const message = describePreview();

  async function wear(outfit: Look, buy = false) {
    clearError();
    setBoughtName(undefined);
    const worked = await run((csrf) => changeLook(csrf, outfit, buy));
    if (worked) {
      setLook(outfit);
      setOwnLook(outfit);
      setPreview(undefined);
      if (buy) setBoughtName(names);
    }
    if (buy) await Promise.all([reload(), refreshBalance()]);
  }

  function choose(details?: ShopItemDetails) {
    const outfit = putOn(shown, active, details?.item);
    clearError();
    setBoughtName(undefined);
    if (preview || (details && !details.owned)) setPreview(outfit);
    else void wear(outfit);
  }

  function shuffle() {
    clearError();
    setBoughtName(undefined);
    let outfit: Look = {};
    for (const kind of kinds) {
      const owned = shop.items.filter(
        (details) => details.kind === kind && details.owned,
      );
      const choice = owned[Math.floor(Math.random() * owned.length)];
      outfit = putOn(outfit, kind, choice?.item);
    }
    setPreview(outfit);
  }
  return (
    <div className="stage-content workshop">
      <div className="stage-head">
        <h2>{texts.title}</h2>
        <div className="row">
          {preview && (
            <button
              type="button"
              className="plain"
              disabled={isRunning}
              onClick={() => {
                setPreview(undefined);
                clearError();
              }}
            >
              {texts.takeOff}
            </button>
          )}
          <button
            type="button"
            className="pale"
            aria-label={texts.shuffle}
            disabled={isRunning}
            onClick={shuffle}
          >
            <Icon name="shuffle" />
            <span className="button-label">{texts.shuffle}</span>
          </button>
        </div>
      </div>
      <div className="workbench">
        <PlayerLane name={profile.displayName} look={shown} />
        <div className="shelves">
          <div className="categories">
            {kinds.map((kind) => (
              <button
                type="button"
                key={kind}
                aria-pressed={kind === active}
                onClick={() => setActive(kind)}
              >
                <span>{texts.kinds[kind].name}</span>
              </button>
            ))}
          </div>
          <Shelf
            kind={active}
            items={shop.items.filter((details) => details.kind === active)}
            ownLook={look}
            triedOn={preview}
            name={profile.displayName}
            isRunning={isRunning}
            onChoose={choose}
          />
        </div>
      </div>
      <StageBar
        id="look-status"
        message={
          <>
            <strong>{message.headline}</strong>
            <p>{message.details}</p>
          </>
        }
      >
        <ChangeResult error={error}>
          {boughtName && texts.bought(boughtName)}
        </ChangeResult>
        {preview ? (
          <button
            type="button"
            className="primary"
            aria-describedby="look-status"
            disabled={isRunning || !canWear}
            onClick={() => void wear(shown, price > 0)}
          >
            {missing.length > 0 ? texts.buy : texts.apply}
          </button>
        ) : (
          <Link className="button primary" to="/lobby">
            {texts.toLobby}
          </Link>
        )}
      </StageBar>
      <p className="shop-help">
        {texts.explanation}{" "}
        <Link to="/achievements">{texts.toAchievements}</Link>
      </p>
    </div>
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
  triedOn: Look | undefined;
  name: string;
  isRunning: boolean;
  /** @param details nothing for what everybody has */
  onChoose: (details: ShopItemDetails | undefined) => void;
}) {
  const texts = useTexts(shopTexts);
  const wornItem = ownLook[places[kind]];
  const triedOnItem = triedOn?.[places[kind]];
  const choices = kind === "BACKGROUND" ? items : [undefined, ...items];
  return (
    <section>
      <ul className="wares">
        {choices.map((details) => {
          const item = details?.item;
          return (
            <li key={item ?? "WITHOUT"}>
              <button
                type="button"
                className={
                  triedOn && item === triedOnItem ? "tried-on" : undefined
                }
                aria-pressed={item === (triedOn ? triedOnItem : wornItem)}
                disabled={isRunning}
                onClick={() => onChoose(details)}
              >
                <span className="sample">
                  <Sample
                    kind={kind}
                    look={putOn({}, kind, item)}
                    name={name}
                  />
                </span>
                <span className="item-name">
                  {item ? texts.items[item] : texts.kinds[kind].without}
                </span>
                <PriceTag details={details} isWorn={item === wornItem} />
                <Icon name="check" />
              </button>
            </li>
          );
        })}
      </ul>
      {kind === "BACKGROUND" && (
        <button
          className="plain"
          type="button"
          disabled={isRunning}
          aria-pressed={!(triedOn ?? ownLook).background}
          onClick={() => onChoose(undefined)}
        >
          {texts.kinds[kind].without}
        </button>
      )}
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
  switch (kind) {
    case "BACKGROUND":
      return (
        <span
          className="background-sample"
          style={{ backgroundImage: getBackgroundUrl(look.background) }}
        />
      );
    case "PICTURE":
      return <img src={createPictureUrl(look.picture)} alt="" />;
    case "FRAME":
      return (
        <span className="frame-sample" data-frame={look.frame ?? "NONE"} />
      );
    case "NAME_COLOR":
      return (
        <span aria-hidden="true" className="name-sample">
          <PlayerName name={name} look={look} />
        </span>
      );
    case "TITLE":
      return <Icon name="crown" />;
  }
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
        <Icon name="lock" />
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
