package com.fitora.tenant.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

class BranchFieldsTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void setUp() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void tearDown() {
        factory.close();
    }

    private static Set<String> problems(BranchFields fields) {
        return validator.validate(fields).stream()
                .map(v -> v.getPropertyPath() + ":" + v.getMessage())
                .collect(Collectors.toSet());
    }

    private static BranchFields valid() {
        return new BranchFields("Colombo", "cmb", "10 Galle Rd", "+94112000000", null,
                "Asia/Colombo");
    }

    @Test
    void normalises() {
        BranchFields fields = new BranchFields("  Colombo ", " cmb-1 ", " 10 Galle Rd ",
                " +94112000000 ", "  Desk@Example.COM ", " Asia/Colombo ");
        assertThat(fields).isEqualTo(new BranchFields("Colombo", "CMB-1", "10 Galle Rd",
                "+94112000000", "desk@example.com", "Asia/Colombo"));
        assertThat(problems(fields)).isEmpty();
    }

    @Test
    void blankIsMissing() {
        BranchFields fields = new BranchFields(" ", "", null, "  ", "  ", null);
        assertThat(fields.email()).isNull();
        assertThat(problems(fields)).containsExactlyInAnyOrder(
                "name:REQUIRED", "code:REQUIRED", "address:REQUIRED", "phone:REQUIRED",
                "timezone:REQUIRED");
    }

    @Test
    void reportsEachRule() {
        BranchFields fields = new BranchFields("C", "X", "1 Rd", "0771234567", "not-an-email",
                "Mars/Olympus");
        assertThat(problems(fields)).containsExactlyInAnyOrder(
                "name:TOO_SHORT", "code:INVALID_BRANCH_CODE", "address:TOO_SHORT",
                "phone:INVALID_PHONE", "email:INVALID_EMAIL", "timezone:INVALID_TIMEZONE");

        BranchFields tooLong = new BranchFields("n".repeat(81), "ABCDEFGHIJK", "a".repeat(201),
                "+94112000000", null, "Asia/Colombo");
        assertThat(problems(tooLong)).containsExactlyInAnyOrder(
                "name:TOO_LONG", "code:INVALID_BRANCH_CODE", "address:TOO_LONG");
    }

    @Test
    void patchKeepsAbsentFieldsAndClearsNullOnes() {
        BranchFields current = new BranchFields("Colombo", "CMB", "10 Galle Rd", "+94112000000",
                "desk@example.com", "Asia/Colombo");
        BranchPatch patch = new BranchPatch(PatchField.of("Colombo 3"), PatchField.absent(),
                PatchField.absent(), PatchField.absent(), PatchField.of(null), PatchField.absent(),
                PatchField.absent());
        BranchFields patched = current.with(patch);
        assertThat(patched.name()).isEqualTo("Colombo 3");
        assertThat(patched.code()).isEqualTo("CMB");
        assertThat(patched.email()).isNull();
        assertThat(valid().with(new BranchPatch(PatchField.absent(), PatchField.absent(),
                PatchField.absent(), PatchField.absent(), PatchField.absent(),
                PatchField.absent(), PatchField.absent()))).isEqualTo(valid());
    }
}
