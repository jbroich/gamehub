package dev.gamehub.orchestrator.kubernetes;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param namespace only for instances. The hub removes every instance in it that it does not know.
 * @param serviceAccountName what instances run as. It must not have any permissions.
 * @param imagePullSecretName contains the login for private images. Without it, only public ones start, see ADR 033.
 * @param ingressClassName which ingress controller leads to the instances
 * @param networkRulesImage contains a shell and "nc", for the check from ADR 021. With a digest, like every image.
 * @param networkRulesLimit how long the network rules may take before the instance counts as failed
 * @param connectionTimeout how long it may take to reach Kubernetes
 * @param answerTimeout how long Kubernetes may take to answer
 * @param reachabilityTimeout how long an instance may take to answer when the hub checks whether it is ready
 */
@Validated
@ConfigurationProperties("gamehub.kubernetes")
record KubernetesProperties(
        @NotBlank String namespace,
        @NotBlank String serviceAccountName,
        @NotBlank String imagePullSecretName,
        @NotBlank String ingressClassName,
        @NotNull @Pattern(regexp = ".+@sha256:[0-9a-f]{64}") String networkRulesImage,
        @NotNull Duration networkRulesLimit,
        @NotNull Duration connectionTimeout,
        @NotNull Duration answerTimeout,
        @NotNull Duration reachabilityTimeout) {}
