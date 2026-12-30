package com.fitora.billing.service;

import java.util.Set;
import java.util.UUID;

import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Component;

import com.fitora.auth.api.CurrentUser;
import com.fitora.auth.api.Roles;

/** What billing needs to know about the signed-in user. */
@Component
public class BillingCaller {

    private final CurrentUser currentUser;

    public BillingCaller(CurrentUser currentUser) {
        this.currentUser = currentUser;
    }

    /** The staff user of the request; {@code null} outside one (e.g. a scheduled job). */
    public UUID userIdOrNull() {
        try {
            return currentUser.id();
        } catch (AuthenticationException notSignedIn) {
            return null;
        }
    }

    /**
     * The branches whose invoices the caller may list: a receptionist's assigned branches;
     * {@code null} (every branch) for the other roles.
     */
    public Set<UUID> invoiceListScope() {
        return currentUser.hasRole(Roles.RECEPTIONIST) ? Set.copyOf(currentUser.branchIds())
                : null;
    }
}
