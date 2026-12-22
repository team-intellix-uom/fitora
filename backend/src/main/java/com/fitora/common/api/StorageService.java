package com.fitora.common.api;

import java.io.InputStream;

import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

/**
 * Uploaded files (member photos, documents, receipts) of the current tenant, from
 * {@link TenantContext}. Files are stored under {@code {tenantId}/{module}/{uuid}.{ext}}.
 *
 * <ul>
 *   <li>At most {@value #MAX_BYTES} bytes (5 MB): else {@code 422 FILE_TOO_LARGE}.
 *   <li>JPEG, PNG or PDF only, checked against the file's first bytes, not just the declared
 *       type: else {@code 422 FILE_TYPE_NOT_ALLOWED}. The extension comes from the detected type,
 *       never from the client's file name.
 *   <li>{@code load} and {@code delete} only reach the current tenant's folder. Any other key
 *       (another tenant's, {@code ..}, absolute) is {@code 404 FILE_NOT_FOUND}.
 * </ul>
 *
 * <p>Serve a file only after checking the caller may see the record that owns it.
 */
public interface StorageService {

    long MAX_BYTES = 5L * 1024 * 1024;

    /**
     * Saves an upload for {@code module} (lower-case module name, e.g. {@code member}).
     *
     * @throws BusinessRuleException {@code FILE_TOO_LARGE} or {@code FILE_TYPE_NOT_ALLOWED}
     */
    StoredFile store(String module, MultipartFile file);

    /** As {@link #store(String, MultipartFile)}, from a stream with its declared content type. */
    StoredFile store(String module, String contentType, InputStream content);

    /**
     * @throws NotFoundException {@code FILE_NOT_FOUND} if it is missing or not this tenant's
     */
    Resource load(String key);

    /**
     * Removes the file; a missing file is fine.
     *
     * @throws NotFoundException {@code FILE_NOT_FOUND} if the key is not this tenant's
     */
    void delete(String key);
}
