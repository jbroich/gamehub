package dev.gamehub.platform.security;

import jakarta.servlet.http.HttpServletRequest;
import java.util.HashMap;
import java.util.Set;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.stereotype.Component;

/** Sends players to Keycloak, on request in their language and directly to the deletion of their account. */
@Component
class LoginRequests implements OAuth2AuthorizationRequestResolver {

    private static final Set<String> LANGUAGES = Set.of("de", "en");

    private final DefaultOAuth2AuthorizationRequestResolver standardResolver;

    LoginRequests(ClientRegistrationRepository registrations) {
        standardResolver = new DefaultOAuth2AuthorizationRequestResolver(registrations, "/oauth2/authorization");
        standardResolver.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request) {
        return addWishes(standardResolver.resolve(request), request);
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request, String registrationId) {
        return addWishes(standardResolver.resolve(request, registrationId), request);
    }

    /** Only known values reach Keycloak. */
    private static OAuth2AuthorizationRequest addWishes(
            OAuth2AuthorizationRequest authorizationRequest, HttpServletRequest request) {
        if (authorizationRequest == null) return null;
        var parameters = new HashMap<String, Object>();
        if ("delete-account".equals(request.getParameter("action"))) parameters.put("kc_action", "delete_account");
        var language = request.getParameter("language");
        if (language != null && LANGUAGES.contains(language)) parameters.put("ui_locales", language);
        return OAuth2AuthorizationRequest.from(authorizationRequest)
                .additionalParameters(additionalParameters -> additionalParameters.putAll(parameters))
                .build();
    }
}
