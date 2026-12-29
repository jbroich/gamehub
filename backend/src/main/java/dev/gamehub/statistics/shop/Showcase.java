package dev.gamehub.statistics.shop;

import dev.gamehub.statistics.achievement.Achievement;
import java.util.Set;
import org.jspecify.annotations.Nullable;

record Showcase(@Nullable Look look, @Nullable String favoriteGame, Set<Achievement> achievements) {}
