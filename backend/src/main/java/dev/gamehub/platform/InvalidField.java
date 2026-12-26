package dev.gamehub.platform;

/**
 * One reason why a request was refused.
 *
 * @param field where the problem is, for example {@code resources.cpu}
 * @param message for the person who sent the request
 */
public record InvalidField(String field, String message) {}
