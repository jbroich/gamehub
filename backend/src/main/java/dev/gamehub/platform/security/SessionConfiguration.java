package dev.gamehub.platform.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.BeanClassLoaderAware;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.ConversionService;
import org.springframework.core.convert.support.GenericConversionService;
import org.springframework.core.serializer.support.DeserializingConverter;
import org.springframework.core.serializer.support.SerializationFailedException;
import org.springframework.core.serializer.support.SerializingConverter;
import org.springframework.session.jdbc.PostgreSqlJdbcIndexedSessionRepositoryCustomizer;

@Configuration
class SessionConfiguration implements BeanClassLoaderAware {

    private static final Logger log = LoggerFactory.getLogger(SessionConfiguration.class);

    private ClassLoader classLoader;

    @Override
    public void setBeanClassLoader(ClassLoader classLoader) {
        this.classLoader = classLoader;
    }

    /** Otherwise one of two tabs that load right after the login fails, because both store the CSRF token. */
    @Bean
    PostgreSqlJdbcIndexedSessionRepositoryCustomizer parallelSessionUpdates() {
        return new PostgreSqlJdbcIndexedSessionRepositoryCustomizer();
    }

    /**
     * Sessions outlive deployments. If a new version cannot read what an old one stored, the player has to log in
     * again, instead of getting an error until the cookie is gone. Spring Session looks for this name.
     */
    @Bean
    ConversionService springSessionConversionService() {
        var deserializer = new DeserializingConverter(classLoader);
        var conversionService = new GenericConversionService();
        conversionService.addConverter(Object.class, byte[].class, new SerializingConverter());
        conversionService.addConverter(byte[].class, Object.class, bytes -> {
            try {
                return deserializer.convert(bytes);
            } catch (SerializationFailedException exception) {
                log.warn("Ignoring an unreadable session attribute");
                return null;
            }
        });
        return conversionService;
    }
}
