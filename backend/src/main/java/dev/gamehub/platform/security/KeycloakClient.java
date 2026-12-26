package dev.gamehub.platform.security;

import dev.gamehub.platform.HubProperties;
import java.net.http.HttpClient;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

/** Calls Keycloak with a time limit, so that its outage does not block the hub. */
@Component
class KeycloakClient {

    private final HubProperties.Keycloak keycloak;
    private final JdkClientHttpRequestFactory requestFactory;

    KeycloakClient(HubProperties properties) {
        keycloak = properties.keycloak();
        requestFactory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(keycloak.timeout()).build());
        requestFactory.setReadTimeout(keycloak.timeout());
    }

    RestClient.Builder createRestClientBuilder() {
        return RestClient.builder().requestFactory(requestFactory);
    }

    /** For parts of Spring Security that do not support RestClient. */
    RestTemplate createRestTemplate() {
        return new RestTemplate(requestFactory);
    }

    /**
     * Ends the login in Keycloak itself. The usual redirect would carry a token through the browser.
     *
     * @throws RestClientException if Keycloak did not confirm it
     */
    void endLogin(String refreshToken) {
        var form = new LinkedMultiValueMap<String, String>();
        form.set("client_id", keycloak.clientId());
        form.set("client_secret", keycloak.clientSecret());
        form.set("refresh_token", refreshToken);
        createRestClientBuilder()
                .build()
                .post()
                .uri(keycloak.getEndpointUrl("logout"))
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .toBodilessEntity();
    }
}
