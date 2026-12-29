package dev.gamehub.statistics.shop;

import dev.gamehub.statistics.achievement.Achievement;
import java.util.Set;
import org.jspecify.annotations.Nullable;

record ShowcaseChoice(boolean shareLook, @Nullable String favoriteGame, Set<Achievement> achievements) {}
