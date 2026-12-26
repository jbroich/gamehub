package dev.gamehub.session.gameapi;

import jakarta.servlet.http.HttpServletRequest;
import org.apache.catalina.connector.Connector;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.stereotype.Component;

/**
 * Lets the web server of the hub listen on a second port, which only games can reach. Spring calls it before it starts
 * the web server.
 */
@Component
@EnableConfigurationProperties(GameApiProperties.class)
class GameApiConnector implements WebServerFactoryCustomizer<TomcatServletWebServerFactory> {

    private final Connector connector = new Connector();

    /** The configuration may leave the choice of the port to the operating system. */
    private volatile int openedPort;

    GameApiConnector(GameApiProperties properties) {
        connector.setPort(properties.port());
    }

    @Override
    public void customize(TomcatServletWebServerFactory webServerFactory) {
        webServerFactory.addAdditionalConnectors(connector);
    }

    /**
     * Whether a request came in through the port for games. The local port belongs to the connection itself, while the
     * port in {@code getServerPort} comes from a header that the caller can choose.
     */
    boolean hasReceived(HttpServletRequest request) {
        var currentPort = connector.getLocalPort();
        // While the hub shuts down, the connector has no port anymore, but still answers the last requests.
        if (currentPort > 0) openedPort = currentPort;
        return request.getLocalPort() == openedPort;
    }
}
