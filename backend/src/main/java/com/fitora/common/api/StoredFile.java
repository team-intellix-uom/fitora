package com.fitora.common.api;

/**
 * A file saved by {@link StorageService}.
 *
 * @param key         where it is stored, {@code {tenantId}/{module}/{uuid}.{ext}}; keep it on the
 *                    owning record and pass it back to {@code load} / {@code delete}
 * @param contentType {@code image/jpeg}, {@code image/png} or {@code application/pdf}
 * @param size        in bytes
 */
public record StoredFile(String key, String contentType, long size) {
}
