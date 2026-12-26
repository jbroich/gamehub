package dev.gamehub.session.gameapi;

import static org.assertj.core.api.Assertions.assertThat;

import org.apache.catalina.connector.Connector;
import org.junit.jupiter.api.Test;
import org.springframework.boot.tomcat.TomcatWebServer;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.util.unit.DataSize;

class GameApiConnectorTest {

    /** Otherwise the rules of the other port would refuse the result of a game, and it would not send it again. */
    @Test
    void requestsStillBelongToTheirPortWhileTheHubShutsDown() {
        var gameApiConnector = new GameApiConnector(new GameApiProperties(0, DataSize.ofKilobytes(1)));
        var webServerFactory = new TomcatServletWebServerFactory(0);
        gameApiConnector.customize(webServerFactory);
        var webServer = (TomcatWebServer) webServerFactory.getWebServer();
        webServer.start();
        try {
            var requestOfGame = createRequest(findGameApiPort(webServer));
            var requestOfPlayer = createRequest(webServer.getPort());
            assertThat(gameApiConnector.hasReceived(requestOfGame)).isTrue();
            assertThat(gameApiConnector.hasReceived(requestOfPlayer)).isFalse();

            webServer.stop();

            assertThat(gameApiConnector.hasReceived(requestOfGame)).isTrue();
            assertThat(gameApiConnector.hasReceived(requestOfPlayer)).isFalse();
        } finally {
            webServer.destroy();
        }
    }

    private static int findGameApiPort(TomcatWebServer webServer) {
        for (Connector connector : webServer.getTomcat().getService().findConnectors()) {
            if (connector.getLocalPort() != webServer.getPort()) return connector.getLocalPort();
        }
        throw new AssertionError("The second port is missing");
    }

    private static MockHttpServletRequest createRequest(int localPort) {
        var request = new MockHttpServletRequest();
        request.setLocalPort(localPort);
        return request;
    }
}
