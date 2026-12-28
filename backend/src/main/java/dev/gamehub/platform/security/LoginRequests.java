package dev.gamehub.platform.security;

import jakarta.servlet.http.HttpServletRequest;
import java.util.HashMap;
import java.util.Set;
import java.util.regex.Pattern;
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
    private static final Pattern RETURN_PATHS = Pattern.compile("/(join|calls|games)/[A-Za-z0-9-]{1,100}");
    private static final String RETURN_PATH = LoginRequests.class.getName() + ".returnPath";

    private final DefaultOAuth2AuthorizationRequestResolver standardResolver;

    LoginRequests(ClientRegistrationRepository registrations) {
        standardResolver = new DefaultOAuth2AuthorizationRequestResolver(registrations, "/oauth2/authorization");
        standardResolver.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request) {
        return prepareLogin(standardResolver.resolve(request), request);
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request, String registrationId) {
        return prepareLogin(standardResolver.resolve(request, registrationId), request);
    }

    private static OAuth2AuthorizationRequest prepareLogin(
            OAuth2AuthorizationRequest authorizationRequest, HttpServletRequest request) {
        // Spring Security asks for every request, but only answers for the address that starts a login.
        if (authorizationRequest == null) return null;
        rememberReturnPath(request);
        return addWishes(authorizationRequest, request);
    }

    /** Only known pages of the hub, otherwise a link could lead players to a fake page after the login. */
    private static void rememberReturnPath(HttpServletRequest request) {
        var returnPath = request.getParameter("returnTo");
        var isAllowed = returnPath != null && RETURN_PATHS.matcher(returnPath).matches();
        // Also forgets the one from an earlier login that was never completed.
        request.getSession().setAttribute(RETURN_PATH, isAllowed ? returnPath : null);
    }

    /** Where the player wanted to go before the login, usually the start page. */
    String getReturnPath(HttpServletRequest request) {
        var returnPath = request.getSession().getAttribute(RETURN_PATH);
        request.getSession().removeAttribute(RETURN_PATH);
        return returnPath == null ? "/" : returnPath.toString();
    }

    /** Only known values reach Keycloak. */
    private static OAuth2AuthorizationRequest addWishes(
            OAuth2AuthorizationRequest authorizationRequest, HttpServletRequest request) {
        var parameters = new HashMap<String, Object>();
        if ("delete-account".equals(request.getParameter("action"))) parameters.put("kc_action", "delete_account");
        var language = request.getParameter("language");
        if (language != null && LANGUAGES.contains(language)) parameters.put("ui_locales", language);
        return OAuth2AuthorizationRequest.from(authorizationRequest)
                .additionalParameters(additionalParameters -> additionalParameters.putAll(parameters))
                .build();
    }
}
