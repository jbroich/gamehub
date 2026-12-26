package dev.gamehub.orchestrator.docker;

import com.github.dockerjava.api.DockerClient;
import com.github.dockerjava.api.exception.ConflictException;
import com.github.dockerjava.api.exception.NotFoundException;
import com.github.dockerjava.api.exception.NotModifiedException;
import com.github.dockerjava.api.model.Capability;
import com.github.dockerjava.api.model.Container;
import com.github.dockerjava.api.model.HostConfig;
import com.github.dockerjava.api.model.LogConfig;
import com.github.dockerjava.api.model.RestartPolicy;
import dev.gamehub.orchestrator.GameInstanceOrchestrator;
import dev.gamehub.orchestrator.InstanceSnapshot;
import dev.gamehub.orchestrator.InstanceSpec;
import dev.gamehub.orchestrator.InstanceStartException;
import dev.gamehub.orchestrator.InstanceStartException.Reason;
import dev.gamehub.orchestrator.InstanceState;
import dev.gamehub.orchestrator.SessionId;
import java.net.URI;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Runs each instance as a container on the own machine, with the restrictions it also has in the cluster where Docker
 * offers them. Two are missing: instances have access to the internet, and they do not end on their own if the hub
 * never comes back.
 *
 * <p>Only the reconciler calls it, always from one thread at a time.
 */
class DockerOrchestrator implements GameInstanceOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(DockerOrchestrator.class);

    private static final String HUB_LABEL = "gamehub.dev/hub";
    private static final String SESSION_LABEL = "gamehub.dev/session";
    private static final String HEALTH_LABEL = "gamehub.dev/health-address";

    /**
     * A name is not enough, because the cluster cannot tell whether it stands for root. The group after the colon does
     * not matter.
     */
    private static final Pattern NON_ROOT_USER = Pattern.compile("0*[1-9][0-9]*(:.*)?");

    private static final long BYTES_PER_MEBIBYTE = 1024 * 1024;
    private static final long NANO_CPUS_PER_MILLI_CPU = 1_000_000;

    private final DockerClient dockerClient;
    private final ImageDownloads imageDownloads;
    private final ReachabilityCheck reachabilityCheck;
    private final DockerProperties properties;

    /** Once players could reach an instance, one slow answer of the game no longer matters. */
    private final Set<SessionId> readySessionIds = new HashSet<>();

    DockerOrchestrator(
            DockerClient dockerClient,
            ImageDownloads imageDownloads,
            ReachabilityCheck reachabilityCheck,
            DockerProperties properties) {
        this.dockerClient = dockerClient;
        this.imageDownloads = imageDownloads;
        this.reachabilityCheck = reachabilityCheck;
        this.properties = properties;
    }

    @Override
    public void ensureStarted(InstanceSpec spec) {
        var name = spec.sessionId().toInstanceName();
        if (!isContainerCreated(name)) {
            var image = createImageName(spec);
            var user = findImageUser(image);
            if (user.isEmpty()) {
                // The next run continues once the image is there.
                imageDownloads.startDownload(spec.sessionId(), image);
                return;
            }
            requireNonRootUser(image, user.get());
            createContainer(name, image, spec);
        }
        startContainer(name);
    }

    private boolean isContainerCreated(String name) {
        try {
            dockerClient.inspectContainerCmd(name).exec();
            return true;
        } catch (NotFoundException exception) {
            return false;
        }
    }

    /** With the digest instead of the tag, because somebody may have moved the tag since the approval. */
    private static String createImageName(InstanceSpec spec) {
        var reference = spec.imageReference();
        return reference.substring(0, reference.lastIndexOf(':')) + "@" + spec.imageDigest();
    }

    /** Returns nothing if the image is not on this machine, and an empty text if it runs as root. */
    private Optional<String> findImageUser(String image) {
        try {
            var configuration = dockerClient.inspectImageCmd(image).exec().getConfig();
            var user = configuration == null ? null : configuration.getUser();
            return Optional.of(user == null ? "" : user);
        } catch (NotFoundException exception) {
            return Optional.empty();
        }
    }

    private static void requireNonRootUser(String image, String user) {
        if (!NON_ROOT_USER.matcher(user).matches()) {
            throw new InstanceStartException(
                    Reason.IMAGE_UNAVAILABLE,
                    image + " runs as \"" + user + "\" instead of a user with a number other than 0");
        }
    }

    private void createContainer(String name, String image, InstanceSpec spec) {
        var memoryBytes = spec.memoryMib() * BYTES_PER_MEBIBYTE;
        var hostConfig = HostConfig.newHostConfig()
                .withNetworkMode(properties.network())
                .withReadonlyRootfs(true)
                .withTmpFs(Map.of("/tmp", ""))
                .withCapDrop(Capability.ALL)
                .withSecurityOpts(List.of("no-new-privileges"))
                .withNanoCPUs(spec.cpuMillis() * NANO_CPUS_PER_MILLI_CPU)
                .withMemory(memoryBytes)
                // The same number means that there is no additional swap.
                .withMemorySwap(memoryBytes)
                .withRestartPolicy(RestartPolicy.noRestart())
                // Docker Desktop knows this name on its own, Docker on Linux does not.
                .withExtraHosts("host.docker.internal:host-gateway")
                // A talkative game must not fill the disk.
                .withLogConfig(new LogConfig(LogConfig.LoggingType.JSON_FILE, Map.of("max-size", "10m")));
        try {
            dockerClient
                    .createContainerCmd(image)
                    .withName(name)
                    .withEnv(spec.environment().entrySet().stream()
                            .map(variable -> variable.getKey() + "=" + variable.getValue())
                            .toList())
                    .withLabels(createLabels(name, spec))
                    .withHostConfig(hostConfig)
                    .exec();
        } catch (ConflictException exception) {
            log.debug("{} exists already", name);
        }
    }

    private Map<String, String> createLabels(String name, InstanceSpec spec) {
        return Map.of(
                HUB_LABEL,
                properties.hubName(),
                SESSION_LABEL,
                spec.sessionId().value().toString(),
                HEALTH_LABEL,
                spec.publicAddress() + spec.healthEndpoint(),
                "traefik.enable",
                "true",
                "traefik.docker.network",
                properties.network(),
                "traefik.http.routers." + name + ".rule",
                "Host(`" + spec.publicAddress().getHost() + "`)",
                "traefik.http.services." + name + ".loadbalancer.server.port",
                String.valueOf(spec.port()));
    }

    private void startContainer(String name) {
        try {
            dockerClient.startContainerCmd(name).exec();
        } catch (NotModifiedException exception) {
            log.debug("{} is running already", name);
        }
    }

    @Override
    public void ensureStopped(SessionId sessionId) {
        imageDownloads.cancelDownload(sessionId);
        try {
            dockerClient
                    .removeContainerCmd(sessionId.toInstanceName())
                    .withForce(true)
                    .withRemoveVolumes(true)
                    .exec();
        } catch (NotFoundException exception) {
            log.debug("{} is gone already", sessionId.toInstanceName());
        } catch (ConflictException exception) {
            log.debug("{} is being removed already", sessionId.toInstanceName());
        }
    }

    @Override
    public List<InstanceSnapshot> listInstances() {
        // Before the containers. An image that arrives in between then counts as loading for one more run.
        var missingImages = imageDownloads.findMissingImages();
        var containers = dockerClient
                .listContainersCmd()
                .withShowAll(true)
                .withLabelFilter(Map.of(HUB_LABEL, properties.hubName()))
                .exec();

        var instances = new ArrayList<InstanceSnapshot>();
        missingImages.forEach((sessionId, isMissing) -> instances.add(
                new InstanceSnapshot(sessionId, isMissing ? InstanceState.IMAGE_UNAVAILABLE : InstanceState.STARTING)));
        updateReadySessions(containers);
        for (var container : containers) {
            var sessionId = parseSessionId(container);
            if (!missingImages.containsKey(sessionId)) {
                instances.add(new InstanceSnapshot(sessionId, findState(sessionId, container)));
            }
        }
        return instances;
    }

    private static SessionId parseSessionId(Container container) {
        return new SessionId(UUID.fromString(container.getLabels().get(SESSION_LABEL)));
    }

    private void updateReadySessions(List<Container> containers) {
        var healthAddresses = new HashMap<SessionId, URI>();
        var runningSessionIds = new HashSet<SessionId>();
        for (var container : containers) {
            if (!"running".equals(container.getState())) continue;
            var sessionId = parseSessionId(container);
            runningSessionIds.add(sessionId);
            if (!readySessionIds.contains(sessionId)) {
                healthAddresses.put(sessionId, URI.create(container.getLabels().get(HEALTH_LABEL)));
            }
        }
        readySessionIds.retainAll(runningSessionIds);
        readySessionIds.addAll(reachabilityCheck.findReachable(healthAddresses));
    }

    /**
     * Whether Docker already tried to start the container, for example with a command that does not exist. Docker then
     * remembers an exit code, although the game never ran.
     */
    private boolean wasStartRefused(Container container) {
        try {
            var exitCode = dockerClient
                    .inspectContainerCmd(container.getId())
                    .exec()
                    .getState()
                    .getExitCodeLong();
            return exitCode != null && exitCode != 0;
        } catch (NotFoundException exception) {
            return false;
        }
    }

    private InstanceState findState(SessionId sessionId, Container container) {
        return switch (container.getState()) {
            case "created" -> wasStartRefused(container) ? InstanceState.ENDED : InstanceState.INCOMPLETE;
            case "running", "paused", "restarting" ->
                readySessionIds.contains(sessionId) ? InstanceState.READY : InstanceState.STARTING;
            default -> InstanceState.ENDED;
        };
    }
}
