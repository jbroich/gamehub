package dev.gamehub.lobby.news;

import dev.gamehub.lobby.call.GameCallDetails;
import dev.gamehub.lobby.friend.FriendList;
import java.util.List;
import java.util.UUID;

/**
 * What every page of the hub shows right away: who calls the player into a lobby, and which friends are online.
 *
 * @param userId the player themselves, so that a page does not offer to be friends with them
 */
public record PlayerNews(UUID userId, List<GameCallDetails> calls, FriendList friends) {}
