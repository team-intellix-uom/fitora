package com.fitora.tenant.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/**
 * The gym owner's contact details as given at registration. The owner's user account belongs to
 * the auth module, which creates it from {@code TenantRegisteredEvent}.
 *
 * <p>TODO(F5): once auth owns users, decide whether this stays a registration snapshot or is read
 * from the owner's account.
 */
@Embeddable
public class TenantOwner {

    @Column(name = "owner_full_name", nullable = false, length = FieldRules.NAME_MAX)
    private String fullName;

    @Column(name = "owner_email", nullable = false, length = FieldRules.EMAIL_MAX)
    private String email;

    @Column(name = "owner_phone", nullable = false, length = 16)
    private String phone;

    protected TenantOwner() {
    }

    /** {@code email} is stored lower-cased. */
    public TenantOwner(String fullName, String email, String phone) {
        this.fullName = fullName;
        this.email = FieldRules.lowerTrimToNull(email);
        this.phone = phone;
    }

    public String getFullName() {
        return fullName;
    }

    public String getEmail() {
        return email;
    }

    public String getPhone() {
        return phone;
    }
}
