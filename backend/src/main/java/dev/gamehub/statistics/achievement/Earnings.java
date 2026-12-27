package dev.gamehub.statistics.achievement;

import java.util.Set;

/**
 * What a player got for all sessions so far.
 *
 * @param volts without what was spent
 */
public record Earnings(int volts, Set<Achievement> achievements) {}
