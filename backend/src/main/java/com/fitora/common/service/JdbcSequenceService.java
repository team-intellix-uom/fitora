package com.fitora.common.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.common.api.SequenceService;
import com.fitora.common.api.TenantContext;

/** {@link SequenceService} on the {@code tenant_sequences} table, one locked row per number. */
@Service
public class JdbcSequenceService implements SequenceService {

    private static final Pattern PREFIX = Pattern.compile("[A-Z]{2,10}");

    /** Prefixes whose numbers carry the business year and restart at 1 each year. */
    private static final Set<String> YEARLY = Set.of("INV", "RCPT");

    /** The period of prefixes that never restart. */
    private static final int NO_PERIOD = 0;

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final ZoneId businessZone;

    public JdbcSequenceService(JdbcTemplate jdbc, Clock clock, ZoneId defaultBusinessZone) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.businessZone = defaultBusinessZone;
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRED)
    public String next(String prefix) {
        if (prefix == null || !PREFIX.matcher(prefix).matches()) {
            throw new IllegalArgumentException("prefix must be 2 to 10 upper-case letters: "
                    + prefix);
        }
        UUID tenantId = TenantContext.requireTenantId();
        boolean yearly = YEARLY.contains(prefix);
        int period = yearly ? LocalDate.now(clock.withZone(businessZone)).getYear() : NO_PERIOD;

        jdbc.update("INSERT INTO tenant_sequences (tenant_id, prefix, period, last_value)"
                + " VALUES (?, ?, ?, 0) ON CONFLICT (tenant_id, prefix, period) DO NOTHING",
                tenantId, prefix, period);
        Long last = jdbc.queryForObject("SELECT last_value FROM tenant_sequences"
                + " WHERE tenant_id = ? AND prefix = ? AND period = ? FOR UPDATE",
                Long.class, tenantId, prefix, period);
        long value = last + 1;
        jdbc.update("UPDATE tenant_sequences SET last_value = ?"
                + " WHERE tenant_id = ? AND prefix = ? AND period = ?",
                value, tenantId, prefix, period);

        return yearly ? String.format("%s-%d-%06d", prefix, period, value)
                : String.format("%s-%06d", prefix, value);
    }
}
