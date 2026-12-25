package com.fitora.member.validation;

import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.util.Locale;
import java.util.regex.Pattern;

import com.fitora.member.domain.IdType;
import com.fitora.member.domain.MemberStatus;
import com.fitora.member.web.dto.MemberFieldsInput;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

/**
 * Checks {@link ValidMemberFields}. Spring creates it, so it gets the shared UTC {@link Clock}
 * and the business {@link ZoneId}: "today" is the date in Asia/Colombo.
 */
public class MemberFieldsValidator implements ConstraintValidator<ValidMemberFields, MemberFieldsInput> {

    private static final Pattern NIC = Pattern.compile("^(\\d{9}[VX]|\\d{12})$");
    private static final Pattern PASSPORT = Pattern.compile("^[A-Z0-9]{6,9}$");
    private static final Pattern DRIVING_LICENCE = Pattern.compile("^[A-Z]\\d{7}$");
    private static final int MIN_AGE = 10;
    private static final int MAX_AGE = 120;

    private final Clock clock;
    private final ZoneId zone;

    public MemberFieldsValidator(Clock clock, ZoneId zone) {
        this.clock = clock;
        this.zone = zone;
    }

    @Override
    public boolean isValid(MemberFieldsInput input, ConstraintValidatorContext context) {
        if (input == null) {
            return true;
        }
        context.disableDefaultConstraintViolation();
        LocalDate today = LocalDate.now(clock.withZone(zone));
        boolean valid = true;

        String idCode = idNumberCode(input.idType(), input.idNumber());
        if (idCode != null) {
            valid = reject(context, "idNumber", idCode);
        }

        LocalDate dob = input.dateOfBirth();
        if (dob != null) {
            if (dob.isAfter(today)) {
                valid = reject(context, "dateOfBirth", "IN_FUTURE");
            } else {
                int age = Period.between(dob, today).getYears();
                if (age < MIN_AGE || age > MAX_AGE) {
                    valid = reject(context, "dateOfBirth", "OUT_OF_RANGE");
                }
            }
        }

        if (input.joinedOn() != null && input.joinedOn().isAfter(today)) {
            valid = reject(context, "joinedOn", "IN_FUTURE");
        }

        if (Boolean.TRUE.equals(input.createPortalAccess())
                && (input.email() == null || input.email().isBlank())) {
            valid = reject(context, "email", "REQUIRED");
        }

        if (input.status() == MemberStatus.ARCHIVED || input.status() == MemberStatus.ERASED) {
            valid = reject(context, "status", "INVALID_STATUS");
        }
        return valid;
    }

    /** The field code for a badly formatted ID number, or {@code null} when it is fine or absent. */
    static String idNumberCode(IdType idType, String idNumber) {
        if (idType == null || idNumber == null || idNumber.isBlank()) {
            return null;
        }
        String value = idNumber.strip().toUpperCase(Locale.ROOT);
        return switch (idType) {
            case NIC -> NIC.matcher(value).matches() ? null : "INVALID_NIC";
            case PASSPORT -> PASSPORT.matcher(value).matches() ? null : "INVALID_PASSPORT";
            case DRIVING_LICENCE -> DRIVING_LICENCE.matcher(value).matches() ? null : "INVALID_LICENCE";
        };
    }

    private static boolean reject(ConstraintValidatorContext context, String field, String code) {
        context.buildConstraintViolationWithTemplate(code)
                .addPropertyNode(field)
                .addConstraintViolation();
        return false;
    }
}
