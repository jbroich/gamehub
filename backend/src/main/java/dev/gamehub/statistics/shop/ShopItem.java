package dev.gamehub.statistics.shop;

import dev.gamehub.statistics.achievement.Achievement;
import org.jspecify.annotations.Nullable;

/**
 * Everything in the shop. How it looks and what it is called is part of the frontend. The names are stored, so an item
 * must never be renamed or removed.
 */
public enum ShopItem {
    BACKGROUND_SPACE(Kind.BACKGROUND, 300),
    BACKGROUND_DEEP_SEA(Kind.BACKGROUND, 300),
    BACKGROUND_JUNGLE(Kind.BACKGROUND, 300),
    BACKGROUND_CASTLE(Kind.BACKGROUND, 450),
    BACKGROUND_ARCADE(Kind.BACKGROUND, 450),
    BACKGROUND_VOLCANO(Kind.BACKGROUND, 500),
    BACKGROUND_AURORA(Kind.BACKGROUND, 800),
    BACKGROUND_TROPHY(Kind.BACKGROUND, Achievement.BIG_WIN),

    PICTURE_PIRATE(Kind.PICTURE, 300),
    PICTURE_ASTRONAUT(Kind.PICTURE, 300),
    PICTURE_DETECTIVE(Kind.PICTURE, 300),
    PICTURE_IN_LOVE(Kind.PICTURE, 300),
    PICTURE_NINJA(Kind.PICTURE, 400),
    PICTURE_VIKING(Kind.PICTURE, 400),
    PICTURE_ALIEN(Kind.PICTURE, 400),
    PICTURE_WIZARD(Kind.PICTURE, 500),
    PICTURE_ROCKSTAR(Kind.PICTURE, 500),
    PICTURE_KING(Kind.PICTURE, 800),
    PICTURE_GOLDEN(Kind.PICTURE, Achievement.HUNDRED_SESSIONS),

    FRAME_VIOLET(Kind.FRAME, 100),
    FRAME_CORAL(Kind.FRAME, 100),
    FRAME_SUNRISE(Kind.FRAME, 250),
    FRAME_PIXEL(Kind.FRAME, 300),
    FRAME_NEON(Kind.FRAME, 400),
    FRAME_RAINBOW(Kind.FRAME, 600),
    FRAME_GOLD(Kind.FRAME, Achievement.FIVE_WINS_IN_A_ROW),

    COLOR_VIOLET(Kind.NAME_COLOR, 150),
    COLOR_CORAL(Kind.NAME_COLOR, 150),
    COLOR_MINT(Kind.NAME_COLOR, 150),
    COLOR_OCEAN(Kind.NAME_COLOR, 150),
    COLOR_SUNRISE(Kind.NAME_COLOR, 400),
    COLOR_RAINBOW(Kind.NAME_COLOR, 700),
    COLOR_GOLD(Kind.NAME_COLOR, Achievement.THREE_GAMES_WON),

    TITLE_FRESHLY_CHARGED(Kind.TITLE, 100),
    TITLE_LUCKY(Kind.TITLE, 150),
    TITLE_NIGHT_OWL(Kind.TITLE, 150),
    TITLE_SHORT_CIRCUIT(Kind.TITLE, 200),
    TITLE_HIGH_VOLTAGE(Kind.TITLE, 400),
    TITLE_FINAL_BOSS(Kind.TITLE, 600),
    TITLE_ALWAYS_SECOND(Kind.TITLE, Achievement.FIVE_TIMES_SECOND),
    TITLE_LEGEND(Kind.TITLE, Achievement.HUNDRED_SESSIONS);

    /** Players wear at most one item of each kind. */
    public enum Kind {
        PICTURE,
        FRAME,
        NAME_COLOR,
        TITLE,
        BACKGROUND
    }

    private final Kind kind;
    private final @Nullable Integer price;
    private final @Nullable Achievement achievement;

    ShopItem(Kind kind, int price) {
        this.kind = kind;
        this.price = price;
        this.achievement = null;
    }

    ShopItem(Kind kind, Achievement achievement) {
        this.kind = kind;
        this.price = null;
        this.achievement = achievement;
    }

    Kind getKind() {
        return kind;
    }

    /** In volts. Null if it cannot be bought. */
    @Nullable
    Integer getPrice() {
        return price;
    }

    /** With which it comes on its own. Null if it is for sale. */
    @Nullable
    Achievement getAchievement() {
        return achievement;
    }
}
