package com.fitora.tenant.web.dto;

import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.service.BranchPatch;
import com.fitora.tenant.service.PatchField;
import com.fitora.tenant.service.TenantRuleException;
import com.fitora.tenant.service.TenantRuleException.FieldProblem;

/**
 * Reads a {@code POST /branches} or {@code PATCH /branches/{id}} body as JSON, so a field sent as
 * {@code null} (clear it) is told apart from one left out (keep it). Only the types are checked
 * here; {@code BranchService} checks the values.
 *
 * <p>Body: any of {@code { name, code, address, phone, email, timezone }} plus, for PATCH,
 * {@code active}. Unknown fields are ignored.
 */
public final class BranchRequestBody {

    private BranchRequestBody() {
    }

    /**
     * @param allowActive whether {@code active} is read (PATCH) or ignored (POST)
     * @throws TenantRuleException {@code 400 VALIDATION_FAILED} for a body that isn't a JSON object
     *     or a field of the wrong type ({@code INVALID_FORMAT})
     */
    public static BranchPatch parse(JsonNode body, boolean allowActive) {
        if (body == null || !body.isObject()) {
            throw TenantRuleException.validation("The request body must be a JSON object.",
                    List.of());
        }
        List<FieldProblem> problems = new ArrayList<>();
        BranchPatch patch = new BranchPatch(
                text(body, "name", problems),
                text(body, "code", problems),
                text(body, "address", problems),
                text(body, "phone", problems),
                text(body, "email", problems),
                text(body, "timezone", problems),
                allowActive ? bool(body, "active", problems) : PatchField.absent());
        if (!problems.isEmpty()) {
            throw TenantRuleException.validation(problems);
        }
        return patch;
    }

    private static PatchField<String> text(JsonNode body, String field,
            List<FieldProblem> problems) {
        if (!body.has(field)) {
            return PatchField.absent();
        }
        JsonNode value = body.get(field);
        if (value.isNull()) {
            return PatchField.of(null);
        }
        if (!value.isTextual()) {
            problems.add(new FieldProblem(field, FieldRules.INVALID_FORMAT));
            return PatchField.absent();
        }
        return PatchField.of(value.asText());
    }

    private static PatchField<Boolean> bool(JsonNode body, String field,
            List<FieldProblem> problems) {
        if (!body.has(field)) {
            return PatchField.absent();
        }
        JsonNode value = body.get(field);
        if (value.isNull()) {
            return PatchField.of(null);
        }
        if (!value.isBoolean()) {
            problems.add(new FieldProblem(field, FieldRules.INVALID_FORMAT));
            return PatchField.absent();
        }
        return PatchField.of(value.booleanValue());
    }
}
