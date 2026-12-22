package com.fitora.member.validation;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

/**
 * Cross-field member rules from docs/api/members.md#field-rules: ID number format per ID type,
 * date of birth and joined-on dates, email required for portal access, and no ARCHIVED status on
 * update. Each violation is reported on its own property with the field code as its message.
 */
@Documented
@Constraint(validatedBy = MemberFieldsValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidMemberFields {

    String message() default "INVALID";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
