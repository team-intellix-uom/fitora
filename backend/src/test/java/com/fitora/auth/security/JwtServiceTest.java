package com.fitora.auth.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import com.fitora.auth.api.Roles;
import com.fitora.auth.config.AuthProperties;

class JwtServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-24T04:00:00Z");
    private static final String SECRET = "a-secret-of-more-than-thirty-two-bytes";
    private static final AuthPrincipal TRAINER = new AuthPrincipal(UUID.randomUUID(),
            UUID.randomUUID(), Roles.TRAINER, List.of(UUID.randomUUID(), UUID.randomUUID()));

    private static JwtService service(String secret, Instant now, String... profiles) {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles(profiles);
        return new JwtService(new AuthProperties(secret, "http://localhost:5173",
                Duration.ofMinutes(15), Duration.ofDays(7), true), environment,
                Clock.fixed(now, ZoneOffset.UTC));
    }

    @Test
    void readsBackWhatItIssued() {
        JwtService jwt = service(SECRET, NOW);
        AuthPrincipal admin =
                new AuthPrincipal(UUID.randomUUID(), null, Roles.SUPER_ADMIN, List.of());
        assertThat(jwt.read(jwt.issue(TRAINER))).contains(TRAINER);
        assertThat(jwt.read(jwt.issue(admin))).contains(admin);
    }

    @Test
    void carriesOnlyTheDocumentedClaims() {
        String payload = new String(Base64.getUrlDecoder()
                .decode(service(SECRET, NOW).issue(TRAINER).split("\\.")[1]),
                StandardCharsets.UTF_8);
        assertThat(payload).contains("\"sub\":", "\"tid\":", "\"role\":\"TRAINER\"",
                "\"branches\":[", "\"iat\":", "\"exp\":");
        assertThat(payload.split("\":").length - 1).isEqualTo(6);
    }

    @Test
    void expiresAfterFifteenMinutes() {
        String token = service(SECRET, NOW).issue(TRAINER);
        assertThat(service(SECRET, NOW.plusSeconds(899)).read(token)).isPresent();
        assertThat(service(SECRET, NOW.plusSeconds(901)).read(token)).isEmpty();
    }

    @Test
    void rejectsForeignAndTamperedTokens() {
        JwtService jwt = service(SECRET, NOW);
        String token = jwt.issue(TRAINER);
        String[] parts = token.split("\\.");
        String owner = Base64.getUrlEncoder().withoutPadding().encodeToString(
                new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8)
                        .replace("TRAINER", "OWNER").getBytes(StandardCharsets.UTF_8));
        String none = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\"}".getBytes(StandardCharsets.UTF_8));

        assertThat(service(SECRET + "x", NOW).read(token)).isEmpty();
        assertThat(jwt.read(parts[0] + "." + owner + "." + parts[2])).isEmpty();
        assertThat(jwt.read(none + "." + owner + ".")).isEmpty();
        assertThat(jwt.read("nonsense")).isEmpty();
        assertThat(jwt.read("")).isEmpty();
    }

    @Test
    void needsASecretExceptInDev() {
        assertThatThrownBy(() -> service("", NOW)).hasMessageContaining("JWT_SECRET");
        assertThatThrownBy(() -> service("too-short", NOW, "dev"))
                .hasMessageContaining("JWT_SECRET");
        JwtService dev = service("", NOW, "dev");
        assertThat(dev.read(dev.issue(TRAINER))).contains(TRAINER);
    }
}
