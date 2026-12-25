package com.fitora.auth.web;

import java.time.Duration;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.fitora.auth.config.AuthProperties;
import com.fitora.auth.domain.Account;
import com.fitora.auth.security.SecurityCurrentUser;
import com.fitora.auth.service.AuthService;
import com.fitora.auth.service.AuthService.SignedIn;
import com.fitora.common.api.ApiException;

import jakarta.servlet.http.HttpServletResponse;

/** Session endpoints (docs/api/auth.md#session-endpoints--apiv1auth). */
@RestController
@RequestMapping(AuthController.PATH)
public class AuthController {

    static final String PATH = "/api/v1/auth";
    static final String REFRESH_COOKIE = "fitora_refresh";

    private final AuthService service;
    private final SecurityCurrentUser currentUser;
    private final AuthProperties properties;

    public AuthController(AuthService service, SecurityCurrentUser currentUser,
            AuthProperties properties) {
        this.service = service;
        this.currentUser = currentUser;
        this.properties = properties;
    }

    @PostMapping("/login")
    public TokenResponse login(@Validated @RequestBody LoginRequest request,
            HttpServletResponse response) {
        return respond(service.login(request.tenantSlug(), request.email(), request.password()),
                response);
    }

    @PostMapping("/refresh")
    public TokenResponse refresh(
            @CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken,
            HttpServletResponse response) {
        try {
            return respond(service.refresh(refreshToken), response);
        } catch (ApiException e) {
            // The session is over; the headers stay when the exception handler writes the body.
            setCookie(response, "", Duration.ZERO);
            throw e;
        }
    }

    /** Needs only the cookie, so it also works once the access token has expired. */
    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken,
            HttpServletResponse response) {
        service.logout(refreshToken);
        setCookie(response, "", Duration.ZERO);
    }

    @GetMapping("/me")
    public AuthUserResponse me() {
        Account account = currentUser.account();
        if (!account.getLogin().isEnabled()) {
            throw new InsufficientAuthenticationException("The account is disabled");
        }
        return AuthUserResponse.from(account, service.tenantOf(account));
    }

    private TokenResponse respond(SignedIn signedIn, HttpServletResponse response) {
        setCookie(response, signedIn.refreshToken(), properties.refreshTokenTtl());
        return new TokenResponse(signedIn.accessToken(), signedIn.expiresInSeconds(),
                AuthUserResponse.from(signedIn.account(), signedIn.tenant()));
    }

    private void setCookie(HttpServletResponse response, String value, Duration maxAge) {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(REFRESH_COOKIE, value)
                .httpOnly(true)
                .secure(properties.refreshCookieSecure())
                .sameSite("Strict")
                .path(PATH)
                .maxAge(maxAge)
                .build().toString());
    }
}
