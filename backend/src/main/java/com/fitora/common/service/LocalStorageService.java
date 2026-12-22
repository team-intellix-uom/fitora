package com.fitora.common.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import com.fitora.common.api.BusinessRuleException;
import com.fitora.common.api.NotFoundException;
import com.fitora.common.api.StorageService;
import com.fitora.common.api.StoredFile;
import com.fitora.common.api.TenantContext;

/**
 * {@link StorageService} on the local disk, under {@code fitora.storage.root} (default
 * {@code data/uploads}, relative to the working directory).
 */
@Service
public class LocalStorageService implements StorageService {

    private static final Pattern MODULE = Pattern.compile("[a-z]+");
    private static final int HEADER_BYTES = 8;
    private static final int BUFFER_BYTES = 8192;

    /** An allowed type: its extension and the bytes every such file starts with. */
    private record FileType(String extension, byte[] magic) {

        boolean matches(byte[] header) {
            return header.length >= magic.length
                    && Arrays.equals(header, 0, magic.length, magic, 0, magic.length);
        }
    }

    private static final Map<String, FileType> ALLOWED = Map.of(
            "image/jpeg", new FileType("jpg", new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF}),
            "image/png", new FileType("png", new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A,
                    0x1A, 0x0A}),
            "application/pdf", new FileType("pdf", new byte[] {'%', 'P', 'D', 'F', '-'}));

    private final Path root;

    public LocalStorageService(@Value("${fitora.storage.root:data/uploads}") String root) {
        this.root = Path.of(root).toAbsolutePath().normalize();
    }

    @Override
    public StoredFile store(String module, MultipartFile file) {
        if (file.getSize() > MAX_BYTES) {
            throw tooLarge();
        }
        try (InputStream content = file.getInputStream()) {
            return store(module, file.getContentType(), content);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not read the upload", e);
        }
    }

    @Override
    public StoredFile store(String module, String contentType, InputStream content) {
        UUID tenantId = TenantContext.requireTenantId();
        if (module == null || !MODULE.matcher(module).matches()) {
            throw new IllegalArgumentException("module must be lower-case letters: " + module);
        }
        String type = normalise(contentType);
        FileType fileType = ALLOWED.get(type);
        if (fileType == null) {
            throw typeNotAllowed();
        }
        try {
            byte[] header = content.readNBytes(HEADER_BYTES);
            if (!fileType.matches(header)) {
                throw typeNotAllowed();
            }
            Path folder = Files.createDirectories(root.resolve(tenantId.toString()).resolve(module));
            String name = UUID.randomUUID() + "." + fileType.extension();
            Path partial = Files.createTempFile(folder, "upload-", ".part");
            long size;
            try {
                size = copyAtMost(header, content, partial);
                Files.move(partial, folder.resolve(name), StandardCopyOption.ATOMIC_MOVE);
            } finally {
                Files.deleteIfExists(partial);
            }
            return new StoredFile(tenantId + "/" + module + "/" + name, type, size);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not store the upload", e);
        }
    }

    @Override
    public Resource load(String key) {
        Path file = resolve(key);
        if (!Files.isRegularFile(file)) {
            throw notFound();
        }
        return new FileSystemResource(file);
    }

    @Override
    public void delete(String key) {
        Path file = resolve(key);
        try {
            Files.deleteIfExists(file);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not delete " + key, e);
        }
    }

    /** The file of {@code key}, only if it lies inside the current tenant's folder. */
    private Path resolve(String key) {
        Path tenantFolder = root.resolve(TenantContext.requireTenantId().toString());
        if (key == null || key.isBlank()) {
            throw notFound();
        }
        Path file;
        try {
            Path relative = Path.of(key);
            if (relative.isAbsolute() || relative.getRoot() != null) {
                throw notFound();
            }
            file = root.resolve(relative).normalize();
        } catch (InvalidPathException e) {
            throw notFound();
        }
        if (!file.startsWith(tenantFolder) || file.getNameCount() <= tenantFolder.getNameCount()) {
            throw notFound();
        }
        return file;
    }

    /** Writes {@code header} and the rest of {@code content}, failing beyond {@code MAX_BYTES}. */
    private static long copyAtMost(byte[] header, InputStream content, Path target)
            throws IOException {
        long size = header.length;
        try (OutputStream out = Files.newOutputStream(target)) {
            out.write(header);
            byte[] buffer = new byte[BUFFER_BYTES];
            int read;
            while ((read = content.read(buffer)) != -1) {
                size += read;
                if (size > MAX_BYTES) {
                    throw tooLarge();
                }
                out.write(buffer, 0, read);
            }
        }
        return size;
    }

    /** {@code IMAGE/JPEG; charset=x} is {@code image/jpeg}. */
    private static String normalise(String contentType) {
        if (contentType == null) {
            return "";
        }
        int params = contentType.indexOf(';');
        String type = params < 0 ? contentType : contentType.substring(0, params);
        return type.trim().toLowerCase(Locale.ROOT);
    }

    private static BusinessRuleException tooLarge() {
        return new BusinessRuleException("FILE_TOO_LARGE", "File too large",
                "The file is larger than 5 MB.");
    }

    private static BusinessRuleException typeNotAllowed() {
        return new BusinessRuleException("FILE_TYPE_NOT_ALLOWED", "File type not allowed",
                "Upload a JPEG, PNG or PDF file.");
    }

    private static NotFoundException notFound() {
        return new NotFoundException("FILE_NOT_FOUND", "File not found", "No such file.");
    }
}
