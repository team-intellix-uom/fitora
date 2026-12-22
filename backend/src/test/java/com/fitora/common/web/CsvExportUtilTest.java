package com.fitora.common.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;

import com.fitora.common.api.Money;

class CsvExportUtilTest {

    private static final byte[] BOM = {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};

    private static String csv(List<String> header, Stream<List<?>> rows) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        CsvExportUtil.writeTo(out, header, rows);
        byte[] bytes = out.toByteArray();
        assertThat(Arrays.copyOf(bytes, 3)).as("UTF-8 byte order mark").isEqualTo(BOM);
        return new String(bytes, 3, bytes.length - 3, StandardCharsets.UTF_8);
    }

    @Test
    void writesBomHeaderAndRowsWithCrlf() throws Exception {
        String text = csv(List.of("Number", "Name", "Joined", "Paid"), Stream.of(
                List.of("MEM-000001", "Nimali Perera", LocalDate.of(2026, 1, 5),
                        Money.of("1500.5")),
                Arrays.asList("MEM-000002", null, LocalDate.of(2026, 2, 1), Money.ZERO)));

        assertThat(text).isEqualTo("Number,Name,Joined,Paid\r\n"
                + "MEM-000001,Nimali Perera,2026-01-05,1500.50\r\n"
                + "MEM-000002,,2026-02-01,0.00\r\n");
    }

    @Test
    void quotesCommasQuotesAndLineBreaks() throws Exception {
        String text = csv(List.of("Note"), Stream.of(
                List.of("Colombo, Sri Lanka"),
                List.of("He said \"hi\""),
                List.of("line one\nline two"),
                List.of("plain")));

        assertThat(text).isEqualTo("Note\r\n"
                + "\"Colombo, Sri Lanka\"\r\n"
                + "\"He said \"\"hi\"\"\"\r\n"
                + "\"line one\nline two\"\r\n"
                + "plain\r\n");
    }

    @Test
    void guardsAgainstFormulas() {
        assertThat(CsvExportUtil.cell("=HYPERLINK(\"http://x\")"))
                .isEqualTo("\"'=HYPERLINK(\"\"http://x\"\")\"");
        assertThat(CsvExportUtil.cell("+94771234567")).isEqualTo("'+94771234567");
        assertThat(CsvExportUtil.cell("-1+1")).isEqualTo("'-1+1");
        assertThat(CsvExportUtil.cell("@SUM(A1)")).isEqualTo("'@SUM(A1)");
        assertThat(CsvExportUtil.cell("\tcmd")).isEqualTo("'\tcmd");
        assertThat(CsvExportUtil.cell("a=b")).isEqualTo("a=b");
    }

    @Test
    void writesNumbersAsNumbers() {
        assertThat(CsvExportUtil.cell(-42)).isEqualTo("-42");
        assertThat(CsvExportUtil.cell(new BigDecimal("-1500.50"))).isEqualTo("-1500.50");
        assertThat(CsvExportUtil.cell(new BigDecimal("1E+3"))).isEqualTo("1000");
        assertThat(CsvExportUtil.cell(Money.of("-250"))).isEqualTo("-250.00");
    }

    @Test
    void keepsSinhalaAndTamilText() throws Exception {
        String text = csv(List.of("නම", "பெயர்"), Stream.of(List.of("නිමාලි", "நிமாலி")));
        assertThat(text).isEqualTo("නම,பெயர்\r\nනිමාලි,நிமாலி\r\n");
    }

    @Test
    void closesTheRowStream() throws Exception {
        AtomicBoolean closed = new AtomicBoolean();
        csv(List.of("A"), Stream.<List<?>>of(List.of(1)).onClose(() -> closed.set(true)));
        assertThat(closed).isTrue();
    }

    @Test
    void sendsADownload() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        CsvExportUtil.write(response, "members 2026/12.csv", List.of("A"),
                Stream.of(List.of("x")));

        assertThat(response.getContentType()).isEqualTo("text/csv;charset=UTF-8");
        assertThat(response.getHeader("Content-Disposition"))
                .isEqualTo("attachment; filename=\"members_2026_12.csv\"");
        byte[] body = response.getContentAsByteArray();
        assertThat(Arrays.copyOf(body, 3)).isEqualTo(BOM);
        assertThat(new String(body, 3, body.length - 3, StandardCharsets.UTF_8))
                .isEqualTo("A\r\nx\r\n");
    }

    @Test
    void namesTheFileSafely() {
        assertThat(CsvExportUtil.safeFilename("report")).isEqualTo("report.csv");
        assertThat(CsvExportUtil.safeFilename("../../etc/passwd")).isEqualTo(".._.._etc_passwd.csv");
        assertThat(CsvExportUtil.safeFilename("a\r\nb.CSV")).isEqualTo("a__b.CSV");
        assertThat(CsvExportUtil.safeFilename(null)).isEqualTo("export.csv");
    }
}
