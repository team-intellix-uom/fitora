package com.fitora.member.domain;

import java.util.UUID;

import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** A person to call in an emergency. Every member has at least one. */
@Entity
@Table(name = "member_emergency_contact")
public class EmergencyContact extends TenantScopedEntity {

    /** The editable fields of a contact; {@code id} names an existing row to keep, or is null. */
    public record Data(UUID id, String name, String relationship, String phone,
            String alternatePhone) {
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id", nullable = false, updatable = false)
    private Member member;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(nullable = false, length = 60)
    private String relationship;

    @Column(nullable = false, length = 16)
    private String phone;

    @Column(name = "alternate_phone", length = 16)
    private String alternatePhone;

    /** Order in which the contacts were entered (0 = first). */
    @Column(nullable = false)
    private int position;

    protected EmergencyContact() {
    }

    EmergencyContact(Member member, int position, String name, String relationship, String phone,
            String alternatePhone) {
        super(member.getTenantId());
        this.member = member;
        this.position = position;
        this.name = name;
        this.relationship = relationship;
        this.phone = phone;
        this.alternatePhone = alternatePhone;
    }

    /** Overwrites the editable fields and the position, keeping the row (and its id). */
    void update(int position, Data data) {
        this.position = position;
        this.name = data.name();
        this.relationship = data.relationship();
        this.phone = data.phone();
        this.alternatePhone = data.alternatePhone();
    }

    public UUID getId() {
        return id;
    }

    public Member getMember() {
        return member;
    }

    public String getName() {
        return name;
    }

    public String getRelationship() {
        return relationship;
    }

    public String getPhone() {
        return phone;
    }

    public String getAlternatePhone() {
        return alternatePhone;
    }

    public int getPosition() {
        return position;
    }
}
