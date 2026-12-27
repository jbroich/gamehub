package dev.gamehub.registry;

/**
 * Something players can achieve in a game.
 *
 * @param id unique within the game
 * @param description what players have to do
 * @param available whether the game still has it. Otherwise, name and description come from an earlier version.
 */
public record GameAchievement(String id, String name, String description, boolean available) {}
