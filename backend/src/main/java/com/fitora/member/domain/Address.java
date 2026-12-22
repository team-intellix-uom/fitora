package com.fitora.member.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/** Postal address of a member, stored in the {@code member} row. */
@Embeddable
public class Address {

    @Column(name = "address_line1", nullable = false, length = 120)
    private String line1;

    @Column(name = "address_line2", length = 120)
    private String line2;

    @Column(name = "address_city", nullable = false, length = 120)
    private String city;

    @Column(name = "address_postal_code", length = 20)
    private String postalCode;

    protected Address() {
    }

    public Address(String line1, String line2, String city, String postalCode) {
        this.line1 = line1;
        this.line2 = line2;
        this.city = city;
        this.postalCode = postalCode;
    }

    public String getLine1() {
        return line1;
    }

    public String getLine2() {
        return line2;
    }

    public String getCity() {
        return city;
    }

    public String getPostalCode() {
        return postalCode;
    }
}
