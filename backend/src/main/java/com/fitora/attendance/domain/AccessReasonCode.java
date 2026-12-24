package com.fitora.attendance.domain;

/**
 * The check-in decision codes of docs/api/attendance.md#access-reason-codes. They come from
 * Member 3's {@code MembershipValidationApi}; attendance adds none of its own. Only {@link #OK}
 * lets the member in.
 *
 * <p>{@link #message()} is the English text of {@code CheckInResult.message}, for logs; the UI
 * builds its own copy from the code.
 */
public enum AccessReasonCode {
    OK("Access granted"),
    NO_MEMBERSHIP("No active membership"),
    NOT_STARTED("Membership has not started"),
    EXPIRED("Membership expired"),
    FROZEN("Membership is frozen"),
    CANCELLED("Membership was cancelled"),
    BRANCH_NOT_ALLOWED("Membership is not valid at this branch"),
    OUTSIDE_ALLOWED_TIME("Outside the allowed hours of the plan"),
    MEMBER_ARCHIVED("Member is archived");

    private final String message;

    AccessReasonCode(String message) {
        this.message = message;
    }

    public String message() {
        return message;
    }

    public boolean allowed() {
        return this == OK;
    }
}
