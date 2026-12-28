package com.fitora.attendance.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import com.fitora.common.api.ApiException;

class PageParamsTest {

    private static void assertInvalid(Integer page, Integer size, String sort, String field) {
        assertThatThrownBy(() -> PageParams.pageable(page, size, sort))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.getCode()).isEqualTo("VALIDATION_FAILED");
                    assertThat(api.getExtensions().get("fieldErrors").toString()).contains(field);
                });
    }

    @Test
    void defaultsToTheFirstPageOf20NewestFirst() {
        Pageable pageable = PageParams.pageable(null, null, null);

        assertThat(pageable.getPageNumber()).isZero();
        assertThat(pageable.getPageSize()).isEqualTo(20);
        assertThat(pageable.getSort()).containsExactly(Sort.Order.desc("checkedInAt"),
                Sort.Order.asc("id"));
    }

    @Test
    void sortsByCheckInEitherWay() {
        assertThat(PageParams.pageable(2, 100, "checkedInAt").getSort().getOrderFor("checkedInAt"))
                .isEqualTo(Sort.Order.asc("checkedInAt"));
        assertThat(PageParams.pageable(0, 1, " checkedInAt , DESC ").getSort()
                .getOrderFor("checkedInAt")).isEqualTo(Sort.Order.desc("checkedInAt"));
    }

    @Test
    void rejectsOutOfRangeAndUnknownSorts() {
        assertInvalid(-1, null, null, "page");
        assertInvalid(null, 0, null, "size");
        assertInvalid(null, 101, null, "size");
        assertInvalid(null, null, "memberName,asc", "sort");
        assertInvalid(null, null, "checkedInAt,up", "sort");
        assertInvalid(null, null, "checkedInAt,asc,x", "sort");
    }
}
