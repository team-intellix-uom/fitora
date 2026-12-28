package com.fitora.crm.web;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import com.fitora.crm.domain.CrmFieldRules;
import com.fitora.crm.service.CrmRuleException;
import com.fitora.crm.service.CrmRuleException.FieldProblem;

/** {@code page}, {@code size} and {@code sort} of the CRM lists (docs/api/auth.md#paging). */
final class ListParams {

    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;

    private ListParams() {
    }

    /**
     * @param sortable the fields {@code sort} may name
     * @param defaultSort used when {@code sort} is not sent
     * @throws CrmRuleException {@code 400 VALIDATION_FAILED} ({@code OUT_OF_RANGE},
     *     {@code INVALID_SORT})
     */
    static Pageable pageable(Integer page, Integer size, String sort, Set<String> sortable,
            Sort defaultSort) {
        List<FieldProblem> problems = new ArrayList<>();
        int p = page == null ? 0 : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 0) {
            problems.add(new FieldProblem("page", CrmFieldRules.OUT_OF_RANGE));
        }
        if (s < 1 || s > MAX_SIZE) {
            problems.add(new FieldProblem("size", CrmFieldRules.OUT_OF_RANGE));
        }
        Sort order = defaultSort;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.strip().split(",");
            String field = parts[0].strip();
            String direction = parts.length > 1 ? parts[1].strip().toLowerCase(Locale.ROOT) : "asc";
            if (parts.length > 2 || !sortable.contains(field)
                    || !(direction.equals("asc") || direction.equals("desc"))) {
                problems.add(new FieldProblem("sort", CrmFieldRules.INVALID_SORT));
            } else {
                order = Sort.by(direction.equals("desc")
                        ? Sort.Order.desc(field) : Sort.Order.asc(field));
            }
        }
        if (!problems.isEmpty()) {
            throw CrmRuleException.validation(problems);
        }
        return PageRequest.of(p, s, order.and(Sort.by("id")));
    }
}
