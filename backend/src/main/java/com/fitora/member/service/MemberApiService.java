package com.fitora.member.service;

import static com.fitora.member.repository.MemberSpecifications.hasStatusIn;
import static com.fitora.member.repository.MemberSpecifications.inTenant;
import static com.fitora.member.repository.MemberSpecifications.matches;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.common.api.TenantContext;
import com.fitora.member.api.CreateMemberFromLead;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.member.api.MemberSummary;
import com.fitora.member.api.MemberValidationException;
import com.fitora.member.api.MemberValidationException.FieldProblem;
import com.fitora.member.domain.Gender;
import com.fitora.member.domain.IdType;
import com.fitora.member.domain.Member;
import com.fitora.member.domain.MemberStatus;
import com.fitora.member.repository.MemberRepository;
import com.fitora.member.web.dto.AddressDto;
import com.fitora.member.web.dto.EmergencyContactInput;
import com.fitora.member.web.dto.RegisterMemberRequest;

import jakarta.validation.Validator;

/** {@link MemberApi} on top of {@link MemberService}, so both share every rule. */
@Service
class MemberApiService implements MemberApi {

    private static final Set<MemberStatus> NOT_ARCHIVED =
            EnumSet.of(MemberStatus.ACTIVE, MemberStatus.INACTIVE);

    private static final Sort PICKER_ORDER = Sort.by("lastName", "firstName", "memberSeq");

    private final MemberRepository members;
    private final MemberService service;
    private final MemberMapper mapper;
    private final Validator validator;

    MemberApiService(MemberRepository members, MemberService service, MemberMapper mapper,
            Validator validator) {
        this.members = members;
        this.service = service;
        this.mapper = mapper;
        this.validator = validator;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<MemberSummary> getSummary(UUID memberId) {
        if (memberId == null) {
            return Optional.empty();
        }
        return members.findByIdAndTenantId(memberId, TenantContext.requireTenantId())
                .map(mapper::toApiSummary);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<MemberSummary> findByQrToken(String qrToken) {
        if (qrToken == null || qrToken.isBlank()) {
            return Optional.empty();
        }
        return members.findByQrTokenAndTenantId(qrToken.strip(), TenantContext.requireTenantId())
                .map(mapper::toApiSummary);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<UUID> findPortalUserId(UUID memberId) {
        if (memberId == null) {
            return Optional.empty();
        }
        return members.findByIdAndTenantId(memberId, TenantContext.requireTenantId())
                .map(Member::getPortalUserId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<MemberSummary> findByTrainer(UUID trainerId) {
        if (trainerId == null) {
            return List.of();
        }
        return members.findByTenantIdAndAssignedTrainerIdAndStatusNotOrderByMemberSeqAsc(
                        TenantContext.requireTenantId(), trainerId, MemberStatus.ARCHIVED)
                .stream()
                .map(mapper::toApiSummary)
                .toList();
    }

    @Override
    @Transactional
    public MemberSummary assignTrainer(UUID memberId, UUID trainerId) {
        return mapper.toApiSummary(service.assignTrainerTo(memberId, trainerId));
    }

    @Override
    @Transactional(readOnly = true)
    public List<MemberPickerItem> searchForPicker(String query, int limit) {
        Specification<Member> match = matches(query);
        if (match == null) {
            return List.of();
        }
        int size = Math.min(Math.max(limit, 1), MAX_PICKER_LIMIT);
        return members.findAll(
                        inTenant(TenantContext.requireTenantId()).and(hasStatusIn(NOT_ARCHIVED)).and(match),
                        PageRequest.of(0, size, PICKER_ORDER))
                .stream()
                .map(mapper::toPickerItem)
                .toList();
    }

    @Override
    @Transactional
    public MemberSummary createFromLead(CreateMemberFromLead command) {
        RegisterMemberRequest request = toRegisterRequest(command);
        return mapper.toApiSummary(service.registerMember(request, command.homeBranchId(),
                command.leadId()));
    }

    /**
     * The register body this command stands for, validated with the register rules. Unknown enum
     * values are {@code INVALID_FORMAT}, as they would be in a JSON body.
     */
    private RegisterMemberRequest toRegisterRequest(CreateMemberFromLead c) {
        List<FieldProblem> problems = new ArrayList<>();
        Gender gender = parse(Gender.class, c.gender(), "gender", problems);
        IdType idType = parse(IdType.class, c.idType(), "idType", problems);
        if (c.homeBranchId() == null) {
            problems.add(new FieldProblem("homeBranchId", "REQUIRED"));
        }
        AddressDto address = c.address() == null ? null : new AddressDto(c.address().line1(),
                c.address().line2(), c.address().city(), c.address().postalCode());
        List<EmergencyContactInput> contacts = c.emergencyContacts() == null ? null
                : c.emergencyContacts().stream()
                        .map(e -> e == null ? null : new EmergencyContactInput(null, e.name(),
                                e.relationship(), e.phone(), e.alternatePhone()))
                        .toList();
        RegisterMemberRequest request = new RegisterMemberRequest(c.firstName(), c.lastName(),
                c.preferredName(), gender, c.dateOfBirth(), c.phone(), c.email(), address, idType,
                c.idNumber(), c.homeBranchId(), c.joinedOn(), contacts, null, false);

        Set<String> formatErrors = new HashSet<>();
        problems.forEach(p -> formatErrors.add(p.field()));
        validator.validate(request).stream()
                .map(v -> new FieldProblem(v.getPropertyPath().toString(), v.getMessage()))
                .filter(p -> !formatErrors.contains(p.field()))
                .distinct()
                .sorted(Comparator.comparing(FieldProblem::field).thenComparing(FieldProblem::code))
                .forEach(problems::add);
        if (!problems.isEmpty()) {
            throw new MemberValidationException("VALIDATION_FAILED", "Some fields are invalid.",
                    problems);
        }
        return request;
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value, String field,
            List<FieldProblem> problems) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Enum.valueOf(type, value.strip());
        } catch (IllegalArgumentException e) {
            problems.add(new FieldProblem(field, "INVALID_FORMAT"));
            return null;
        }
    }
}
