package dev.gamehub.statistics.shop;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What players look like to others. */
@Component
public class LookDirectory {

    private final WardrobeRepository wardrobeRepository;

    LookDirectory(WardrobeRepository wardrobeRepository) {
        this.wardrobeRepository = wardrobeRepository;
    }

    /** Whoever never changed their look may be missing. */
    @Transactional(readOnly = true)
    public Map<UUID, Look> findLooks(Collection<UUID> userIds) {
        return wardrobeRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.toMap(Wardrobe::getUserId, Wardrobe::getLook));
    }
}
