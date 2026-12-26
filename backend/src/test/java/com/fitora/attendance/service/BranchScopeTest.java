package com.fitora.attendance.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.fitora.attendance.support.AttendanceCaller;
import com.fitora.attendance.support.AttendanceRole;
import com.fitora.common.api.ApiException;
import com.fitora.tenant.api.BranchApi;

class BranchScopeTest {

    private static final UUID COLOMBO = UUID.randomUUID();
    private static final UUID NUGEGODA = UUID.randomUUID();

    private final BranchApi branches = mock(BranchApi.class);

    private BranchScope scope(AttendanceRole role, List<UUID> callerBranches) {
        when(branches.isBranchOfCurrentTenant(COLOMBO)).thenReturn(true);
        when(branches.isBranchOfCurrentTenant(NUGEGODA)).thenReturn(true);
        return new BranchScope(branches, new AttendanceCaller() {
            @Override
            public AttendanceRole role() {
                return role;
            }

            @Override
            public List<UUID> branchIds() {
                return callerBranches;
            }
        });
    }

    private static void assertBranchRequired(Runnable call) {
        assertThatThrownBy(call::run).isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo("BRANCH_REQUIRED");
    }

    @Test
    void aCallersBranchIsTheScope() {
        BranchScope scope = scope(AttendanceRole.RECEPTIONIST, List.of(COLOMBO));

        assertThat(scope.require(" " + COLOMBO + " ")).isEqualTo(COLOMBO);
    }

    @Test
    void anOwnerMayUseEveryBranchOfTheGym() {
        BranchScope scope = scope(AttendanceRole.OWNER, List.of());

        assertThat(scope.require(NUGEGODA.toString())).isEqualTo(NUGEGODA);
    }

    @Test
    void aMissingOrMalformedHeaderIsBranchRequired() {
        BranchScope scope = scope(AttendanceRole.OWNER, List.of());

        assertBranchRequired(() -> scope.require(null));
        assertBranchRequired(() -> scope.require(" "));
        assertBranchRequired(() -> scope.require("colombo"));
        verify(branches, never()).isBranchOfCurrentTenant(any());
    }

    @Test
    void anotherGymsOrAnotherStaffBranchIsBranchRequired() {
        BranchScope owner = scope(AttendanceRole.OWNER, List.of());
        assertBranchRequired(() -> owner.require(UUID.randomUUID().toString()));

        BranchScope reception = scope(AttendanceRole.RECEPTIONIST, List.of(COLOMBO));
        assertBranchRequired(() -> reception.require(NUGEGODA.toString()));
    }
}
