package dev.gamehub.statistics.shop;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.statistics.achievement.Achievement;
import dev.gamehub.statistics.achievement.Earnings;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.MapKeyEnumerated;
import jakarta.persistence.Table;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;

/** What a player bought and what they wear of it. Has to be locked before a change, see {@link WardrobeRepository}. */
@Entity
@Table(schema = "statistics", name = "wardrobe")
class Wardrobe {

    @Id
    private UUID userId;

    @Enumerated(EnumType.STRING)
    private @Nullable ShopItem picture;

    @Enumerated(EnumType.STRING)
    private @Nullable ShopItem frame;

    @Enumerated(EnumType.STRING)
    private @Nullable ShopItem nameColor;

    @Enumerated(EnumType.STRING)
    private @Nullable ShopItem title;

    @Enumerated(EnumType.STRING)
    private @Nullable ShopItem background;

    private boolean shareLook;
    private @Nullable String favoriteGame;

    @ElementCollection
    @CollectionTable(schema = "statistics", name = "featured_achievement", joinColumns = @JoinColumn(name = "user_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "achievement")
    private Set<Achievement> featured = new HashSet<>();

    Showcase getShowcase() {
        return new Showcase(shareLook ? getLook() : null, favoriteGame, Set.copyOf(featured));
    }

    void chooseShowcase(ShowcaseChoice choice, Earnings earnings) {
        if (choice.achievements() == null || !earnings.achievements().containsAll(choice.achievements())) {
            throw new ProblemException(
                    HttpStatus.BAD_REQUEST, "ACHIEVEMENT_INVALID", "Select earned achievements only");
        }
        shareLook = choice.shareLook();
        favoriteGame = choice.favoriteGame();
        featured.clear();
        featured.addAll(choice.achievements());
    }

    /** What each item cost when it was bought. */
    @ElementCollection
    @CollectionTable(schema = "statistics", name = "purchase", joinColumns = @JoinColumn(name = "user_id"))
    @MapKeyColumn(name = "item")
    @MapKeyEnumerated(EnumType.STRING)
    @Column(name = "price")
    private Map<ShopItem, Integer> purchases = new EnumMap<>(ShopItem.class);

    protected Wardrobe() {}

    /** For a player who has never been in the shop. */
    static Wardrobe createEmpty(UUID userId) {
        var wardrobe = new Wardrobe();
        wardrobe.userId = userId;
        return wardrobe;
    }

    UUID getUserId() {
        return userId;
    }

    Look getLook() {
        return new Look(picture, frame, nameColor, title, background);
    }

    /** Negative if a rule for volts became stricter after the player spent them. */
    int getBalance(Earnings earnings) {
        return earnings.volts()
                - purchases.values().stream().mapToInt(Integer::intValue).sum();
    }

    boolean isOwned(ShopItem item, Earnings earnings) {
        return purchases.containsKey(item)
                || (item.getAchievement() != null && earnings.achievements().contains(item.getAchievement()));
    }

    /** Safe to repeat: what the player already has costs nothing again. */
    void buy(ShopItem item, Earnings earnings) {
        if (isOwned(item, earnings)) return;
        var price = item.getPrice();
        if (price == null) {
            throw new ProblemException(HttpStatus.CONFLICT, "NOT_FOR_SALE", "This only comes with an achievement");
        }
        if (getBalance(earnings) < price) {
            throw new ProblemException(HttpStatus.CONFLICT, "NOT_ENOUGH_VOLTS", "You do not have enough volts");
        }
        purchases.put(item, price);
    }

    void wear(Look look, Earnings earnings) {
        if (!look.hasMatchingKinds()) {
            throw new ProblemException(HttpStatus.BAD_REQUEST, "LOOK_INVALID", "An item is of another kind");
        }
        if (!look.findItems().allMatch(item -> isOwned(item, earnings))) {
            throw new ProblemException(HttpStatus.CONFLICT, "ITEM_NOT_OWNED", "You do not have this item yet");
        }
        picture = look.picture();
        frame = look.frame();
        nameColor = look.nameColor();
        title = look.title();
        background = look.background();
    }
}
