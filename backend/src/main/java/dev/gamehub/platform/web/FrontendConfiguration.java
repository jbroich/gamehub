package dev.gamehub.platform.web;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.function.RouterFunction;
import org.springframework.web.servlet.function.RouterFunctions;
import org.springframework.web.servlet.function.ServerResponse;

/**
 * Serves the built frontend, see ADR 009. During development, Vite does that instead. Spring Boot takes care of the
 * files that are neither a page nor listed here, such as fonts and images.
 */
@Configuration
class FrontendConfiguration implements WebMvcConfigurer {

    private static final ClassPathResource ENTRY_PAGE = new ClassPathResource("static/index.html");
    private static final MediaType HTML = new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8);

    /**
     * Every address leads to the same file, and the frontend shows the page. Never cached, because it names the scripts
     * of its version, which are gone after the next one.
     */
    @Bean
    RouterFunction<ServerResponse> frontendPages() {
        return RouterFunctions.route()
                .route(
                        request -> ENTRY_PAGE.exists() && FrontendRequests.isPageRequest(request.servletRequest()),
                        request -> ServerResponse.ok()
                                .contentType(HTML)
                                .cacheControl(CacheControl.noStore())
                                .body(ENTRY_PAGE))
                .build();
    }

    /** Their names contain a hash of the content, so a file with the same name never changes. */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/assets/**")
                .addResourceLocations("classpath:/static/assets/")
                .setCacheControl(
                        CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                // The time of the build says nothing about the content.
                .setUseLastModified(false);
    }
}
