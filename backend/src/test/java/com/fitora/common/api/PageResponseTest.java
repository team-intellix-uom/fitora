package com.fitora.common.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import com.fasterxml.jackson.databind.ObjectMapper;

class PageResponseTest {

    // Page 2 (zero-based 1) of 5 per page, 12 in total.
    private final Page<Integer> page = new PageImpl<>(List.of(6, 7, 8, 9, 10),
            PageRequest.of(1, 5), 12);

    @Test
    void copiesThePage() {
        PageResponse<Integer> response = PageResponse.from(page);
        assertThat(response.content()).containsExactly(6, 7, 8, 9, 10);
        assertThat(response.page()).isEqualTo(1);
        assertThat(response.size()).isEqualTo(5);
        assertThat(response.totalElements()).isEqualTo(12);
        assertThat(response.totalPages()).isEqualTo(3);
    }

    @Test
    void mapsEachElement() {
        PageResponse<String> response = PageResponse.from(page, n -> "#" + n);
        assertThat(response.content()).containsExactly("#6", "#7", "#8", "#9", "#10");
        assertThat(response.totalPages()).isEqualTo(3);
    }

    @Test
    void anEmptyResult() {
        // What a repository returns for no matches.
        PageResponse<Integer> response =
                PageResponse.from(new PageImpl<Integer>(List.of(), PageRequest.of(0, 20), 0));
        assertThat(response.content()).isEmpty();
        assertThat(response.totalElements()).isZero();
        assertThat(response.totalPages()).isZero();
    }

    @Test
    void hasTheDocumentedJsonFields() throws Exception {
        String json = new ObjectMapper().writeValueAsString(PageResponse.from(page));
        assertThat(json).isEqualTo("{\"content\":[6,7,8,9,10],\"page\":1,\"size\":5,"
                + "\"totalElements\":12,\"totalPages\":3}");
    }
}
