package dev.gamehub.platform.security;

import dev.gamehub.platform.HubProperties;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.converter.FormHttpMessageConverter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.authority.mapping.GrantedAuthoritiesMapper;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientManager;
import org.springframework.security.oauth2.client.RefreshTokenOAuth2AuthorizedClientProvider;
import org.springframework.security.oauth2.client.endpoint.RestClientAuthorizationCodeTokenResponseClient;
import org.springframework.security.oauth2.client.endpoint.RestClientRefreshTokenTokenResponseClient;
import org.springframework.security.oauth2.client.http.OAuth2ErrorResponseErrorHandler;
import org.springframework.security.oauth2.client.oidc.authentication.OidcIdTokenDecoderFactory;
import org.springframework.security.oauth2.client.oidc.authentication.OidcIdTokenValidator;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizedClientManager;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.http.converter.OAuth2AccessTokenResponseHttpMessageConverter;
import org.springframework.security.oauth2.core.oidc.IdTokenClaimNames;
import org.springframework.security.oauth2.core.oidc.user.OidcUserAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtDecoderFactory;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.client.RestClient;

/** How the hub talks to Keycloak. The tokens stay in the session on the server, see ADR 002. */
@Configuration
class LoginConfiguration {

    static final String KEYCLOAK = "keycloak";

    private static final List<String> ROLES = List.of("PLAYER", "DEVELOPER", "ADMIN");

    /** Names all addresses, because the hub must also start while Keycloak is not available. */
    @Bean
    ClientRegistrationRepository clientRegistrations(HubProperties properties) {
        var keycloak = properties.keycloak();
        return new InMemoryClientRegistrationRepository(ClientRegistration.withRegistrationId(KEYCLOAK)
                .clientId(keycloak.clientId())
                .clientSecret(keycloak.clientSecret())
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri(properties.publicUrl() + "/login/oauth2/code/" + KEYCLOAK)
                .scope("openid")
                .issuerUri(keycloak.realmUrl().toString())
                .authorizationUri(keycloak.getEndpointUrl("auth"))
                .tokenUri(keycloak.getEndpointUrl("token"))
                .jwkSetUri(keycloak.getEndpointUrl("certs"))
                .userNameAttributeName(IdTokenClaimNames.SUB)
                .build());
    }

    @Bean
    OAuth2AuthorizedClientRepository authorizedClients() {
        return new HttpSessionOAuth2AuthorizedClientRepository();
    }

    @Bean
    RestClientAuthorizationCodeTokenResponseClient codeTokenClient(KeycloakClient keycloakClient) {
        var codeTokenClient = new RestClientAuthorizationCodeTokenResponseClient();
        codeTokenClient.setRestClient(createTokenRestClient(keycloakClient));
        return codeTokenClient;
    }

    /** Gets a new token as soon as the old one has expired. Spring Security then takes over the roles in it. */
    @Bean
    OAuth2AuthorizedClientManager tokenRefresh(
            ClientRegistrationRepository registrations,
            OAuth2AuthorizedClientRepository authorizedClients,
            KeycloakClient keycloakClient,
            ApplicationEventPublisher events,
            Clock clock) {
        var refreshTokenClient = new RestClientRefreshTokenTokenResponseClient();
        refreshTokenClient.setRestClient(createTokenRestClient(keycloakClient));
        var provider = new RefreshTokenOAuth2AuthorizedClientProvider();
        provider.setAccessTokenResponseClient(refreshTokenClient);
        provider.setApplicationEventPublisher(events);
        provider.setClock(clock);
        // The default of one minute is the whole lifetime of a token.
        provider.setClockSkew(Duration.ZERO);
        var manager = new DefaultOAuth2AuthorizedClientManager(registrations, authorizedClients);
        manager.setAuthorizedClientProvider(provider);
        return manager;
    }

    /** The default does the same, but without a time limit for getting the keys of Keycloak. */
    @Bean
    JwtDecoderFactory<ClientRegistration> tokenDecoders(
            ClientRegistrationRepository registrations, KeycloakClient keycloakClient) {
        var registration = registrations.findByRegistrationId(KEYCLOAK);
        var decoder = NimbusJwtDecoder.withJwkSetUri(
                        registration.getProviderDetails().getJwkSetUri())
                .restOperations(keycloakClient.createRestTemplate())
                .build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtTimestampValidator(), new OidcIdTokenValidator(registration)));
        decoder.setClaimSetConverter(OidcIdTokenDecoderFactory.createDefaultClaimTypeConverter());
        // Not a lambda, because tests replace it.
        return new JwtDecoderFactory<>() {
            @Override
            public JwtDecoder createDecoder(ClientRegistration context) {
                return decoder;
            }
        };
    }

    private static RestClient createTokenRestClient(KeycloakClient keycloakClient) {
        return keycloakClient
                .createRestClientBuilder()
                .configureMessageConverters(converters -> converters
                        .addCustomConverter(new FormHttpMessageConverter())
                        .addCustomConverter(new OAuth2AccessTokenResponseHttpMessageConverter()))
                .defaultStatusHandler(new OAuth2ErrorResponseErrorHandler())
                .build();
    }

    /** Only the roles of the hub count, whatever else Keycloak knows. */
    @Bean
    GrantedAuthoritiesMapper rolesFromKeycloak() {
        return authorities -> authorities.stream()
                .flatMap(authority -> authority instanceof OidcUserAuthority oidcAuthority
                        ? extractRoles(oidcAuthority.getIdToken().getClaim("roles"))
                        : Stream.empty())
                .collect(Collectors.toUnmodifiableSet());
    }

    private static Stream<GrantedAuthority> extractRoles(Object rolesClaim) {
        return rolesClaim instanceof List<?> roles
                ? ROLES.stream().filter(roles::contains).map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                : Stream.empty();
    }
}
