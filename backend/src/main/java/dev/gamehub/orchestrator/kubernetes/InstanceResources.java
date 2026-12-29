package dev.gamehub.orchestrator.kubernetes;

import dev.gamehub.orchestrator.InstanceSpec;
import io.fabric8.kubernetes.api.model.ContainerBuilder;
import io.fabric8.kubernetes.api.model.EnvVar;
import io.fabric8.kubernetes.api.model.LocalObjectReference;
import io.fabric8.kubernetes.api.model.ObjectMeta;
import io.fabric8.kubernetes.api.model.ObjectMetaBuilder;
import io.fabric8.kubernetes.api.model.OwnerReference;
import io.fabric8.kubernetes.api.model.OwnerReferenceBuilder;
import io.fabric8.kubernetes.api.model.Pod;
import io.fabric8.kubernetes.api.model.PodBuilder;
import io.fabric8.kubernetes.api.model.Quantity;
import io.fabric8.kubernetes.api.model.ResourceRequirements;
import io.fabric8.kubernetes.api.model.ResourceRequirementsBuilder;
import io.fabric8.kubernetes.api.model.Secret;
import io.fabric8.kubernetes.api.model.SecretBuilder;
import io.fabric8.kubernetes.api.model.SecurityContextBuilder;
import io.fabric8.kubernetes.api.model.Service;
import io.fabric8.kubernetes.api.model.ServiceBuilder;
import io.fabric8.kubernetes.api.model.networking.v1.Ingress;
import io.fabric8.kubernetes.api.model.networking.v1.IngressBuilder;
import java.util.List;
import java.util.Map;

/**
 * Describes everything an instance consists of. The Secret owns the rest, so that Kubernetes removes all of it together
 * with the Secret.
 */
class InstanceResources {

    /**
     * On everything that belongs to an instance. Never "app.kubernetes.io/instance", because Argo CD would take the
     * instance for its own and remove it.
     */
    static final String SESSION_LABEL = "gamehub.dev/session";

    static final String HEALTH_ANNOTATION = "gamehub.dev/health-address";
    static final String GAME_CONTAINER = "game";

    /** Asks for less than the limit, because games are idle most of the time and share the processor well. */
    private static final int CPU_LIMIT_PER_REQUEST = 10;

    /**
     * The network rules only take effect a moment after the start. The Kubernetes API is forbidden for games, so they do
     * as soon as it can no longer be reached. See ADR 021.
     */
    private static final String WAIT_FOR_NETWORK_RULES = """
            set -eu
            end=$(( $(date +%s) + LIMIT_SECONDS ))
            while nc -w 1 "$KUBERNETES_SERVICE_HOST" "$KUBERNETES_SERVICE_PORT" < /dev/null > /dev/null 2>&1; do
              if [ "$(date +%s)" -ge "$end" ]; then echo "The network rules do not work"; exit 1; fi
              sleep 0.05
            done
            """;

    private final KubernetesProperties properties;

    InstanceResources(KubernetesProperties properties) {
        this.properties = properties;
    }

    /** With the variables, because one of them is the instance token. Everybody who may see pods could read it there. */
    Secret createSecret(InstanceSpec spec) {
        return new SecretBuilder()
                .withMetadata(createMetadata(spec).build())
                .withStringData(spec.environment())
                .build();
    }

    Pod createPod(InstanceSpec spec, Secret secret) {
        var name = spec.sessionId().toInstanceName();
        // The game itself is not asked by Kubernetes whether it is healthy. One slow answer would cut the players off.
        return new PodBuilder()
                .withMetadata(createMetadata(spec)
                        .withOwnerReferences(createOwnerReference(secret))
                        .withAnnotations(Map.of(HEALTH_ANNOTATION, spec.publicAddress() + spec.healthEndpoint()))
                        .build())
                .withNewSpec()
                .withRestartPolicy("Never")
                .withActiveDeadlineSeconds(spec.maxLifetime().toSeconds())
                // Whoever stops an instance does not need it anymore. Zero would only pretend that it is gone.
                .withTerminationGracePeriodSeconds(1L)
                .withServiceAccountName(properties.serviceAccountName())
                .withAutomountServiceAccountToken(false)
                .withImagePullSecrets(createImagePullSecrets(spec))
                // Would tell the game the names and addresses of the other instances.
                .withEnableServiceLinks(false)
                .withNewSecurityContext()
                .withRunAsNonRoot(true)
                .withNewSeccompProfile()
                .withType("RuntimeDefault")
                .endSeccompProfile()
                .endSecurityContext()
                .withInitContainers(new ContainerBuilder()
                        .withName("wait-for-network-rules")
                        .withImage(properties.networkRulesImage())
                        .withCommand("sh", "-c", WAIT_FOR_NETWORK_RULES)
                        .withEnv(new EnvVar(
                                "LIMIT_SECONDS",
                                String.valueOf(properties.networkRulesLimit().toSeconds()),
                                null))
                        .withSecurityContext(createSecurityContextBuilder()
                                // The image itself would run as root.
                                .withRunAsUser(1000L)
                                .build())
                        // Runs before the game, so the same numbers need no additional room.
                        .withResources(createResourceRequirements(spec))
                        .build())
                .withContainers(new ContainerBuilder()
                        .withName(GAME_CONTAINER)
                        .withImage(spec.toImageName())
                        .addNewEnvFrom()
                        .withNewSecretRef(name, false)
                        .endEnvFrom()
                        .addNewPort()
                        .withContainerPort(spec.port())
                        .endPort()
                        .withSecurityContext(createSecurityContextBuilder().build())
                        .withResources(createResourceRequirements(spec))
                        .addNewVolumeMount()
                        .withName("tmp")
                        .withMountPath("/tmp")
                        .endVolumeMount()
                        .build())
                .addNewVolume()
                .withName("tmp")
                // Counts as memory of the game, so that it cannot fill the disk.
                .withNewEmptyDir()
                .withMedium("Memory")
                .endEmptyDir()
                .endVolume()
                .endSpec()
                .build();
    }

    /**
     * Only for private images. If a registry refuses a login, Kubernetes does not try without it, so an expired one
     * would also stop games with public images.
     */
    private List<LocalObjectReference> createImagePullSecrets(InstanceSpec spec) {
        return spec.hasPrivateImage() ? List.of(new LocalObjectReference(properties.imagePullSecretName())) : List.of();
    }

    private static SecurityContextBuilder createSecurityContextBuilder() {
        return new SecurityContextBuilder()
                .withAllowPrivilegeEscalation(false)
                .withReadOnlyRootFilesystem(true)
                .withNewCapabilities()
                .withDrop("ALL")
                .endCapabilities();
    }

    private static ResourceRequirements createResourceRequirements(InstanceSpec spec) {
        var memory = new Quantity(spec.memoryMib() + "Mi");
        return new ResourceRequirementsBuilder()
                .withLimits(Map.of("cpu", new Quantity(spec.cpuMillis() + "m"), "memory", memory))
                .withRequests(Map.of(
                        "cpu",
                        new Quantity(Math.ceilDiv(spec.cpuMillis(), CPU_LIMIT_PER_REQUEST) + "m"),
                        "memory",
                        memory))
                .build();
    }

    Service createService(InstanceSpec spec, Secret secret) {
        return new ServiceBuilder()
                .withMetadata(createMetadata(spec)
                        .withOwnerReferences(createOwnerReference(secret))
                        .build())
                .withNewSpec()
                .withSelector(createLabels(spec))
                .addNewPort()
                .withPort(spec.port())
                .endPort()
                .endSpec()
                .build();
    }

    /** Without a certificate of its own: Traefik uses the one for all instances, and games never get access to it. */
    Ingress createIngress(InstanceSpec spec, Secret secret) {
        return new IngressBuilder()
                .withMetadata(createMetadata(spec)
                        .withOwnerReferences(createOwnerReference(secret))
                        .build())
                .withNewSpec()
                .withIngressClassName(properties.ingressClassName())
                .addNewRule()
                .withHost(spec.publicAddress().getHost())
                .withNewHttp()
                .addNewPath()
                .withPath("/")
                .withPathType("Prefix")
                .withNewBackend()
                .withNewService()
                .withName(spec.sessionId().toInstanceName())
                .withNewPort()
                .withNumber(spec.port())
                .endPort()
                .endService()
                .endBackend()
                .endPath()
                .endHttp()
                .endRule()
                .endSpec()
                .build();
    }

    private static ObjectMetaBuilder createMetadata(InstanceSpec spec) {
        return new ObjectMetaBuilder(new ObjectMeta())
                .withName(spec.sessionId().toInstanceName())
                .withLabels(createLabels(spec));
    }

    private static Map<String, String> createLabels(InstanceSpec spec) {
        return Map.of(SESSION_LABEL, spec.sessionId().value().toString());
    }

    private static OwnerReference createOwnerReference(Secret secret) {
        return new OwnerReferenceBuilder()
                .withApiVersion("v1")
                .withKind("Secret")
                .withName(secret.getMetadata().getName())
                .withUid(secret.getMetadata().getUid())
                // The Secret only disappears once the rest is gone.
                .withBlockOwnerDeletion(true)
                .build();
    }
}
