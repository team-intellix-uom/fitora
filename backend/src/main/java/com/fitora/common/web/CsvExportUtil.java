package com.fitora.common.web;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;

import com.fitora.common.api.Money;

import jakarta.servlet.http.HttpServletResponse;

/**
 * CSV exports that open correctly in Excel: UTF-8 with a byte order mark (so Sinhala and Tamil
 * names survive), RFC 4180 quoting and CRLF line ends. Rows are streamed, never held in memory.
 *
 * <p>Text cells that start with {@code = + - @}, a tab or a carriage return get a leading
 * {@code '} so a spreadsheet can't run them as formulas. Numbers and {@link Money} are written
 * as plain numbers.
 *
 * <pre>{@code
 * @GetMapping("/export")
 * @Transactional(readOnly = true)
 * public void export(HttpServletResponse response) throws IOException {
 *     CsvExportUtil.write(response, "members.csv", List.of("Number", "Name"),
 *             repository.streamAll().map(m -> List.of(m.getNumber(), m.getName())));
 * }
 * }</pre>
 */
public final class CsvExportUtil {

    public static final String CONTENT_TYPE = "text/csv;charset=UTF-8";

    private static final char BOM = '﻿';
    private static final String LINE_END = "\r\n";

    private CsvExportUtil() {
    }

    /**
     * Sends the CSV as a download named {@code filename}. Writes synchronously, so the caller's
     * read transaction stays open while {@code rows} is consumed. Closes {@code rows}.
     */
    public static void write(HttpServletResponse response, String filename, List<String> header,
            Stream<? extends List<?>> rows) throws IOException {
        response.setContentType(CONTENT_TYPE);
        // ASCII only after safeFilename, so a plain filename parameter works in every browser.
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(safeFilename(filename)).build().toString());
        writeTo(response.getOutputStream(), header, rows);
    }

    /** Writes the BOM, the header and every row to {@code out}; flushes, doesn't close it. */
    public static void writeTo(OutputStream out, List<String> header,
            Stream<? extends List<?>> rows) throws IOException {
        Writer writer = new BufferedWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8));
        writer.write(BOM);
        writeLine(writer, header);
        try (rows) {
            Iterator<? extends List<?>> iterator = rows.iterator();
            while (iterator.hasNext()) {
                writeLine(writer, iterator.next());
            }
        }
        writer.flush();
    }

    private static void writeLine(Writer writer, List<?> cells) throws IOException {
        for (int i = 0; i < cells.size(); i++) {
            if (i > 0) {
                writer.write(',');
            }
            writer.write(cell(cells.get(i)));
        }
        writer.write(LINE_END);
    }

    /** One cell, guarded and quoted as needed. */
    static String cell(Object value) {
        if (value == null) {
            return "";
        }
        if (value instanceof BigDecimal decimal) {
            return decimal.toPlainString();
        }
        if (value instanceof Number || value instanceof Money) {
            return value.toString();
        }
        String text = value.toString();
        if (!text.isEmpty() && "=+-@\t\r".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        if (text.contains(",") || text.contains("\"") || text.contains("\n")
                || text.contains("\r")) {
            return '"' + text.replace("\"", "\"\"") + '"';
        }
        return text;
    }

    /** Keeps letters, digits, dot, hyphen and underscore, and ends in {@code .csv}. */
    static String safeFilename(String filename) {
        String name = filename == null || filename.isBlank() ? "export"
                : filename.replaceAll("[^A-Za-z0-9._-]", "_");
        return name.toLowerCase(Locale.ROOT).endsWith(".csv") ? name : name + ".csv";
    }
}
