package com.fitora.member.validation;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.fitora.member.domain.Gender;
import com.fitora.member.domain.IdType;
import com.fitora.member.domain.MemberStatus;
import com.fitora.member.web.dto.AddressDto;
import com.fitora.member.web.dto.EmergencyContactInput;
import com.fitora.member.web.dto.RegisterMemberRequest;
import com.fitora.member.web.dto.UpdateMemberRequest;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorFactory;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

/** Field rules from docs/api/members.md#field-rules, with a fixed clock. */
class MemberFieldsValidatorTest {

    private static final ZoneId COLOMBO = ZoneId.of("Asia/Colombo");

    /** 2026-10-26 20:00 UTC is already 2026-10-27 (01:30) in Colombo. */
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-10-26T20:00:00Z"), ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.of(2026, 10, 27);

    private final ValidatorFactory factory = validatorFactory();
    private final Validator validator = factory.getValidator();

    @AfterEach
    void close() {
        factory.close();
    }

    private static ValidatorFactory validatorFactory() {
        var configuration = Validation.byDefaultProvider().configure();
        ConstraintValidatorFactory defaults = configuration.getDefaultConstraintValidatorFactory();
        return configuration.constraintValidatorFactory(new ConstraintValidatorFactory() {
            @Override
            public <T extends ConstraintValidator<?, ?>> T getInstance(Class<T> key) {
                return key == MemberFieldsValidator.class
                        ? key.cast(new MemberFieldsValidator(CLOCK, COLOMBO))
                        : defaults.getInstance(key);
            }

            @Override
            public void releaseInstance(ConstraintValidator<?, ?> instance) {
                defaults.releaseInstance(instance);
            }
        }).buildValidatorFactory();
    }

    @ParameterizedTest
    @CsvSource({
            "NIC, 199407201234, ",
            "NIC, 941234567V, ",
            "NIC, 941234567x, ",
            "NIC, 94123456V, INVALID_NIC",
            "NIC, 1994072012345, INVALID_NIC",
            "PASSPORT, n1234567, ",
            "PASSPORT, AB12, INVALID_PASSPORT",
            "PASSPORT, N12-4567, INVALID_PASSPORT",
            "DRIVING_LICENCE, b1234567, ",
            "DRIVING_LICENCE, 12345678, INVALID_LICENCE",
    })
    void checksTheIdNumberFormatPerType(IdType type, String number, String expectedCode) {
        assertThat(MemberFieldsValidator.idNumberCode(type, number)).isEqualTo(expectedCode);
    }

    @Test
    void acceptsAValidRegistration() {
        assertThat(violations(register(TODAY.minusYears(30), TODAY, "a@example.com", false))).isEmpty();
    }

    @Test
    void usesTheColomboDateForToday() {
        // Still 2026-10-26 in UTC, but joining "today" in Colombo is fine.
        assertThat(violations(register(TODAY.minusYears(30), TODAY, null, false))).isEmpty();
        assertThat(violations(register(TODAY.minusYears(30), TODAY.plusDays(1), null, false)))
                .containsExactly("joinedOn:IN_FUTURE");
    }

    @Test
    void checksTheAgeRange() {
        assertThat(violations(register(TODAY.minusYears(10), null, null, false))).isEmpty();
        assertThat(violations(register(TODAY.minusYears(10).plusDays(1), null, null, false)))
                .containsExactly("dateOfBirth:OUT_OF_RANGE");
        assertThat(violations(register(TODAY.minusYears(120), null, null, false))).isEmpty();
        assertThat(violations(register(TODAY.minusYears(121), null, null, false)))
                .containsExactly("dateOfBirth:OUT_OF_RANGE");
        assertThat(violations(register(TODAY.plusDays(1), null, null, false)))
                .containsExactly("dateOfBirth:IN_FUTURE");
    }

    @Test
    void requiresEmailForPortalAccess() {
        assertThat(violations(register(TODAY.minusYears(30), null, null, true)))
                .containsExactly("email:REQUIRED");
        assertThat(violations(register(TODAY.minusYears(30), null, "", true)))
                .containsExactly("email:REQUIRED");
    }

    @Test
    void refusesArchivedStatusOnUpdate() {
        UpdateMemberRequest update = new UpdateMemberRequest("Nimal", "Perera", null, Gender.MALE,
                TODAY.minusYears(30), "+94771234567", null, address(), IdType.NIC, "199407201234",
                null, null, MemberStatus.ARCHIVED);

        assertThat(violations(update)).containsExactly("status:INVALID_STATUS");
    }

    private Set<String> violations(Object request) {
        return validator.validate(request).stream()
                .map(v -> v.getPropertyPath() + ":" + v.getMessage())
                .collect(Collectors.toSet());
    }

    private static RegisterMemberRequest register(LocalDate dateOfBirth, LocalDate joinedOn,
            String email, boolean portal) {
        return new RegisterMemberRequest("Nimal", "Perera", null, Gender.MALE, dateOfBirth,
                "+94771234567", email, address(), IdType.NIC, "199407201234", null, joinedOn,
                List.of(new EmergencyContactInput(null, "Kamala Perera", "Mother", "+94711234567", null)),
                null, portal);
    }

    private static AddressDto address() {
        return new AddressDto("12 Galle Rd", null, "Colombo 03", null);
    }
}
