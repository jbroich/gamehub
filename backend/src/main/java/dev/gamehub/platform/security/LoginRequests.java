package dev.gamehub.platform.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.stereotype.Component;

/** Sends players to Keycloak, on request directly to the deletion of their account. */
@Component
class LoginRequests implements OAuth2AuthorizationRequestResolver {

    private final DefaultOAuth2AuthorizationRequestResolver standard;

    LoginRequests(ClientRegistrationRepository registrations) {
        standard = new DefaultOAuth2AuthorizationRequestResolver(registrations, "/oauth2/authorization");
        standard.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request) {
        return withAction(standard.resolve(request), request);
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request, String registrationId) {
        return withAction(standard.resolve(request, registrationId), request);
    }

    private static OAuth2AuthorizationRequest withAction(OAuth2AuthorizationRequest login, HttpServletRequest request) {
        if (login == null || !"delete-account".equals(request.getParameter("action"))) {
            return login;
        }
        return OAuth2AuthorizationRequest.from(login)
                .additionalParameters(parameters -> parameters.put("kc_action", "delete_account"))
                .build();
    }
}
