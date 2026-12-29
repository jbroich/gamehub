package dev.gamehub.statistics.shop;

import dev.gamehub.registry.GameDirectory;
import dev.gamehub.statistics.achievement.Achievement;
import dev.gamehub.statistics.achievement.AchievementService;
import dev.gamehub.statistics.shop.ShopItem.Kind;
import dev.gamehub.user.AccountDeleted;
import dev.gamehub.user.UserDirectory;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.function.BiConsumer;
import org.jspecify.annotations.Nullable;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Sells decoration for volts. Only purchases are stored, what somebody earned is calculated. See ADR 027. */
@Service
class ShopService {

    private final WardrobeRepository wardrobeRepository;
    private final AchievementService achievementService;
    private final UserDirectory userDirectory;
    private final GameDirectory gameDirectory;

    ShopService(
            WardrobeRepository wardrobeRepository,
            AchievementService achievementService,
            UserDirectory userDirectory,
            GameDirectory gameDirectory) {
        this.gameDirectory = gameDirectory;
        this.wardrobeRepository = wardrobeRepository;
        this.achievementService = achievementService;
        this.userDirectory = userDirectory;
    }

    /** @param balance the volts that are left */
    record Shop(int balance, Look look, List<ItemDetails> items) {}

    /**
     * @param price in volts, null if it only comes with an achievement
     * @param achievement null if it is for sale
     */
    record ItemDetails(
            ShopItem item,
            Kind kind,
            @Nullable Integer price,
            @Nullable Achievement achievement,
            boolean owned) {}

    @Transactional(readOnly = true)
    Shop getShop(String keycloakSubject) {
        var userId = userDirectory.getUserId(keycloakSubject);
        var wardrobe = wardrobeRepository.findByUserId(userId).orElseGet(() -> Wardrobe.createEmpty(userId));
        var earnings = achievementService.getEarnings(userId);
        return new Shop(
                wardrobe.getBalance(earnings),
                wardrobe.getLook(),
                Arrays.stream(ShopItem.values())
                        .map(item -> new ItemDetails(
                                item,
                                item.getKind(),
                                item.getPrice(),
                                item.getAchievement(),
                                wardrobe.isOwned(item, earnings)))
                        .toList());
    }

    @Transactional
    void buy(String keycloakSubject, ShopItem item) {
        changeWardrobe(
                keycloakSubject, (wardrobe, userId) -> wardrobe.buy(item, achievementService.getEarnings(userId)));
    }

    @Transactional
    void wear(String keycloakSubject, Look look, boolean buyMissing) {
        changeWardrobe(keycloakSubject, (wardrobe, userId) -> {
            var earnings = achievementService.getEarnings(userId);
            // A refused item rolls back the entire outfit, including earlier purchases.
            if (buyMissing && look.hasMatchingKinds()) {
                look.findItems().forEach(item -> wardrobe.buy(item, earnings));
            }
            wardrobe.wear(look, earnings);
        });
    }

    @Transactional(readOnly = true)
    Showcase getShowcase(UUID userId) {
        return wardrobeRepository
                .findByUserId(userId)
                .orElseGet(() -> Wardrobe.createEmpty(userId))
                .getShowcase();
    }

    @Transactional
    void chooseShowcase(String keycloakSubject, ShowcaseChoice choice) {
        if (choice.favoriteGame() != null) gameDirectory.getPlayableGame(choice.favoriteGame());
        changeWardrobe(
                keycloakSubject,
                (wardrobe, userId) -> wardrobe.chooseShowcase(choice, achievementService.getEarnings(userId)));
    }

    private void changeWardrobe(String keycloakSubject, BiConsumer<Wardrobe, UUID> change) {
        wardrobeRepository.createIfMissing(userDirectory.getUserId(keycloakSubject));
        // Asks again, because the account may have been deleted while this request was waiting.
        var userId = userDirectory.getUserId(keycloakSubject);
        change.accept(wardrobeRepository.lock(userId), userId);
    }

    /** Within the transaction that deletes the account. */
    @EventListener
    void removeReferences(AccountDeleted event) {
        // Even without a wardrobe, a purchase that arrives at the same moment has to wait here.
        wardrobeRepository.createIfMissing(event.userId());
        wardrobeRepository.delete(event.userId());
    }
}
