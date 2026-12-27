package dev.gamehub.orchestrator.docker;

import com.github.dockerjava.api.DockerClient;
import com.github.dockerjava.api.async.ResultCallback;
import com.github.dockerjava.api.exception.NotFoundException;
import com.github.dockerjava.api.model.AuthConfig;
import com.github.dockerjava.api.model.PullResponseItem;
import dev.gamehub.orchestrator.SessionId;
import dev.gamehub.orchestrator.adapter.ImagePullFailure;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Loads images in the background, because that may take minutes. Only in memory: after a restart of the hub, the
 * reconciler asks for the image again, and Docker continues with what it already has.
 */
class ImageDownloads {

    private static final Logger log = LoggerFactory.getLogger(ImageDownloads.class);

    private final DockerClient dockerClient;
    private final Map<SessionId, Download> downloadsBySessionId = new ConcurrentHashMap<>();

    ImageDownloads(DockerClient dockerClient) {
        this.dockerClient = dockerClient;
    }

    /** Does nothing if the image is already on its way, or if it is certain that it does not exist. */
    void startDownload(SessionId sessionId, String image) {
        var download = new Download(sessionId, image);
        if (downloadsBySessionId.putIfAbsent(sessionId, download) != null) return;
        log.info("Loading {} for {}", image, sessionId.toInstanceName());
        // Images are public. Without this, Docker would get whatever login it finds on this machine, and registries
        // refuse even public images if a login has expired.
        dockerClient.pullImageCmd(image).withAuthConfig(new AuthConfig()).exec(download);
    }

    /** Also forgets a failure. */
    void cancelDownload(SessionId sessionId) {
        var download = downloadsBySessionId.remove(sessionId);
        if (download != null) download.stop();
    }

    /** All downloads that are not finished, and whether their image is missing. */
    Map<SessionId, Boolean> findMissingImages() {
        return downloadsBySessionId.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, download -> download.getValue().isImageMissing));
    }

    /** Docker calls it from a thread of its own. */
    private class Download extends ResultCallback.Adapter<PullResponseItem> {

        private final SessionId sessionId;
        private final String image;
        private volatile boolean isImageMissing;
        private volatile String errorMessage;

        Download(SessionId sessionId, String image) {
            this.sessionId = sessionId;
            this.image = image;
        }

        /** An error can also arrive in the middle of a download that began well. */
        @Override
        public void onNext(PullResponseItem item) {
            if (item.getErrorDetail() != null)
                errorMessage = item.getErrorDetail().getMessage();
        }

        @Override
        public void onComplete() {
            if (errorMessage == null) {
                downloadsBySessionId.remove(sessionId, this);
            } else {
                handleFailure(errorMessage, ImagePullFailure.isImageMissing(errorMessage));
            }
            super.onComplete();
        }

        @Override
        public void onError(Throwable failure) {
            var message = String.valueOf(failure.getMessage());
            handleFailure(message, failure instanceof NotFoundException || ImagePullFailure.isImageMissing(message));
            super.onError(failure);
        }

        private void handleFailure(String message, boolean isMissing) {
            // Nobody waits for it anymore.
            if (downloadsBySessionId.get(sessionId) != this) return;
            log.warn("Could not load {}: {}", image, message);
            if (isMissing) isImageMissing = true;
            else downloadsBySessionId.remove(sessionId, this);
        }

        void stop() {
            try {
                close();
            } catch (IOException exception) {
                log.debug("Could not stop loading {}", image, exception);
            }
        }
    }
}
