package dev.gamehub.registry.image;

import jakarta.validation.Valid;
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
 */
@Validated
@ConfigurationProperties("gamehub.registry")
public record RegistryProperties(
        @Positive int maxCpuMillis,
        @Positive int maxMemoryMib,
        @NotEmpty List<String> platforms,
        @NotNull Duration timeout,
        @NotEmpty List<@Valid ImageRegistry> imageRegistries) {

    /**
     * @param name how manifests refer to it, for example {@code docker.io}
     * @param tokenUrl where to get a token for reading public images, or null if none is needed
     */
    public record ImageRegistry(
            @NotBlank String name, @NotNull URI apiUrl, URI tokenUrl) {}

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
}
