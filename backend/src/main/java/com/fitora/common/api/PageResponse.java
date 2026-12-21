package com.fitora.common.api;

import java.util.List;
import java.util.function.Function;

import org.springframework.data.domain.Page;

/** The list shape of every paged endpoint (docs/api/auth.md#paging). */
public record PageResponse<T>(List<T> content, int page, int size, long totalElements,
        int totalPages) {

    public PageResponse {
        content = List.copyOf(content);
    }

    /** The page as it is, e.g. a page of DTOs from a projection. */
    public static <T> PageResponse<T> from(Page<T> page) {
        return from(page, Function.identity());
    }

    /** The page with each element mapped, e.g. entity to response record. */
    public static <E, T> PageResponse<T> from(Page<E> page, Function<? super E, ? extends T> mapper) {
        List<T> content = page.getContent().stream().<T>map(mapper).toList();
        return new PageResponse<>(content, page.getNumber(), page.getSize(),
                page.getTotalElements(), page.getTotalPages());
    }
}
