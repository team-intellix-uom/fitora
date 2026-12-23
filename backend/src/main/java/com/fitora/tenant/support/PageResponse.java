package com.fitora.tenant.support;

import java.util.List;
import java.util.function.Function;

import org.springframework.data.domain.Page;

/**
 * The list shape from docs/api/auth.md#paging.
 *
 * <p>TODO(F6): replace with {@code com.fitora.common} {@code PageResponse<T>} once merged.
 */
public record PageResponse<T>(List<T> content, int page, int size, long totalElements,
        int totalPages) {

    public static <E, T> PageResponse<T> of(Page<E> page, Function<E, T> mapper) {
        return new PageResponse<>(page.getContent().stream().map(mapper).toList(),
                page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
    }
}
