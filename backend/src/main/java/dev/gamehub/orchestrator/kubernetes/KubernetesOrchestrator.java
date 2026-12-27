package dev.gamehub.orchestrator.kubernetes;

import static dev.gamehub.orchestrator.kubernetes.InstanceResources.GAME_CONTAINER;
import static dev.gamehub.orchestrator.kubernetes.InstanceResources.HEALTH_ANNOTATION;
import static dev.gamehub.orchestrator.kubernetes.InstanceResources.SESSION_LABEL;

import dev.gamehub.orchestrator.GameInstanceOrchestrator;
import dev.gamehub.orchestrator.InstanceSnapshot;
import dev.gamehub.orchestrator.InstanceSpec;
import dev.gamehub.orchestrator.InstanceStartException;
import dev.gamehub.orchestrator.InstanceStartException.Reason;
import dev.gamehub.orchestrator.InstanceState;
import dev.gamehub.orchestrator.SessionId;
import dev.gamehub.orchestrator.adapter.ImagePullFailure;
import dev.gamehub.orchestrator.adapter.ReachabilityCheck;
import io.fabric8.kubernetes.api.model.ContainerStateWaiting;
import io.fabric8.kubernetes.api.model.ContainerStatus;
import io.fabric8.kubernetes.api.model.DeletionPropagation;
import io.fabric8.kubernetes.api.model.HasMetadata;
import io.fabric8.kubernetes.api.model.KubernetesResourceList;
import io.fabric8.kubernetes.api.model.Pod;
import io.fabric8.kubernetes.api.model.Secret;
import io.fabric8.kubernetes.client.KubernetesClient;
import io.fabric8.kubernetes.client.KubernetesClientException;
import io.fabric8.kubernetes.client.dsl.MixedOperation;
import io.fabric8.kubernetes.client.dsl.Resource;
import java.net.HttpURLConnection;
import java.net.URI;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Runs each instance as a pod with a Secret, a Service and an Ingress, all under the same name.
 *
 * <p>Only the reconciler calls it, always from one thread at a time.
 */
class KubernetesOrchestrator implements GameInstanceOrchestrator {

    private final KubernetesClient kubernetesClient;
    private final ReachabilityCheck reachabilityCheck;
    private final KubernetesProperties properties;
    private final InstanceResources instanceResources;

    KubernetesOrchestrator(
            KubernetesClient kubernetesClient, ReachabilityCheck reachabilityCheck, KubernetesProperties properties) {
        this.kubernetesClient = kubernetesClient;
        this.reachabilityCheck = reachabilityCheck;
        this.properties = properties;
        this.instanceResources = new InstanceResources(properties);
    }

    /** The pod comes before the rest, because it is the one that may not fit in anymore. */
    @Override
    public void ensureStarted(InstanceSpec spec) {
        var name = spec.sessionId().toInstanceName();
        try {
            var secret = ensureCreated(kubernetesClient.secrets(), name, () -> instanceResources.createSecret(spec));
            ensureCreated(kubernetesClient.pods(), name, () -> instanceResources.createPod(spec, secret));
            ensureCreated(kubernetesClient.services(), name, () -> instanceResources.createService(spec, secret));
            ensureCreated(
                    kubernetesClient.network().v1().ingresses(),
                    name,
                    () -> instanceResources.createIngress(spec, secret));
        } catch (KubernetesClientException exception) {
            if (isQuotaExhausted(exception)) {
                throw new InstanceStartException(Reason.CAPACITY_EXHAUSTED, exception.getMessage());
            }
            throw exception;
        }
    }

    /**
     * Looks first instead of just creating it. Kubernetes checks the quota before the name, so with an exhausted quota
     * it would refuse even what is already there.
     */
    private <Type extends HasMetadata, TypeList extends KubernetesResourceList<Type>> Type ensureCreated(
            MixedOperation<Type, TypeList, ? extends Resource<Type>> operation,
            String name,
            Supplier<Type> description) {
        var resources = operation.inNamespace(properties.namespace());
        var existing = resources.withName(name).get();
        return existing != null
                ? existing
                : resources.resource(description.get()).create();
    }

    /** Kubernetes has no code of its own for it, only this text. */
    private static boolean isQuotaExhausted(KubernetesClientException exception) {
        return exception.getCode() == HttpURLConnection.HTTP_FORBIDDEN
                && String.valueOf(exception.getMessage()).contains("exceeded quota");
    }

    @Override
    public void ensureStopped(SessionId sessionId) {
        kubernetesClient
                .secrets()
                .inNamespace(properties.namespace())
                .withName(sessionId.toInstanceName())
                // Keeps the Secret until everything it owns is gone.
                .withPropagationPolicy(DeletionPropagation.FOREGROUND)
                .delete();
    }

    @Override
    public List<InstanceSnapshot> listInstances() {
        var secrets = listBySession(kubernetesClient.secrets());
        var pods = listBySession(kubernetesClient.pods());
        var services = listBySession(kubernetesClient.services());
        var ingresses = listBySession(kubernetesClient.network().v1().ingresses());

        var readySessionIds = reachabilityCheck.findReady(findHealthAddresses(pods));
        var sessionIds = new HashSet<SessionId>();
        Stream.of(secrets, pods, services, ingresses).forEach(resources -> sessionIds.addAll(resources.keySet()));
        return sessionIds.stream()
                .map(sessionId -> {
                    var isComplete = services.containsKey(sessionId) && ingresses.containsKey(sessionId);
                    return new InstanceSnapshot(
                            sessionId,
                            isBeingRemoved(secrets.get(sessionId))
                                    ? InstanceState.ENDED
                                    : findState(
                                            Optional.ofNullable(pods.get(sessionId)),
                                            isComplete,
                                            readySessionIds.contains(sessionId)));
                })
                .toList();
    }

    private <Type extends HasMetadata, TypeList extends KubernetesResourceList<Type>>
            Map<SessionId, Type> listBySession(MixedOperation<Type, TypeList, ? extends Resource<Type>> operation) {
        return operation.inNamespace(properties.namespace()).withLabel(SESSION_LABEL).list().getItems().stream()
                .collect(Collectors.toMap(
                        resource -> new SessionId(UUID.fromString(
                                resource.getMetadata().getLabels().get(SESSION_LABEL))),
                        Function.identity()));
    }

    private static Map<SessionId, URI> findHealthAddresses(Map<SessionId, Pod> pods) {
        return pods.entrySet().stream()
                .filter(entry -> "Running".equals(entry.getValue().getStatus().getPhase()))
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        entry -> URI.create(
                                entry.getValue().getMetadata().getAnnotations().get(HEALTH_ANNOTATION))));
    }

    /** Without its Secret, Kubernetes removes the rest at any moment. */
    private static boolean isBeingRemoved(Secret secret) {
        return secret == null || secret.getMetadata().getDeletionTimestamp() != null;
    }

    private static InstanceState findState(Optional<Pod> pod, boolean isComplete, boolean isReady) {
        if (pod.isEmpty()) return InstanceState.INCOMPLETE;
        return switch (pod.get().getStatus().getPhase()) {
            case "Succeeded", "Failed" -> InstanceState.ENDED;
            case "Running" -> {
                if (!isComplete) yield InstanceState.INCOMPLETE;
                yield isReady ? InstanceState.READY : InstanceState.STARTING;
            }
            default -> {
                if (isImageUnavailable(pod.get())) yield InstanceState.IMAGE_UNAVAILABLE;
                yield isComplete ? InstanceState.STARTING : InstanceState.INCOMPLETE;
            }
        };
    }

    private static boolean isImageUnavailable(Pod pod) {
        return pod.getStatus().getContainerStatuses().stream()
                .filter(container -> GAME_CONTAINER.equals(container.getName()))
                .map(ContainerStatus::getState)
                .anyMatch(
                        state -> state != null && state.getWaiting() != null && isImageUnavailable(state.getWaiting()));
    }

    private static boolean isImageUnavailable(ContainerStateWaiting waiting) {
        var message = String.valueOf(waiting.getMessage());
        return switch (String.valueOf(waiting.getReason())) {
            case "ErrImagePull", "ImagePullBackOff" -> ImagePullFailure.isImageMissing(message);
            // Runs as root, or as a user whose number Kubernetes does not know.
            case "CreateContainerConfigError" -> message.contains("runAsNonRoot");
            default -> false;
        };
    }
}
