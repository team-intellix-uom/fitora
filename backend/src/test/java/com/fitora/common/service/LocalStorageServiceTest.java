package com.fitora.common.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.mock.web.MockMultipartFile;

import com.fitora.common.api.ApiException;
import com.fitora.common.api.BusinessRuleException;
import com.fitora.common.api.NotFoundException;
import com.fitora.common.api.StorageService;
import com.fitora.common.api.StoredFile;
import com.fitora.common.api.TenantContext;

class LocalStorageServiceTest {

    private static final UUID ATLAS = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    private static final UUID PULSE = UUID.fromString("00000000-0000-0000-0000-0000000000bb");

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2};
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0};
    private static final byte[] PDF = "%PDF-1.7\n%stub".getBytes();

    @TempDir
    Path root;

    private LocalStorageService storage;
    private TenantContext.Scope tenant;

    @BeforeEach
    void setUp() {
        storage = new LocalStorageService(root.toString());
        tenant = TenantContext.enter(ATLAS);
    }

    @AfterEach
    void tearDown() {
        tenant.close();
    }

    private StoredFile store(String type, byte[] bytes) {
        return storage.store("member", type, new ByteArrayInputStream(bytes));
    }

    @Test
    void storesUnderTenantModuleAndARandomName() throws IOException {
        StoredFile file = store("image/jpeg", JPEG);

        assertThat(file.key()).matches(ATLAS + "/member/[0-9a-f-]{36}\\.jpg");
        assertThat(file.contentType()).isEqualTo("image/jpeg");
        assertThat(file.size()).isEqualTo(JPEG.length);
        assertThat(Files.readAllBytes(root.resolve(file.key()))).isEqualTo(JPEG);
        try (Stream<Path> left = Files.list(root.resolve(ATLAS + "/member"))) {
            assertThat(left).as("no partial upload left behind").hasSize(1);
        }
    }

    @Test
    void acceptsJpegPngAndPdfWithTheirOwnExtension() {
        assertThat(store("image/png", PNG).key()).endsWith(".png");
        assertThat(store("application/pdf", PDF).key()).endsWith(".pdf");
        assertThat(store("IMAGE/JPEG; charset=binary", JPEG).key()).endsWith(".jpg");
    }

    @Test
    void ignoresTheClientsFileName() {
        StoredFile file = storage.store("member",
                new MockMultipartFile("file", "../../evil.exe", "application/pdf", PDF));
        assertThat(file.key()).startsWith(ATLAS + "/member/").endsWith(".pdf")
                .doesNotContain("evil", "..");
    }

    @Test
    void refusesOtherDeclaredTypes() {
        for (String type : new String[] {"image/gif", "text/html", "application/zip", "", null}) {
            assertThatThrownBy(() -> store(type, PDF)).as("type %s", type)
                    .isInstanceOf(BusinessRuleException.class)
                    .extracting(e -> ((ApiException) e).getCode())
                    .isEqualTo("FILE_TYPE_NOT_ALLOWED");
        }
    }

    @Test
    void refusesContentThatIsNotWhatItClaims() {
        byte[] html = "<html><script>".getBytes();
        assertThatThrownBy(() -> store("image/png", html))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo("FILE_TYPE_NOT_ALLOWED");
        assertThatThrownBy(() -> store("application/pdf", JPEG))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo("FILE_TYPE_NOT_ALLOWED");
        assertThatThrownBy(() -> store("image/jpeg", new byte[0]))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo("FILE_TYPE_NOT_ALLOWED");
    }

    @Test
    void acceptsExactlyFiveMegabytes() {
        assertThat(store("application/pdf", pdfOf(StorageService.MAX_BYTES)).size())
                .isEqualTo(5L * 1024 * 1024);
    }

    @Test
    void refusesOneByteMoreAndLeavesNothingBehind() throws IOException {
        byte[] tooBig = pdfOf(StorageService.MAX_BYTES + 1);
        assertThatThrownBy(() -> store("application/pdf", tooBig))
                .isInstanceOf(BusinessRuleException.class)
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo("FILE_TOO_LARGE");
        try (Stream<Path> left = Files.list(root.resolve(ATLAS + "/member"))) {
            assertThat(left).isEmpty();
        }

        assertThatThrownBy(() -> storage.store("member",
                new MockMultipartFile("file", "big.pdf", "application/pdf", tooBig)))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo("FILE_TOO_LARGE");
    }

    @Test
    void loadsAndDeletesItsOwnFiles() throws IOException {
        StoredFile file = store("application/pdf", PDF);

        Resource resource = storage.load(file.key());
        try (var in = resource.getInputStream()) {
            assertThat(in.readAllBytes()).isEqualTo(PDF);
        }

        storage.delete(file.key());
        assertThat(Files.exists(root.resolve(file.key()))).isFalse();
        assertNotFound(file.key());
        storage.delete(file.key());
    }

    @Test
    void anotherTenantsFileIsNotFound() {
        StoredFile atlasFile = store("application/pdf", PDF);

        try (TenantContext.Scope ignored = TenantContext.enter(PULSE)) {
            assertNotFound(atlasFile.key());
            assertThatThrownBy(() -> storage.delete(atlasFile.key()))
                    .isInstanceOf(NotFoundException.class);
        }
        assertThat(Files.exists(root.resolve(atlasFile.key()))).isTrue();
    }

    @Test
    void refusesPathsOutsideTheTenantFolder() throws IOException {
        StoredFile atlasFile = store("application/pdf", PDF);
        Files.writeString(root.resolve("outside.txt"), "secret");
        String atlasName = atlasFile.key().substring(atlasFile.key().lastIndexOf('/') + 1);

        try (TenantContext.Scope ignored = TenantContext.enter(PULSE)) {
            assertNotFound(PULSE + "/member/../../" + atlasFile.key());
            assertNotFound(PULSE + "/../" + ATLAS + "/member/" + atlasName);
        }
        assertNotFound("../outside.txt");
        assertNotFound(ATLAS + "/../outside.txt");
        assertNotFound(root.resolve(atlasFile.key()).toAbsolutePath().toString());
        assertNotFound(ATLAS.toString());
        assertNotFound("");
        assertNotFound(null);
    }

    @Test
    void needsATenant() {
        tenant.close();
        assertThatThrownBy(() -> store("application/pdf", PDF))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> storage.load(ATLAS + "/member/x.pdf"))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void refusesABadModuleName() {
        for (String module : new String[] {"../member", "Member", "a/b", "", null}) {
            assertThatThrownBy(() -> storage.store(module, "application/pdf",
                    new ByteArrayInputStream(PDF))).as("module %s", module)
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    private void assertNotFound(String key) {
        assertThatThrownBy(() -> storage.load(key)).as("key %s", key)
                .isInstanceOf(NotFoundException.class)
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo("FILE_NOT_FOUND");
    }

    private static byte[] pdfOf(long size) {
        byte[] bytes = new byte[(int) size];
        Arrays.fill(bytes, (byte) ' ');
        System.arraycopy(PDF, 0, bytes, 0, PDF.length);
        return bytes;
    }
}
