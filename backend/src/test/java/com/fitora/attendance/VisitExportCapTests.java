package com.fitora.attendance;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;

/** The export's row cap, lowered to 2 here (10 000 by default). */
@EnabledIf("com.fitora.attendance.AttendanceApiTestBase#databaseAvailable")
@TestPropertySource(properties = "fitora.attendance.export-max-rows=2")
class VisitExportCapTests extends AttendanceApiTestBase {

    @Test
    void anExportAboveTheCapIs422() {
        visit(nimal, ATLAS, COLOMBO, colombo("2026-12-22", "06:00"),
                colombo("2026-12-22", "07:00"), "QR");
        visit(kasun, ATLAS, COLOMBO, colombo("2026-12-22", "07:00"),
                colombo("2026-12-22", "08:00"), "QR");
        visit(nimal, ATLAS, COLOMBO, colombo("2026-12-23", "06:00"),
                colombo("2026-12-23", "07:00"), "QR");

        assertProblem(call(reception(), HttpMethod.GET, ATTENDANCE + "/visits/export", null),
                HttpStatus.UNPROCESSABLE_ENTITY, "EXPORT_TOO_LARGE");

        // The browser asks for CSV; the error still arrives as a ProblemDetail.
        ResponseEntity<String> csv = getText(reception(), ATTENDANCE + "/visits/export",
                "text/csv");
        assertThat(csv.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(csv.getBody()).contains("EXPORT_TOO_LARGE");

        // At the cap is fine.
        assertThat(getText(reception(),
                ATTENDANCE + "/visits/export?from=2026-12-22&to=2026-12-22", "text/csv")
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
