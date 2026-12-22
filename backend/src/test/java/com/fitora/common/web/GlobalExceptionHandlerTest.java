package com.fitora.common.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import com.fitora.common.api.BusinessRuleException;
import com.fitora.common.api.ConflictException;
import com.fitora.common.api.NotFoundException;

import jakarta.persistence.OptimisticLockException;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Valid;
import jakarta.validation.Validation;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import net.bytebuddy.ByteBuddy;
import net.bytebuddy.dynamic.loading.ClassLoadingStrategy;

/** Every mapping of {@link GlobalExceptionHandler}, against a throwaway controller. */
class GlobalExceptionHandlerTest {

    private static final String SECRET = "password=hunter2 at db-01";

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(new Probe())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    record Body(@NotBlank String name, @Email String email, @Size(min = 2, max = 5) String code,
            @Pattern(regexp = "\\+[0-9]+", message = "INVALID_PHONE") String phone, Integer count) {
    }

    @ResponseStatus(HttpStatus.GONE)
    static class GoneException extends RuntimeException {
    }

    /** Throws whatever the test asks for. */
    @RestController
    @RequestMapping("/probe")
    static class Probe {

        static RuntimeException next;

        @GetMapping("/throw")
        String fail() {
            throw next;
        }

        @PostMapping("/body")
        String body(@Valid @RequestBody Body body) {
            return "ok";
        }

        @GetMapping("/size")
        String size(@RequestParam("size") @Max(100) int size) {
            return "ok";
        }

        @GetMapping("/required")
        String required(@RequestParam String q) {
            return q;
        }

        @GetMapping("/items/{id}")
        String item(@PathVariable UUID id) {
            return id.toString();
        }
    }

    private ResultActions throwing(RuntimeException ex) throws Exception {
        Probe.next = ex;
        return mvc.perform(get("/probe/throw"));
    }

    private static ResultActions problem(ResultActions result, HttpStatus status, String code)
            throws Exception {
        return result.andExpect(status().is(status.value()))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(status.value()))
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.type").value("https://fitora.lk/problems/"
                        + code.toLowerCase().replace('_', '-')));
    }

    // ---- Fitora exceptions

    @Test
    void notFoundIs404WithItsCode() throws Exception {
        problem(throwing(new NotFoundException("LEAD_NOT_FOUND", "Lead not found",
                "No such lead in this gym.")), HttpStatus.NOT_FOUND, "LEAD_NOT_FOUND")
                .andExpect(jsonPath("$.title").value("Lead not found"))
                .andExpect(jsonPath("$.detail").value("No such lead in this gym."))
                .andExpect(jsonPath("$.instance").value("/probe/throw"));
        problem(throwing(new NotFoundException("Gone.")), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    @Test
    void businessRuleIs422WithExtensions() throws Exception {
        problem(throwing(new BusinessRuleException("MEMBERSHIP_EXPIRED", "Membership expired",
                "The membership ended.", Map.of("expiredOn", "2026-12-01"))),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBERSHIP_EXPIRED")
                .andExpect(jsonPath("$.expiredOn").value("2026-12-01"));
    }

    @Test
    void conflictIs409() throws Exception {
        problem(throwing(new ConflictException("Already there.")), HttpStatus.CONFLICT,
                "CONFLICT");
        problem(throwing(new ConflictException("ID_NUMBER_ALREADY_EXISTS", "Duplicate ID",
                "Taken.", Map.of("existingMemberNumber", "MEM-000001"))), HttpStatus.CONFLICT,
                "ID_NUMBER_ALREADY_EXISTS")
                .andExpect(jsonPath("$.existingMemberNumber").value("MEM-000001"));
    }

    // ---- Invalid input

    @Test
    void beanValidationOfTheBodyIs400WithFieldErrors() throws Exception {
        problem(mvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\" \",\"email\":\"nope\",\"code\":\"abcdefg\","
                                + "\"phone\":\"077\"}")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")
                .andExpect(jsonPath("$.fieldErrors[*].field",
                        containsInAnyOrder("name", "email", "code", "phone")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field=='name')].code").value("REQUIRED"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field=='email')].code")
                        .value("INVALID_EMAIL"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field=='code')].code").value("TOO_LONG"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field=='phone')].code")
                        .value("INVALID_PHONE"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field=='name')].message")
                        .value("This field is required."));
    }

    @Test
    void tooShortIsToldApartFromTooLong() throws Exception {
        mvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Nimali\",\"code\":\"a\"}"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("code"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_SHORT"));
    }

    @Test
    void parameterValidationIs400() throws Exception {
        problem(mvc.perform(get("/probe/size").param("size", "500")), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED")
                .andExpect(jsonPath("$.fieldErrors[0].field").value("size"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("OUT_OF_RANGE"));
    }

    @Test
    void constraintViolationsFromServicesAre400() throws Exception {
        var violations = Validation.buildDefaultValidatorFactory().getValidator()
                .validate(new Body("", null, null, null, null));
        problem(throwing(new ConstraintViolationException(violations)), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED")
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));
    }

    @Test
    void unreadableBodyIs400WithThePath() throws Exception {
        problem(mvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Nimali\",\"count\":\"many\"}")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")
                .andExpect(jsonPath("$.fieldErrors[0].field").value("count"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        problem(mvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":")), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")
                .andExpect(jsonPath("$.detail").value("The request body is malformed."))
                .andExpect(jsonPath("$.fieldErrors").isEmpty());
    }

    @Test
    void wrongParameterTypeIs400AndANonUuidIdIs404() throws Exception {
        problem(mvc.perform(get("/probe/size").param("size", "big")), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED")
                .andExpect(jsonPath("$.fieldErrors[0].field").value("size"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        problem(mvc.perform(get("/probe/items/not-a-uuid")), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    @Test
    void missingParameterIs400Required() throws Exception {
        problem(mvc.perform(get("/probe/required")), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")
                .andExpect(jsonPath("$.fieldErrors[0].field").value("q"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));
    }

    // ---- State and limits

    @Test
    void optimisticLockingIs409() throws Exception {
        problem(throwing(new OptimisticLockingFailureException("v1 != v2")), HttpStatus.CONFLICT,
                "CONCURRENT_UPDATE");
        problem(throwing(new OptimisticLockException("stale")), HttpStatus.CONFLICT,
                "CONCURRENT_UPDATE");
    }

    @Test
    void uploadTooLargeIs422() throws Exception {
        problem(throwing(new MaxUploadSizeExceededException(5L * 1024 * 1024)),
                HttpStatus.UNPROCESSABLE_ENTITY, "FILE_TOO_LARGE");
    }

    // ---- Access

    @Test
    void accessDeniedIs403AndAuthenticationFailureIs401() throws Exception {
        problem(throwing(named("org.springframework.security.access.AccessDeniedException")),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        problem(throwing(named("org.springframework.security.core.AuthenticationException")),
                HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED");
    }

    @Test
    void subclassesOfAccessDeniedAreMatchedToo() throws Exception {
        Class<? extends RuntimeException> denied =
                type("org.springframework.security.access.AccessDeniedException");
        Class<? extends RuntimeException> sub = new ByteBuddy().subclass(denied)
                .name("org.springframework.security.authorization.AuthorizationDeniedException")
                .make().load(denied.getClassLoader(), ClassLoadingStrategy.Default.WRAPPER)
                .getLoaded();
        problem(throwing(sub.getDeclaredConstructor().newInstance()), HttpStatus.FORBIDDEN,
                "FORBIDDEN");
    }

    // ---- Spring MVC and the rest

    @Test
    void otherSpringErrorsKeepTheirStatusAndGetACode() throws Exception {
        problem(mvc.perform(put("/probe/throw")), HttpStatus.METHOD_NOT_ALLOWED,
                "METHOD_NOT_ALLOWED");
        problem(mvc.perform(post("/probe/body").contentType(MediaType.TEXT_PLAIN).content("x")),
                HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE");
        problem(mvc.perform(get("/no/such/endpoint")), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    @Test
    void responseStatusAnnotationIsHonoured() throws Exception {
        problem(throwing(new GoneException()), HttpStatus.GONE, "GONE");
    }

    @Test
    void unexpectedErrorsAre500WithoutDetails() throws Exception {
        String body = problem(throwing(new IllegalStateException(SECRET)),
                HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR")
                .andExpect(jsonPath("$.detail").value("Something went wrong."))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("hunter2", "IllegalStateException", "db-01");
    }

    private static RuntimeException named(String className) throws Exception {
        return type(className).getDeclaredConstructor().newInstance();
    }

    /** A stand-in for a Spring Security exception, which isn't on the classpath. */
    private static Class<? extends RuntimeException> type(String className) {
        return new ByteBuddy().subclass(RuntimeException.class).name(className).make()
                .load(GlobalExceptionHandlerTest.class.getClassLoader(),
                        ClassLoadingStrategy.Default.WRAPPER)
                .getLoaded();
    }
}
