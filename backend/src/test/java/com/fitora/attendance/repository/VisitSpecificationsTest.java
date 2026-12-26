package com.fitora.attendance.repository;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class VisitSpecificationsTest {

    @Test
    void likeWildcardsInASearchMatchThemselves() {
        assertThat(VisitSpecifications.escapeLike("100%_a\\b")).isEqualTo("100\\%\\_a\\\\b");
        assertThat(VisitSpecifications.escapeLike("perera")).isEqualTo("perera");
    }
}
