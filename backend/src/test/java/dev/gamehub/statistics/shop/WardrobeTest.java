package dev.gamehub.statistics.shop;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.statistics.achievement.Achievement;
import dev.gamehub.statistics.achievement.Earnings;
import java.util.Arrays;
import java.util.Set;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class WardrobeTest {

    private static final Earnings NOTHING = createEarnings(0);

    private final Wardrobe wardrobe = Wardrobe.createEmpty(UUID.randomUUID());

    private static Earnings createEarnings(int volts, Achievement... achievements) {
        return new Earnings(volts, Set.of(achievements));
    }

    private static Look createLookWithFrame(ShopItem frame) {
        return new Look(null, frame, null, null, null);
    }

    private static void assertRefused(ThrowingCallable change, String code) {
        assertThatThrownBy(change)
                .isInstanceOfSatisfying(
                        ProblemException.class,
                        problem -> assertThat(problem.getCode()).isEqualTo(code));
    }

    @Test
    void aPlayerCanBuyWearAndRemoveABackground() {
        var earnings = createEarnings(300);
        var space = new Look(null, null, null, null, ShopItem.BACKGROUND_SPACE);
        assertRefused(() -> wardrobe.wear(space, earnings), "ITEM_NOT_OWNED");
        wardrobe.buy(ShopItem.BACKGROUND_SPACE, earnings);
        wardrobe.wear(space, earnings);
        assertThat(wardrobe.getLook()).isEqualTo(space);
        assertThat(wardrobe.getBalance(earnings)).isZero();
        wardrobe.wear(Look.PLAIN, earnings);
        assertThat(wardrobe.getLook()).isEqualTo(Look.PLAIN);
        assertThat(wardrobe.isOwned(ShopItem.BACKGROUND_SPACE, earnings)).isTrue();
    }

    @Test
    void trophyComesWithAnExistingBigWin() {
        var trophy = new Look(null, null, null, null, ShopItem.BACKGROUND_TROPHY);
        assertRefused(() -> wardrobe.buy(ShopItem.BACKGROUND_TROPHY, createEarnings(800)), "NOT_FOR_SALE");
        wardrobe.wear(trophy, createEarnings(0, Achievement.BIG_WIN));
        assertThat(wardrobe.getLook()).isEqualTo(trophy);
    }

    @Test
    void aPurchaseCostsItsPriceOnce() {
        var earnings = createEarnings(300);

        wardrobe.buy(ShopItem.FRAME_VIOLET, earnings);
        wardrobe.buy(ShopItem.FRAME_VIOLET, earnings);

        assertThat(wardrobe.isOwned(ShopItem.FRAME_VIOLET, earnings)).isTrue();
        assertThat(wardrobe.getBalance(earnings)).isEqualTo(200);
    }

    @Test
    void theLastVoltCanBeSpentButNotMore() {
        wardrobe.buy(ShopItem.FRAME_VIOLET, createEarnings(100));

        assertRefused(() -> wardrobe.buy(ShopItem.FRAME_CORAL, createEarnings(199)), "NOT_ENOUGH_VOLTS");
        assertThat(wardrobe.isOwned(ShopItem.FRAME_CORAL, NOTHING)).isFalse();

        wardrobe.buy(ShopItem.FRAME_CORAL, createEarnings(200));
        assertThat(wardrobe.getBalance(createEarnings(200))).isZero();
    }

    @Test
    void someItemsOnlyComeWithAnAchievement() {
        assertRefused(() -> wardrobe.buy(ShopItem.FRAME_GOLD, createEarnings(9999)), "NOT_FOR_SALE");

        var earnings = createEarnings(0, Achievement.FIVE_WINS_IN_A_ROW);
        wardrobe.wear(createLookWithFrame(ShopItem.FRAME_GOLD), earnings);

        assertThat(wardrobe.getLook().frame()).isEqualTo(ShopItem.FRAME_GOLD);
        assertThat(wardrobe.getBalance(earnings)).isZero();
    }

    @Test
    void onlyOwnItemsCanBeWorn() {
        assertRefused(
                () -> wardrobe.wear(createLookWithFrame(ShopItem.FRAME_VIOLET), createEarnings(9999)),
                "ITEM_NOT_OWNED");
        assertThat(wardrobe.getLook()).isEqualTo(Look.PLAIN);
    }

    @Test
    void anItemOnlyFitsItsPlace() {
        var earnings = createEarnings(100);
        wardrobe.buy(ShopItem.FRAME_VIOLET, earnings);

        assertRefused(
                () -> wardrobe.wear(new Look(ShopItem.FRAME_VIOLET, null, null, null, null), earnings), "LOOK_INVALID");
    }

    @Test
    void everythingCanBeTakenOffAgain() {
        var earnings = createEarnings(100);
        wardrobe.buy(ShopItem.FRAME_VIOLET, earnings);
        wardrobe.wear(createLookWithFrame(ShopItem.FRAME_VIOLET), earnings);

        wardrobe.wear(Look.PLAIN, earnings);

        assertThat(wardrobe.getLook()).isEqualTo(Look.PLAIN);
        assertThat(wardrobe.isOwned(ShopItem.FRAME_VIOLET, earnings)).isTrue();
    }

    @Test
    void everyItemHasEitherAPriceOrAnAchievement() {
        assertThat(Arrays.stream(ShopItem.values()))
                .allSatisfy(item -> assertThat(item.getPrice() == null)
                        .as(item.name())
                        .isNotEqualTo(item.getAchievement() == null));
    }
}
