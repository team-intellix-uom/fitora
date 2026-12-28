package com.fitora.auth.security;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

import com.fitora.auth.api.Roles;
import com.fitora.auth.config.AuthProperties;
import com.nimbusds.jose.jwk.source.ImmutableSecret;

/**
 * Access tokens: HS256 JWTs with {@code sub} (user id), {@code tid} (gym; left out for a super
 * admin), {@code role} and {@code branches}.
 */
@Service
public class JwtService {

    private static final Logger LOG = LoggerFactory.getLogger(JwtService.class);
    private static final int MIN_SECRET_BYTES = 32;

    private final NimbusJwtEncoder encoder;
    private final NimbusJwtDecoder decoder;
    private final Duration ttl;
    private final Clock clock;

    public JwtService(AuthProperties properties, Environment environment, Clock clock) {
        SecretKey key = key(properties.jwtSecret(), environment.acceptsProfiles(Profiles.of("dev")));
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        this.decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        JwtTimestampValidator timestamps = new JwtTimestampValidator(Duration.ZERO);
        timestamps.setClock(clock);
        this.decoder.setJwtValidator(timestamps);
        this.ttl = properties.accessTokenTtl();
        this.clock = clock;
    }

    private static SecretKey key(String secret, boolean dev) {
        byte[] bytes = secret == null ? new byte[0] : secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length == 0 && dev) {
            LOG.info("JWT_SECRET is not set: using a random one until the next restart (dev)");
            bytes = new byte[MIN_SECRET_BYTES];
            new SecureRandom().nextBytes(bytes);
        }
        if (bytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("Set JWT_SECRET (fitora.auth.jwt-secret) to at least "
                    + MIN_SECRET_BYTES + " bytes, or run with profile \"dev\"");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    public Duration ttl() {
        return ttl;
    }

    public String issue(AuthPrincipal principal) {
        Instant now = clock.instant();
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .subject(principal.userId().toString())
                .issuedAt(now)
                .expiresAt(now.plus(ttl))
                .claim("role", principal.role().name())
                .claim("branches", principal.branchIds().stream().map(UUID::toString).toList());
        if (principal.tenantId() != null) {
            claims.claim("tid", principal.tenantId().toString());
        }
        return encoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims.build())).getTokenValue();
    }

    /** Whose token this is; empty when it is malformed, not ours or expired. */
    public Optional<AuthPrincipal> read(String token) {
        try {
            Jwt jwt = decoder.decode(token);
            String tid = jwt.getClaimAsString("tid");
            Roles role = Roles.valueOf(jwt.getClaimAsString("role"));
            if ((tid == null) != (role == Roles.SUPER_ADMIN)) {
                return Optional.empty();
            }
            List<UUID> branches = jwt.getClaimAsStringList("branches").stream()
                    .map(UUID::fromString).toList();
            return Optional.of(new AuthPrincipal(UUID.fromString(jwt.getSubject()),
                    tid == null ? null : UUID.fromString(tid), role, branches));
        } catch (JwtException | IllegalArgumentException | NullPointerException e) {
            return Optional.empty();
        }
    }
}
