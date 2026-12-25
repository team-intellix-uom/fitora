package com.fitora.member.service;

import static com.fitora.member.repository.MemberSpecifications.hasStatusIn;
import static com.fitora.member.repository.MemberSpecifications.inHomeBranch;
import static com.fitora.member.repository.MemberSpecifications.inTenant;
import static com.fitora.member.repository.MemberSpecifications.matches;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.auth.api.CurrentUser;
import com.fitora.common.api.ApiException;
import com.fitora.common.api.BusinessRuleException;
import com.fitora.common.api.PageResponse;
import com.fitora.common.api.SequenceService;
import com.fitora.common.api.StorageService;
import com.fitora.common.api.TenantContext;
import com.fitora.member.api.MemberNotFoundException;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.api.MemberValidationException;
import com.fitora.member.api.MemberValidationException.FieldProblem;
import com.fitora.member.domain.Address;
import com.fitora.member.domain.EmergencyContact;
import com.fitora.member.domain.HealthWarning;
import com.fitora.member.domain.IdType;
import com.fitora.member.domain.Member;
import com.fitora.member.domain.MemberStatus;
import com.fitora.member.domain.PortalAccess;
import com.fitora.member.events.MemberCreatedEvent;
import com.fitora.member.repository.MemberNoteRepository;
import com.fitora.member.repository.MemberRepository;
import com.fitora.member.support.MemberTrainerDirectory;
import com.fitora.member.web.dto.AddressDto;
import com.fitora.member.web.dto.ArchiveMemberRequest;
import com.fitora.member.web.dto.EmergencyContactInput;
import com.fitora.member.web.dto.EmergencyContactResponse;
import com.fitora.member.web.dto.HealthWarningInput;
import com.fitora.member.web.dto.HealthWarningResponse;
import com.fitora.member.web.dto.MemberResponse;
import com.fitora.member.web.dto.MemberSummaryResponse;
import com.fitora.member.web.dto.QrTokenResponse;
import com.fitora.member.web.dto.RegisterMemberRequest;
import com.fitora.member.web.dto.UpdateMemberRequest;
import com.fitora.tenant.api.BranchApi;

/**
 * Member records (docs/api/members.md). The tenant always comes from {@link TenantContext} (bound
 * from the access token; until auth, by the tenant module's dev filter), and every query filters by
 * it: a member of another tenant is simply not found. Branches are checked through
 * {@link BranchApi}.
 *
 * <p>TODO(M2): for non-owners also check that the member's home branch is one of the caller's
 * ({@code CurrentUser.canActIn}, 403 FORBIDDEN). Roles are checked by the controllers.
 */
@Service
public class MemberService {

    public static final int MAX_PAGE_SIZE = 100;

    private static final int QR_TOKEN_ATTEMPTS = 3;

    /** Member numbers are {@code MEM-000001}, {@code MEM-000002}, ... per tenant. */
    private static final String NUMBER_PREFIX = "MEM";

    /** Sortable request fields and the entity properties behind them. */
    private static final Map<String, String> SORTABLE = Map.of(
            "memberNumber", "memberSeq",
            "lastName", "lastName",
            "joinedOn", "joinedOn",
            "createdAt", "createdAt");

    private static final Set<MemberStatus> DEFAULT_STATUSES =
            EnumSet.of(MemberStatus.ACTIVE, MemberStatus.INACTIVE);

    private final MemberRepository members;
    private final MemberNoteRepository notes;
    private final SequenceService sequences;
    private final MemberTenantLock tenantLock;
    private final QrTokenGenerator qrTokens;
    private final MemberMapper mapper;
    private final BranchApi branches;
    private final MemberTrainerDirectory trainers;
    private final StorageService storage;
    private final CurrentUser currentUser;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final ZoneId zone;

    public MemberService(MemberRepository members, MemberNoteRepository notes, SequenceService sequences,
            MemberTenantLock tenantLock, QrTokenGenerator qrTokens, MemberMapper mapper,
            BranchApi branches, MemberTrainerDirectory trainers, StorageService storage,
            CurrentUser currentUser, ApplicationEventPublisher events, Clock clock, ZoneId zone) {
        this.events = events;
        this.members = members;
        this.notes = notes;
        this.sequences = sequences;
        this.tenantLock = tenantLock;
        this.qrTokens = qrTokens;
        this.mapper = mapper;
        this.branches = branches;
        this.trainers = trainers;
        this.storage = storage;
        this.currentUser = currentUser;
        this.clock = clock;
        this.zone = zone;
    }

    /**
     * Registers an ACTIVE member in {@code homeBranchId}, or in the current branch when the body
     * names none.
     *
     * @param currentBranchId the {@code X-Branch-Id}; {@code 403 FORBIDDEN} unless a branch of this
     *     gym
     */
    @Transactional
    public MemberResponse register(RegisterMemberRequest request, UUID currentBranchId) {
        requireCurrentBranch(currentBranchId);
        return mapper.toResponse(registerMember(request, currentBranchId, null));
    }

    /**
     * Shared by the endpoint and {@code MemberApi.createFromLead}; call inside a transaction.
     * Publishes {@link MemberCreatedEvent} ({@code leadId} may be null). The caller checks
     * {@code currentBranchId} when it is an {@code X-Branch-Id}; a home branch outside this gym is
     * {@code BRANCH_NOT_IN_TENANT} here.
     */
    Member registerMember(RegisterMemberRequest request, UUID currentBranchId, UUID leadId) {
        UUID tenantId = TenantContext.requireTenantId();
        UUID homeBranchId = request.homeBranchId() != null ? request.homeBranchId() : currentBranchId;
        requireBranchOfTenant(homeBranchId);
        String idNumber = normaliseIdNumber(request.idNumber());

        tenantLock.lock(tenantId);
        rejectDuplicateId(tenantId, request.idType(), idNumber, null);
        String number = sequences.next(NUMBER_PREFIX);
        int seq = Integer.parseInt(number.substring(NUMBER_PREFIX.length() + 1));

        Instant now = now();
        Member member = new Member(tenantId, seq, number, unusedQrToken(), now);
        applyPersonalDetails(member, request.firstName(), request.lastName(), request.preferredName(),
                request.phone(), request.email(), request.address());
        member.setGender(request.gender());
        member.setDateOfBirth(request.dateOfBirth());
        member.setIdentity(request.idType(), idNumber);
        member.setHomeBranchId(homeBranchId);
        member.setJoinedOn(request.joinedOn() != null ? request.joinedOn() : today());
        for (EmergencyContactInput c : request.emergencyContacts()) {
            member.addEmergencyContact(c.name().strip(), c.relationship().strip(), c.phone(),
                    blankToNull(c.alternatePhone()));
        }
        if (request.healthWarnings() != null) {
            for (HealthWarningInput w : request.healthWarnings()) {
                member.addHealthWarning(w.condition().strip(), w.severity(), blankToNull(w.notes()),
                        w.active() == null || w.active(), now);
            }
        }
        // TODO(M2-auth): when createPortalAccess is true, ask the auth module to invite a MEMBER
        // user (409 EMAIL_ALREADY_EXISTS) and set portalAccess to INVITED. Until then it stays NONE.
        // TODO(F6): AuditService.record(MEMBER_REGISTERED).
        Member saved = members.saveAndFlush(member);
        events.publishEvent(new MemberCreatedEvent(saved.getId(), tenantId, saved.getMemberNumber(),
                saved.getHomeBranchId(), leadId, saved.getCreatedAt()));
        return saved;
    }

    /**
     * Members whose home branch is {@code branchId} (the {@code X-Branch-Id}; {@code 403 FORBIDDEN}
     * unless a branch of this gym). Archived and erased only when asked for.
     */
    @Transactional(readOnly = true)
    public PageResponse<MemberSummaryResponse> search(UUID branchId, String search,
            List<MemberStatus> statuses, Pageable pageable) {
        UUID tenantId = TenantContext.requireTenantId();
        requireCurrentBranch(branchId);
        Set<MemberStatus> wanted = statuses == null || statuses.isEmpty()
                ? DEFAULT_STATUSES
                : EnumSet.copyOf(statuses);
        Page<Member> page = members.findAll(
                inTenant(tenantId).and(inHomeBranch(branchId)).and(hasStatusIn(wanted))
                        .and(matches(search)),
                toEntityPageable(pageable));
        return mapper.toSummaryPage(page);
    }

    @Transactional(readOnly = true)
    public MemberResponse get(UUID id) {
        return mapper.toResponse(find(id));
    }

    @Transactional
    public MemberResponse update(UUID id, UpdateMemberRequest request) {
        UUID tenantId = TenantContext.requireTenantId();
        Member member = find(id);
        requireNotArchived(member);
        UUID homeBranchId = request.homeBranchId() != null ? request.homeBranchId() : member.getHomeBranchId();
        requireBranchOfTenant(homeBranchId);
        String email = normaliseEmail(request.email());
        if (email == null && member.getPortalAccess() != PortalAccess.NONE) {
            throw new BusinessRuleException("EMAIL_REQUIRED_FOR_PORTAL",
                    "Email required for portal access",
                    "This member has portal access, so the email can't be cleared.");
        }
        String idNumber = normaliseIdNumber(request.idNumber());
        tenantLock.lock(tenantId);
        rejectDuplicateId(tenantId, request.idType(), idNumber, member.getId());

        applyPersonalDetails(member, request.firstName(), request.lastName(), request.preferredName(),
                request.phone(), request.email(), request.address());
        member.setGender(request.gender());
        member.setDateOfBirth(request.dateOfBirth());
        member.setIdentity(request.idType(), idNumber);
        member.setHomeBranchId(homeBranchId);
        if (request.joinedOn() != null) {
            member.setJoinedOn(request.joinedOn());
        }
        member.changeStatus(request.status());
        member.touch(now());
        // TODO(F6): AuditService.record(MEMBER_UPDATED, { before, after }).
        return mapper.toResponse(members.saveAndFlush(member));
    }

    /** Replaces the emergency contacts (already validated: 1 to 5). */
    @Transactional
    public List<EmergencyContactResponse> replaceEmergencyContacts(UUID id,
            List<EmergencyContactInput> contacts) {
        Member member = find(id);
        requireNotArchived(member);
        member.replaceEmergencyContacts(contacts.stream()
                .map(c -> new EmergencyContact.Data(c.id(), c.name().strip(),
                        c.relationship().strip(), c.phone(), blankToNull(c.alternatePhone())))
                .toList());
        member.touch(now());
        // TODO(F6): AuditService.record(MEMBER_EMERGENCY_CONTACTS_UPDATED).
        return mapper.toContacts(members.saveAndFlush(member));
    }

    /** Replaces the health warnings (already validated). Inactive ones are the history. */
    @Transactional
    public List<HealthWarningResponse> replaceHealthWarnings(UUID id,
            List<HealthWarningInput> warnings) {
        Member member = find(id);
        requireNotArchived(member);
        Instant now = now();
        member.replaceHealthWarnings(warnings.stream()
                .map(w -> new HealthWarning.Data(w.id(), w.condition().strip(), w.severity(),
                        blankToNull(w.notes()), w.active() == null || w.active()))
                .toList(), now);
        member.touch(now);
        // TODO(F6): AuditService.record(MEMBER_HEALTH_WARNINGS_UPDATED).
        return mapper.toWarnings(members.saveAndFlush(member));
    }

    /** Assigns {@code trainerId}, or unassigns when it is {@code null}. */
    @Transactional
    public MemberResponse assignTrainer(UUID id, UUID trainerId) {
        return mapper.toResponse(assignTrainerTo(id, trainerId));
    }

    /** Shared by the endpoint and {@code MemberApi}; call inside a transaction. */
    Member assignTrainerTo(UUID id, UUID trainerId) {
        Member member = find(id);
        requireNotArchived(member);
        if (trainerId != null
                && !trainers.isEligible(member.getTenantId(), trainerId, member.getHomeBranchId())) {
            throw new MemberRuleException(HttpStatus.UNPROCESSABLE_ENTITY, "TRAINER_NOT_ELIGIBLE",
                    "Trainer not eligible",
                    "Choose an active trainer who works at this member's home branch.",
                    List.of(new FieldProblem("trainerId", "TRAINER_NOT_ELIGIBLE")));
        }
        member.assignTrainer(trainerId, now());
        // TODO(F6): AuditService.record(MEMBER_TRAINER_ASSIGNED).
        return members.saveAndFlush(member);
    }

    /** A fresh random token; the old one stops working. */
    @Transactional
    public QrTokenResponse regenerateQrToken(UUID id) {
        Member member = find(id);
        requireNotArchived(member);
        member.regenerateQrToken(unusedQrToken(), now());
        // TODO(F6): AuditService.record(MEMBER_QR_REGENERATED).
        return new QrTokenResponse(members.saveAndFlush(member).getQrToken());
    }

    /**
     * A token no member has. With 256 random bits a clash is practically impossible; the check
     * makes it explicit and {@code uq_member_qr_token} is the backstop.
     */
    private String unusedQrToken() {
        for (int attempt = 0; attempt < QR_TOKEN_ATTEMPTS; attempt++) {
            String token = qrTokens.newToken();
            if (!members.existsByQrToken(token)) {
                return token;
            }
        }
        throw new IllegalStateException("No unused QR token after " + QR_TOKEN_ATTEMPTS + " attempts");
    }

    @Transactional
    public MemberResponse archive(UUID id, ArchiveMemberRequest request) {
        Member member = find(id);
        requireNotErased(member);
        if (member.isArchived()) {
            throw new BusinessRuleException("MEMBER_ALREADY_ARCHIVED",
                    "Member already archived", "This member is already archived.");
        }
        // TODO(M2-auth): disable the member's portal user and revoke their sessions.
        // TODO(M3): 422 MEMBER_HAS_ACTIVE_MEMBERSHIP once the membership module exposes it.
        // TODO(F6): AuditService.record(MEMBER_ARCHIVED).
        member.archive(request != null ? blankToNull(request.reason()) : null, now());
        return mapper.toResponse(members.saveAndFlush(member));
    }

    @Transactional
    public MemberResponse restore(UUID id) {
        UUID tenantId = TenantContext.requireTenantId();
        Member member = find(id);
        requireNotErased(member);
        if (!member.isArchived()) {
            throw new BusinessRuleException("MEMBER_NOT_ARCHIVED",
                    "Member not archived", "Only an archived member can be restored.");
        }
        tenantLock.lock(tenantId);
        rejectDuplicateId(tenantId, member.getIdType(), member.getIdNumber(), member.getId());
        // TODO(M2-auth): re-enable the member's portal user (without signing them in).
        // TODO(F6): AuditService.record(MEMBER_RESTORED).
        member.restore(now());
        return mapper.toResponse(members.saveAndFlush(member));
    }

    /**
     * Clears an archived member's personal data for good. The row, its id and its member number stay,
     * because other modules' history refers to them. The row lock keeps a note from being added
     * meanwhile.
     */
    @Transactional
    public MemberResponse erase(UUID id) {
        UUID tenantId = TenantContext.requireTenantId();
        Member member = members.findForUpdate(id, tenantId).orElseThrow(MemberNotFoundException::new);
        requireNotErased(member);
        if (!member.isArchived()) {
            throw new BusinessRuleException("MEMBER_NOT_ARCHIVED", "Member not archived",
                    "Archive the member before erasing their personal data");
        }
        String photoKey = member.getPhotoKey();
        notes.deleteAllOfMember(tenantId, id);
        member.erase(currentUser.id(), unusedQrToken(), now());
        // TODO(M2-auth): delete or anonymise the unlinked portal user and revoke their sessions.
        // TODO(M2): delete the member's documents and their files once documents are built.
        // TODO(F6): AuditService.record(MEMBER_ERASED), without the erased values.
        Member erased = members.saveAndFlush(member);
        if (photoKey != null) {
            // Last, so a failure rolls everything back and the owner can try again.
            storage.delete(photoKey);
        }
        return mapper.toResponse(erased);
    }

    private Member find(UUID id) {
        return members.findByIdAndTenantId(id, TenantContext.requireTenantId())
                .orElseThrow(MemberNotFoundException::new);
    }

    /**
     * {@code 422 MEMBER_ARCHIVED} or {@code MEMBER_ERASED}: every write except restore and erase
     * needs a member that is neither.
     */
    static void requireNotArchived(Member member) {
        requireNotErased(member);
        if (member.isArchived()) {
            throw new MemberRuleException(HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED",
                    "Member archived", "Restore the member before changing it.");
        }
    }

    private static void requireNotErased(Member member) {
        if (member.isErased()) {
            throw new MemberRuleException(HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ERASED",
                    "Member erased",
                    "This member's personal data was erased, so the record can't be changed.");
        }
    }

    /**
     * {@code 403 FORBIDDEN} unless the {@code X-Branch-Id} is a branch of this gym: it can't be one
     * of the caller's branches otherwise (docs/api/members.md#branch-access).
     *
     * <p>TODO(M2): also 403 when it isn't one of the caller's own branches (non-owners).
     */
    private void requireCurrentBranch(UUID branchId) {
        if (!branches.isBranchOfCurrentTenant(branchId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden",
                    "You can't act in this branch.");
        }
    }

    // TODO(M2): also check that the caller may act in this branch (403 FORBIDDEN otherwise).
    private void requireBranchOfTenant(UUID branchId) {
        if (!branches.isBranchOfCurrentTenant(branchId)) {
            throw new MemberValidationException("BRANCH_NOT_IN_TENANT",
                    "The home branch is not a branch of this gym.",
                    List.of(new FieldProblem("homeBranchId", "BRANCH_NOT_IN_TENANT")));
        }
    }

    /**
     * {@code 409} when another non-archived member of the tenant has this ID document. Erased members
     * have none, so they never match.
     */
    private void rejectDuplicateId(UUID tenantId, IdType idType, String idNumber, UUID excludedId) {
        Optional<Member> existing = excludedId == null
                ? members.findFirstByTenantIdAndIdTypeAndIdNumberAndStatusNot(
                        tenantId, idType, idNumber, MemberStatus.ARCHIVED)
                : members.findFirstByTenantIdAndIdTypeAndIdNumberAndStatusNotAndIdNot(
                        tenantId, idType, idNumber, MemberStatus.ARCHIVED, excludedId);
        existing.ifPresent(other -> {
            throw duplicateId(other.getId(), other.getMemberNumber());
        });
    }

    static MemberRuleException duplicateId(UUID existingId, String existingNumber) {
        Map<String, Object> extensions = existingId == null
                ? Map.of()
                : Map.of("existingMemberId", existingId, "existingMemberNumber", existingNumber);
        return new MemberRuleException(HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS",
                "ID number already registered",
                "Another member of this gym is registered with the same ID.", extensions);
    }

    private static void applyPersonalDetails(Member member, String firstName, String lastName,
            String preferredName, String phone, String email, AddressDto address) {
        member.setFirstName(firstName.strip());
        member.setLastName(lastName.strip());
        member.setPreferredName(blankToNull(preferredName));
        member.setPhone(phone);
        member.setEmail(normaliseEmail(email));
        member.setAddress(new Address(address.line1().strip(), blankToNull(address.line2()),
                address.city().strip(), blankToNull(address.postalCode())));
    }

    /** Clamps the size, maps sort fields to entity properties and adds a stable tie-breaker. */
    private static Pageable toEntityPageable(Pageable requested) {
        List<Sort.Order> orders = new ArrayList<>();
        for (Sort.Order order : requested.getSort()) {
            String property = SORTABLE.get(order.getProperty());
            if (property == null) {
                throw new MemberValidationException("VALIDATION_FAILED",
                        "Sort by memberNumber, lastName, joinedOn or createdAt.",
                        List.of(new FieldProblem("sort", "INVALID_SORT")));
            }
            orders.add(new Sort.Order(order.getDirection(), property));
        }
        if (orders.isEmpty()) {
            orders.add(Sort.Order.desc("createdAt"));
        }
        orders.add(Sort.Order.asc("id"));
        int size = Math.min(Math.max(requested.getPageSize(), 1), MAX_PAGE_SIZE);
        return PageRequest.of(requested.getPageNumber(), size, Sort.by(orders));
    }

    private static String normaliseIdNumber(String idNumber) {
        return idNumber.strip().toUpperCase(Locale.ROOT);
    }

    private static String normaliseEmail(String email) {
        String value = blankToNull(email);
        return value == null ? null : value.toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private Instant now() {
        // PostgreSQL keeps microseconds; truncating keeps responses equal to what a reload returns.
        return Instant.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }
}
