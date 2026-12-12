package com.fitora.crm.service;

/**
 * One field of a PATCH body: absent (leave it unchanged) or present with a value, which may be
 * {@code null} (clear it, or {@code REQUIRED} for a required field).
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
