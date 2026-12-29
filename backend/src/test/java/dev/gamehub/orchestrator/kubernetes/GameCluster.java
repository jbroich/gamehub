package dev.gamehub.orchestrator.kubernetes;

import dev.gamehub.support.ImageRegistryContainer;
import io.fabric8.kubernetes.api.model.LabelSelector;
import io.fabric8.kubernetes.api.model.LabelSelectorBuilder;
import io.fabric8.kubernetes.api.model.NamespaceBuilder;
import io.fabric8.kubernetes.api.model.Quantity;
import io.fabric8.kubernetes.api.model.ResourceQuotaBuilder;
import io.fabric8.kubernetes.api.model.SecretBuilder;
import io.fabric8.kubernetes.api.model.ServiceAccountBuilder;
import io.fabric8.kubernetes.api.model.authentication.TokenRequestBuilder;
import io.fabric8.kubernetes.api.model.networking.v1.NetworkPolicyBuilder;
import io.fabric8.kubernetes.api.model.rbac.PolicyRuleBuilder;
import io.fabric8.kubernetes.api.model.rbac.RoleBindingBuilder;
import io.fabric8.kubernetes.api.model.rbac.RoleBuilder;
import io.fabric8.kubernetes.client.Config;
import io.fabric8.kubernetes.client.ConfigBuilder;
import io.fabric8.kubernetes.client.KubernetesClient;
import io.fabric8.kubernetes.client.KubernetesClientBuilder;
import java.net.URI;
import java.time.Duration;
import java.util.Map;
import java.util.stream.Collectors;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.images.builder.Transferable;
import org.testcontainers.k3s.K3sContainer;
import org.testcontainers.utility.DockerImageName;

/** The same K3s version as on the server, together with its Traefik. */
class GameCluster extends K3sContainer {

    static final String GAME_ACCOUNT = "game";
    private static final String HUB_ACCOUNT = "hub";

    /** @param imageRegistriesByAlias with the names they have in the network */
    GameCluster(Map<String, ImageRegistryContainer> imageRegistriesByAlias, Network network) {
        super(DockerImageName.parse("rancher/k3s:v1.37.2-k3s1"));
        withNetwork(network);
        withCommand("server", "--tls-san=" + getHost());
        addExposedPorts(80);
        // For this machine and for the cluster, "localhost" is not the same.
        var mirrors = imageRegistriesByAlias.entrySet().stream()
                .map(entry -> "  \"localhost:%d\":\n    endpoint: [\"http://%s:5000\"]\n"
                        .formatted(entry.getValue().getMappedPort(5000), entry.getKey()))
                .collect(Collectors.joining());
        withCopyToContainer(Transferable.of("mirrors:\n" + mirrors), "/etc/rancher/k3s/registries.yaml");
        // Traefik is the last to start. It does not know any page yet.
        waitingFor(Wait.forHttp("/").forPort(80).forStatusCode(404).withStartupTimeout(Duration.ofMinutes(5)));
    }

    URI getTraefikAddress() {
        return URI.create("http://" + getHost() + ":" + getMappedPort(80));
    }

    KubernetesClient createAdminClient() {
        return new KubernetesClientBuilder()
                .withConfig(Config.fromKubeconfig(getKubeConfigYaml()))
                .build();
    }

    /** What the hub finds on the server: it may only touch instances, and those are locked in. */
    void createGamesNamespace(KubernetesClient adminClient, String namespace, Map<String, Quantity> quota) {
        adminClient
                .resource(new NamespaceBuilder()
                        .withNewMetadata()
                        .withName(namespace)
                        .addToLabels("pod-security.kubernetes.io/enforce", "restricted")
                        .endMetadata()
                        .build())
                .create();
        for (var account : new String[] {HUB_ACCOUNT, GAME_ACCOUNT}) {
            adminClient
                    .resource(new ServiceAccountBuilder()
                            .withNewMetadata()
                            .withName(account)
                            .withNamespace(namespace)
                            .endMetadata()
                            .build())
                    .create();
        }
        createHubRole(adminClient, namespace);
        if (!quota.isEmpty()) {
            adminClient
                    .resource(new ResourceQuotaBuilder()
                            .withNewMetadata()
                            .withName("games")
                            .withNamespace(namespace)
                            .endMetadata()
                            .withNewSpec()
                            .withHard(quota)
                            .endSpec()
                            .build())
                    .create();
        }
    }

    /** Like the one that gitops creates on the server. */
    void createPullSecret(
            KubernetesClient adminClient,
            String namespace,
            String name,
            ImageRegistryContainer imageRegistry,
            String username,
            String password) {
        adminClient
                .resource(new SecretBuilder()
                        .withNewMetadata()
                        .withName(name)
                        .withNamespace(namespace)
                        .endMetadata()
                        .withType("kubernetes.io/dockerconfigjson")
                        .addToStringData(".dockerconfigjson", """
                                {"auths":{"localhost:%d":{"username":"%s","password":"%s"}}}""".formatted(
                                        imageRegistry.getMappedPort(5000), username, password))
                        .build())
                .create();
    }

    /** Exactly the permissions from ARCHITECTURE.md 8.3. */
    private static void createHubRole(KubernetesClient adminClient, String namespace) {
        var verbs = new String[] {"create", "get", "list", "delete"};
        adminClient
                .resource(new RoleBuilder()
                        .withNewMetadata()
                        .withName(HUB_ACCOUNT)
                        .withNamespace(namespace)
                        .endMetadata()
                        .withRules(
                                new PolicyRuleBuilder()
                                        .withApiGroups("")
                                        .withResources("pods", "services", "secrets")
                                        .withVerbs(verbs)
                                        .build(),
                                new PolicyRuleBuilder()
                                        .withApiGroups("networking.k8s.io")
                                        .withResources("ingresses")
                                        .withVerbs(verbs)
                                        .build())
                        .build())
                .create();
        adminClient
                .resource(new RoleBindingBuilder()
                        .withNewMetadata()
                        .withName(HUB_ACCOUNT)
                        .withNamespace(namespace)
                        .endMetadata()
                        .withNewRoleRef("rbac.authorization.k8s.io", "Role", HUB_ACCOUNT)
                        .addNewSubject()
                        .withKind("ServiceAccount")
                        .withName(HUB_ACCOUNT)
                        .withNamespace(namespace)
                        .endSubject()
                        .build())
                .create();
    }

    /** Instances may only be called by Traefik and may only look up names. */
    void lockInstances(KubernetesClient adminClient, String namespace) {
        adminClient
                .resource(new NetworkPolicyBuilder()
                        .withNewMetadata()
                        .withName("games")
                        .withNamespace(namespace)
                        .endMetadata()
                        .withNewSpec()
                        .withNewPodSelector()
                        .endPodSelector()
                        .withPolicyTypes("Ingress", "Egress")
                        .addNewIngress()
                        .addNewFrom()
                        .withNamespaceSelector(selectLabel("kubernetes.io/metadata.name", "kube-system"))
                        .withPodSelector(selectLabel("app.kubernetes.io/name", "traefik"))
                        .endFrom()
                        .endIngress()
                        .addNewEgress()
                        .addNewTo()
                        .withNamespaceSelector(selectLabel("kubernetes.io/metadata.name", "kube-system"))
                        .withPodSelector(selectLabel("k8s-app", "kube-dns"))
                        .endTo()
                        .endEgress()
                        .endSpec()
                        .build())
                .create();
    }

    private static LabelSelector selectLabel(String name, String value) {
        return new LabelSelectorBuilder().addToMatchLabels(name, value).build();
    }

    /** Signs in as the hub, with the token that a pod of the hub would get. */
    Config createHubConnection(KubernetesClient adminClient, String namespace) {
        var token = adminClient
                .serviceAccounts()
                .inNamespace(namespace)
                .withName(HUB_ACCOUNT)
                .tokenRequest(new TokenRequestBuilder()
                        .withNewSpec()
                        .withExpirationSeconds(3600L)
                        .endSpec()
                        .build())
                .getStatus()
                .getToken();
        var adminConnection = adminClient.getConfiguration();
        return new ConfigBuilder(Config.empty())
                .withMasterUrl(adminConnection.getMasterUrl())
                .withCaCertData(adminConnection.getCaCertData())
                .withOauthToken(token)
                .build();
    }
}
