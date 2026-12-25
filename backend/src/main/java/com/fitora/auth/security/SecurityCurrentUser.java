package com.fitora.auth.security;

import java.util.List;
import java.util.UUID;

import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import com.fitora.auth.api.CurrentUser;
import com.fitora.auth.api.Roles;
import com.fitora.auth.domain.Account;
import com.fitora.auth.service.AccountService;

/** {@link CurrentUser} from the security context. */
@Component
public class SecurityCurrentUser implements CurrentUser {

    private final AccountService accounts;

    public SecurityCurrentUser(AccountService accounts) {
        this.accounts = accounts;
    }

    /** @throws org.springframework.security.core.AuthenticationException nobody is signed in */
    public AuthPrincipal principal() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof AuthPrincipal p) {
            return p;
        }
        throw signInNeeded();
    }

    /** The user's record. */
    public Account account() {
        AuthPrincipal p = principal();
        return accounts.find(p.tenantId(), p.userId())
                .orElseThrow(SecurityCurrentUser::signInNeeded);
    }

    private static InsufficientAuthenticationException signInNeeded() {
        return new InsufficientAuthenticationException("Not signed in");
    }

    @Override
    public UUID id() {
        return principal().userId();
    }

    @Override
    public UUID tenantId() {
        return principal().tenantId();
    }

    @Override
    public Roles role() {
        return principal().role();
    }

    @Override
    public List<UUID> branchIds() {
        return principal().branchIds();
    }

    @Override
    public UUID memberId() {
        return role() == Roles.MEMBER ? account().getMemberId() : null;
    }

    @Override
    public String fullName() {
        return account().getFullName();
    }
}
