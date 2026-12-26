package dev.gamehub.support;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.web.util.HtmlUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Behaves like the browser of a player: keeps cookies, follows redirects and fills in the forms of Keycloak. */
public class Browser {

    /** The public address of the hub, also known to Keycloak. Requests to it go to the port of the test. */
    public static final String HUB = "http://localhost:5173";

    private static final JsonMapper JSON = new JsonMapper();
    private static final Pattern FORM = Pattern.compile("<form[^>]*action=\"([^\"]+)\"");

    private final HttpClient http = HttpClient.newHttpClient();
    private final Map<String, Map<String, String>> cookies = new HashMap<>();
    private final List<String> received = Collections.synchronizedList(new ArrayList<>());
    private int hubPort;
    private Page page;

    public Browser(int hubPort) {
        this.hubPort = hubPort;
    }

    public record Page(URI address, int status, String body, HttpResponse<String> response) {

        public JsonNode parseJson() {
            return JSON.readTree(body);
        }

        public String getCode() {
            return parseJson().path("code").asString();
        }
    }

    /** The same browser, but the hub now runs elsewhere, for example after a restart. */
    public void setHubPort(int newHubPort) {
        hubPort = newHubPort;
    }

    public Browser register(String username, String password) {
        openRegistration();
        submit(Map.of("username", username, "password", password, "password-confirm", password));
        return this;
    }

    public void openRegistration() {
        openLogin();
        var link = Pattern.compile("href=\"([^\"]*registration[^\"]*)\"").matcher(page.body());
        if (!link.find()) throw new AssertionError("No link to the registration");
        page = follow(get(page.address().resolve(HtmlUtils.htmlUnescape(link.group(1)))));
    }

    public Browser login(String username) {
        return login(username, username + "-local");
    }

    public Browser login(String username, String password) {
        openLogin();
        submit(Map.of("username", username, "password", password));
        return this;
    }

    public void openLogin() {
        page = follow(get(URI.create(HUB + "/oauth2/authorization/keycloak")));
    }

    public void open(String path) {
        page = follow(get(URI.create(HUB + path)));
    }

    /** Submits the form on the current page. */
    public void submit(Map<String, String> fields) {
        var form = FORM.matcher(page.body());
        if (!form.find()) throw new AssertionError("No form on " + page.address() + ":\n" + page.body());
        var content = fields.entrySet().stream()
                .map(field -> field.getKey() + "=" + URLEncoder.encode(field.getValue(), StandardCharsets.UTF_8))
                .collect(Collectors.joining("&"));
        var request = HttpRequest.newBuilder()
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString(content));
        page = follow(send(page.address().resolve(HtmlUtils.htmlUnescape(form.group(1))), request));
    }

    public Page getPage() {
        return page;
    }

    public Page callApi(String path) {
        return get(URI.create(HUB + path));
    }

    /** Like the frontend: with the origin of the hub and the CSRF token of the session. */
    public Page callApi(String method, String path, String jsonBody) {
        var csrf = callApi("/api/v1/me").parseJson().path("csrf");
        return callApi(
                method,
                path,
                jsonBody,
                Map.of(
                        "Origin",
                        HUB,
                        csrf.path("headerName").asString("X-CSRF-TOKEN"),
                        csrf.path("token").asString("none")));
    }

    public Page callApi(String method, String path, String jsonBody, Map<String, String> headers) {
        var request = HttpRequest.newBuilder()
                .method(method, jsonBody == null ? BodyPublishers.noBody() : BodyPublishers.ofString(jsonBody));
        if (jsonBody != null) request.header("Content-Type", "application/json");
        headers.forEach(request::header);
        return send(URI.create(HUB + path), request);
    }

    /** Several tabs that load at the same time. Returns the status of each answer. */
    public List<Integer> callApiInParallel(String path, int tabs) {
        return callInParallel(tabs, () -> callApi(path));
    }

    /** Sends the same request several times at once. Returns the status of each answer. */
    public List<Integer> callInParallel(int times, Supplier<Page> request) {
        var startBarrier = new CyclicBarrier(times);
        Callable<Integer> sendTogether = () -> {
            startBarrier.await();
            return request.get().status();
        };
        try (var threads = Executors.newFixedThreadPool(times)) {
            var statuses = new ArrayList<Integer>();
            for (var answer : threads.invokeAll(Collections.nCopies(times, sendTogether))) {
                statuses.add(answer.get());
            }
            return statuses;
        } catch (InterruptedException | ExecutionException exception) {
            throw new AssertionError(exception);
        }
    }

    public Page uploadFile(String path, byte[] content, String contentType) {
        var csrf = callApi("/api/v1/me").parseJson().path("csrf");
        var request = HttpRequest.newBuilder()
                .PUT(BodyPublishers.ofByteArray(content))
                .header("Content-Type", contentType)
                .header("Origin", HUB)
                .header(csrf.path("headerName").asString(), csrf.path("token").asString());
        return send(URI.create(HUB + path), request);
    }

    /** @param origin the page that connects, or null for a program that does not name one */
    public WebSocketConnection openWebSocket(String path, String origin) {
        var cookieHeader = getHubCookies().entrySet().stream()
                .map(cookie -> cookie.getKey() + "=" + cookie.getValue())
                .collect(Collectors.joining("; "));
        return new WebSocketConnection(http, URI.create("ws://localhost:" + hubPort + path), cookieHeader, origin);
    }

    public Map<String, String> getHubCookies() {
        return cookies.getOrDefault("localhost:" + 5173, Map.of());
    }

    /** Everything the hub ever sent to this browser: headers, addresses and contents. */
    public String getReceivedFromHub() {
        return String.join("\n", received);
    }

    private Page get(URI address) {
        return send(address, HttpRequest.newBuilder().GET());
    }

    /** Stops at the start page, which is not part of the backend yet. */
    private Page follow(Page current) {
        while (current.response().headers().firstValue("Location").isPresent()) {
            var target = current.address()
                    .resolve(current.response().headers().firstValue("Location").get());
            if (target.toString().startsWith(HUB + "/?") || target.toString().equals(HUB + "/")) {
                return new Page(target, 200, "", current.response());
            }
            current = get(target);
        }
        return current;
    }

    private Page send(URI address, HttpRequest.Builder request) {
        var isHub = address.toString().startsWith(HUB + "/");
        var site = address.getHost() + ":" + address.getPort();
        var jar = cookies.computeIfAbsent(site, key -> new HashMap<>());
        if (!jar.isEmpty()) {
            request.header(
                    "Cookie",
                    jar.entrySet().stream()
                            .map(cookie -> cookie.getKey() + "=" + cookie.getValue())
                            .collect(Collectors.joining("; ")));
        }
        var target = isHub ? URI.create(address.toString().replace(HUB, "http://localhost:" + hubPort)) : address;
        HttpResponse<String> response;
        try {
            response = http.send(request.uri(target).build(), BodyHandlers.ofString());
        } catch (IOException exception) {
            throw new AssertionError("Request to " + target + " failed", exception);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new AssertionError(exception);
        }
        for (var cookie : response.headers().allValues("Set-Cookie")) {
            var pair = cookie.split(";", 2)[0].split("=", 2);
            if (cookie.contains("Max-Age=0") || pair[1].isEmpty()) jar.remove(pair[0]);
            else jar.put(pair[0], pair[1]);
        }
        if (isHub) received.add(response.headers().map() + "\n" + response.body());
        return new Page(address, response.statusCode(), response.body(), response);
    }
}
