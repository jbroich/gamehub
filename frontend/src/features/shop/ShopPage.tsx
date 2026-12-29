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
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { achievementTexts } from "../achievements/texts";
import { useOwnLook } from "./OwnLookProvider";
import { getBackgroundUrl, PlayerName, PlayerPicture } from "./PlayerLook";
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
    <>
      <h1 className="shop-loading">{texts.title}</h1>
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
  const shortfall = price - Math.max(shop.balance, 0);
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
    if (buy) await reload();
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
    <div className="workshop">
      <div className="arena-head">
        <h1>{texts.title}</h1>
        <Battery balance={shop.balance} />
        <button
          type="button"
          className="shuffle"
          disabled={isRunning}
          onClick={shuffle}
        >
          {texts.shuffle}
        </button>
      </div>
      <div className="workbench">
        <aside>
          <PlayerLane name={profile.displayName} look={shown} />
        </aside>
        <div>
          <div className="categories">
            {kinds.map((kind) => (
              <button
                type="button"
                key={kind}
                aria-pressed={kind === active}
                onClick={() => setActive(kind)}
              >
                {texts.kinds[kind].name}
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
      <section className="race-bar" aria-label={texts.fittingRoom}>
        <div>
          <ChangeResult error={error}>
            {boughtName && texts.bought(boughtName)}
          </ChangeResult>
          <strong>{names ? texts.tryingOn(names) : texts.yourLook}</strong>
          <div role="status">
            {locked.map((name) => (
              <p key={name}>{texts.locked(name)}</p>
            ))}
            {shortfall > 0 && <p>{texts.missing(String(shortfall))}</p>}
          </div>
        </div>
        {preview && (
          <div className="row">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => {
                setPreview(undefined);
                clearError();
              }}
            >
              {texts.takeOff}
            </button>
            {!locked.length && shortfall <= 0 && (
              <button
                className="primary"
                type="button"
                disabled={isRunning}
                onClick={() => void wear(shown, price > 0)}
              >
                {price ? texts.buy(String(price)) : texts.apply}
              </button>
            )}
          </div>
        )}
        {!preview && (
          <Link className="button arcade-action primary" to="/lobby">
            {texts.toLobby}
          </Link>
        )}
      </section>
      <p className="shop-help">
        {texts.explanation}{" "}
        <Link to="/achievements">{texts.toAchievements}</Link>
      </p>
    </div>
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
      {kind === "BACKGROUND" && (
        <button
          className="clear-backdrop"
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
