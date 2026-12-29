package dev.gamehub.registry.image;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param platforms every image has to support all of them, for example {@code linux/amd64}
 * @param timeout how long the hub waits for an image registry
 * @param imageRegistries the only registries the hub accepts images from and sends requests to
 * @param logins of the hub, for private images. Empty if there are none, see ADR 033.
 */
@Validated
@ConfigurationProperties("gamehub.registry")
public record RegistryProperties(
        @Positive int maxCpuMillis,
        @Positive int maxMemoryMib,
        @NotEmpty List<String> platforms,
        @NotNull Duration timeout,
        @NotEmpty List<@Valid ImageRegistry> imageRegistries,
        List<@Valid RegistryLogin> logins) {

    public RegistryProperties {
        logins = logins == null ? List.of() : List.copyOf(logins);
    }

    /**
     * @param name how manifests refer to it, for example {@code docker.io}
     * @param tokenUrl where to get a token for reading public images, or null if none is needed
     */
    public record ImageRegistry(
            @NotBlank String name, @NotNull URI apiUrl, URI tokenUrl) {}

    /**
     * Its own list instead of a part of {@link ImageRegistry}, because an environment variable can only replace a whole
     * list.
     *
     * @param registry the name of an allowed image registry
     */
    public record RegistryLogin(
            @NotBlank String registry,
            @NotBlank String username,
            @NotBlank String password) {

        /** Records print all their values, and the password must not end up in a log. */
        @Override
        public String toString() {
            return "RegistryLogin[" + username + " at " + registry + "]";
        }
    }

    /** The hub only exchanges a login for a token. A typo in the name would otherwise go unnoticed. */
    @AssertTrue(message = "every login needs an allowed image registry with a token-url")
    boolean isEveryLoginUsable() {
        return logins.stream()
                .allMatch(login -> findImageRegistry(login.registry())
                        .filter(imageRegistry -> imageRegistry.tokenUrl() != null)
                        .isPresent());
    }

    /** Empty if the image can run everywhere it has to. */
    public List<String> findMissingPlatforms(ResolvedImage image) {
        return platforms.stream()
                .filter(platform -> !image.platforms().contains(platform))
                .toList();
    }

    public Optional<ImageRegistry> findImageRegistry(String name) {
        return imageRegistries.stream()
                .filter(imageRegistry -> imageRegistry.name().equals(name))
                .findFirst();
    }

    public Optional<RegistryLogin> findLogin(ImageRegistry imageRegistry) {
        return logins.stream()
                .filter(login -> login.registry().equals(imageRegistry.name()))
                .findFirst();
    }
}
