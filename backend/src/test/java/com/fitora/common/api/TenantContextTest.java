package com.fitora.common.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;

class TenantContextTest {

    private static final UUID A = UUID.randomUUID();
    private static final UUID B = UUID.randomUUID();

    @Test
    void isEmptyOutsideAScope() {
        assertThat(TenantContext.currentTenantId()).isEmpty();
        assertThatThrownBy(TenantContext::requireTenantId)
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void bindsUntilTheScopeIsClosed() {
        try (TenantContext.Scope ignored = TenantContext.enter(A)) {
            assertThat(TenantContext.requireTenantId()).isEqualTo(A);
        }
        assertThat(TenantContext.currentTenantId()).isEmpty();
    }

    @Test
    void nestedScopesRestoreTheOuterTenant() {
        try (TenantContext.Scope outer = TenantContext.enter(A)) {
            try (TenantContext.Scope inner = TenantContext.enter(B)) {
                assertThat(TenantContext.requireTenantId()).isEqualTo(B);
            }
            assertThat(TenantContext.requireTenantId()).isEqualTo(A);
        }
        assertThat(TenantContext.currentTenantId()).isEmpty();
    }

    @Test
    void closingTwiceIsHarmless() {
        TenantContext.Scope outer = TenantContext.enter(A);
        TenantContext.Scope inner = TenantContext.enter(B);
        inner.close();
        inner.close();
        assertThat(TenantContext.requireTenantId()).isEqualTo(A);
        outer.close();
        assertThat(TenantContext.currentTenantId()).isEmpty();
    }

    @Test
    void isPerThread() throws Exception {
        try (TenantContext.Scope ignored = TenantContext.enter(A)) {
            boolean otherThreadSeesNone = CompletableFuture
                    .supplyAsync(() -> TenantContext.currentTenantId().isEmpty())
                    .get();
            assertThat(otherThreadSeesNone).isTrue();
        }
    }

    @Test
    void rejectsNull() {
        assertThatThrownBy(() -> TenantContext.enter(null))
                .isInstanceOf(NullPointerException.class);
    }
}
