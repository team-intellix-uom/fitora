package com.fitora.tenant.service;

/**
 * One field of a PATCH body: absent (leave it unchanged) or present with a value, which may be
 * {@code null} (e.g. {@code "email": null} clears the email).
 */
public record PatchField<T>(boolean present, T value) {

    private static final PatchField<?> ABSENT = new PatchField<>(false, null);

    @SuppressWarnings("unchecked")
    public static <T> PatchField<T> absent() {
        return (PatchField<T>) ABSENT;
    }

    public static <T> PatchField<T> of(T value) {
        return new PatchField<>(true, value);
    }

    /** The sent value if present (even {@code null}), otherwise {@code current}. */
    public T orElse(T current) {
        return present ? value : current;
    }
}
