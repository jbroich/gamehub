package dev.gamehub.registry.manifest;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/**
 * Something players can achieve in a game, as its developer describes it.
 *
 * @param id unique within the game and the same across versions
 * @param description what players have to do
 */
@Embeddable
public record ManifestAchievement(
        @Column(name = "achievement_id") String id, String name, String description) {}
