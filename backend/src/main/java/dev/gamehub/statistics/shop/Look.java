package dev.gamehub.statistics.shop;

import dev.gamehub.statistics.shop.ShopItem.Kind;
import java.util.Objects;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;

/** How others see a player. Null stands for what everybody has at the beginning. */
public record Look(
        @Nullable ShopItem picture,
        @Nullable ShopItem frame,
        @Nullable ShopItem nameColor,
        @Nullable ShopItem title,
        @Nullable ShopItem background) {

    public static final Look PLAIN = new Look(null, null, null, null, null);

    boolean hasMatchingKinds() {
        return isOfKind(picture, Kind.PICTURE)
                && isOfKind(frame, Kind.FRAME)
                && isOfKind(nameColor, Kind.NAME_COLOR)
                && isOfKind(title, Kind.TITLE)
                && isOfKind(background, Kind.BACKGROUND);
    }

    private static boolean isOfKind(@Nullable ShopItem item, Kind kind) {
        return item == null || item.getKind() == kind;
    }

    Stream<ShopItem> findItems() {
        return Stream.of(picture, frame, nameColor, title, background).filter(Objects::nonNull);
    }
}
