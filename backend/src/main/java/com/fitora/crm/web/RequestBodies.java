package com.fitora.crm.web;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fitora.crm.domain.CrmFieldRules;
import com.fitora.crm.domain.FollowUpChannel;
import com.fitora.crm.domain.LeadSource;
import com.fitora.crm.service.CrmRuleException;
import com.fitora.crm.service.CrmRuleException.FieldProblem;
import com.fitora.crm.service.FollowUpPatch;
import com.fitora.crm.service.LeadPatch;
import com.fitora.crm.service.PatchField;

/**
 * Reads request bodies after the role check, so a caller without access gets {@code 403}, not the
 * errors of its body. A value of the wrong type is {@code 400 VALIDATION_FAILED} with an
 * {@code INVALID_FORMAT} entry for its path. PATCH bodies keep "sent as null" apart from "left
 * out". Unknown fields are ignored.
 */
@Component
class RequestBodies {

    private final ObjectMapper mapper;

    RequestBodies(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    /** The body as {@code type}. */
    <T> T read(JsonNode body, Class<T> type) {
        requireObject(body);
        try {
            return mapper.treeToValue(body, type);
        } catch (JsonMappingException e) {
            throw CrmRuleException.validation("The request body is malformed.",
                    List.of(new FieldProblem(path(e), CrmFieldRules.INVALID_FORMAT)));
        } catch (JsonProcessingException e) {
            throw CrmRuleException.validation("The request body is malformed.", List.of());
        }
    }

    /** {@code PATCH /leads/{id}}. */
    LeadPatch leadPatch(JsonNode body) {
        requireObject(body);
        List<FieldProblem> problems = new ArrayList<>();
        LeadPatch patch = new LeadPatch(
                field(body, "firstName", String.class, problems),
                field(body, "lastName", String.class, problems),
                field(body, "phone", String.class, problems),
                field(body, "email", String.class, problems),
                field(body, "source", LeadSource.class, problems),
                field(body, "sourceDetail", String.class, problems),
                field(body, "interest", String.class, problems),
                field(body, "notes", String.class, problems),
                field(body, "branchId", UUID.class, problems));
        throwIfAny(problems);
        return patch;
    }

    /** {@code PATCH /leads/{id}/followups/{followUpId}}. */
    FollowUpPatch followUpPatch(JsonNode body) {
        requireObject(body);
        List<FieldProblem> problems = new ArrayList<>();
        FollowUpPatch patch = new FollowUpPatch(
                field(body, "channel", FollowUpChannel.class, problems),
                field(body, "dueAt", Instant.class, problems),
                field(body, "notes", String.class, problems));
        throwIfAny(problems);
        return patch;
    }

    private <T> PatchField<T> field(JsonNode body, String name, Class<T> type,
            List<FieldProblem> problems) {
        if (!body.has(name)) {
            return PatchField.absent();
        }
        JsonNode value = body.get(name);
        if (value.isNull()) {
            return PatchField.of(null);
        }
        if (type == String.class && !value.isTextual()) {
            problems.add(new FieldProblem(name, CrmFieldRules.INVALID_FORMAT));
            return PatchField.absent();
        }
        try {
            return PatchField.of(mapper.treeToValue(value, type));
        } catch (JsonProcessingException | IllegalArgumentException e) {
            problems.add(new FieldProblem(name, CrmFieldRules.INVALID_FORMAT));
            return PatchField.absent();
        }
    }

    private static void requireObject(JsonNode body) {
        if (body == null || !body.isObject()) {
            throw CrmRuleException.validation("The request body must be a JSON object.",
                    List.of());
        }
    }

    private static void throwIfAny(List<FieldProblem> problems) {
        if (!problems.isEmpty()) {
            throw CrmRuleException.validation(problems);
        }
    }

    /** Jackson path to the request property path, e.g. {@code firstFollowUp.dueAt}. */
    static String path(JsonMappingException e) {
        StringBuilder field = new StringBuilder();
        for (JsonMappingException.Reference ref : e.getPath()) {
            if (ref.getFieldName() != null) {
                if (!field.isEmpty()) {
                    field.append('.');
                }
                field.append(ref.getFieldName());
            } else if (ref.getIndex() >= 0) {
                field.append('[').append(ref.getIndex()).append(']');
            }
        }
        return field.toString();
    }
}
