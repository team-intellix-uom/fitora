package com.fitora.tenant.support;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.common.api.TenantContext;
import com.fitora.tenant.api.CurrencyCode;
import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.domain.Branch;
import com.fitora.tenant.domain.Tenant;
import com.fitora.tenant.domain.TenantOwner;
import com.fitora.tenant.domain.TenantStatusHistory;
import com.fitora.tenant.repository.BranchRepository;
import com.fitora.tenant.repository.TenantRepository;
import com.fitora.tenant.repository.TenantStatusHistoryRepository;

/**
 * Profile {@code dev} only: adds the frontend's two demo gyms with the fixed ids of
 * {@code frontend/src/mocks/db.ts}, so the frontend's mock-auth users and other modules' dev
 * stand-ins (e.g. the member module's {@code DEV_TENANT_ID}) point at real rows. Each gym is added
 * only if it is missing, so restarts are safe. Never in a migration: production has no demo data.
 */
@Component
@Profile("dev")
public class DevTenantSeeder implements ApplicationRunner {

    public static final UUID ATLAS_TENANT_ID = uuid("aa");
    public static final UUID PULSE_TENANT_ID = uuid("bb");
    public static final UUID ATLAS_COLOMBO_BRANCH_ID = uuid("b1");
    public static final UUID ATLAS_NUGEGODA_BRANCH_ID = uuid("b2");
    public static final UUID PULSE_KANDY_BRANCH_ID = uuid("b3");

    private static final Logger LOG = LoggerFactory.getLogger(DevTenantSeeder.class);

    private final TenantRepository tenants;
    private final BranchRepository branches;
    private final TenantStatusHistoryRepository history;
    private final Clock clock;
    private final ZoneId zone;

    public DevTenantSeeder(TenantRepository tenants, BranchRepository branches,
            TenantStatusHistoryRepository history, Clock clock,
            ZoneId defaultBusinessZone) {
        this.tenants = tenants;
        this.branches = branches;
        this.history = history;
        this.clock = clock;
        this.zone = defaultBusinessZone;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        LocalDate today = LocalDate.now(clock.withZone(zone));

        if (!tenants.existsById(ATLAS_TENANT_ID)) {
            Tenant atlas = Tenant.register(ATLAS_TENANT_ID, "Atlas Fitness", "atlas-fitness",
                    "+94771000001", "10 Main Street, Colombo", zone.getId(), PlanCode.PREMIUM,
                    CurrencyCode.LKR, false,
                    new TenantOwner("Nimal Perera", "owner@atlasfitness.lk", "+94771000001"),
                    now, today);
            tenants.saveAndFlush(atlas);
            registered(atlas, now);
            branches.save(branch(ATLAS_COLOMBO_BRANCH_ID, ATLAS_TENANT_ID, "Colombo", "CMB",
                    "10 Colombo Road, Colombo", "+94112000000", now));
            branches.save(branch(ATLAS_NUGEGODA_BRANCH_ID, ATLAS_TENANT_ID, "Nugegoda", "NUG",
                    "11 Nugegoda Road, Colombo", "+94112000001", now));
            LOG.info("Dev seed: added Atlas Fitness (Colombo, Nugegoda)");
        }
        if (!tenants.existsById(PULSE_TENANT_ID)) {
            Tenant pulse = Tenant.register(PULSE_TENANT_ID, "Pulse Studio", "pulse-studio",
                    "+94812000001", "11 Main Street, Kandy", zone.getId(), PlanCode.BASIC,
                    CurrencyCode.LKR, true,
                    new TenantOwner("Ayesha Ranasinghe", "owner@pulsestudio.lk",
                            "+94812000001"), now, today);
            tenants.saveAndFlush(pulse);
            registered(pulse, now);
            branches.save(branch(PULSE_KANDY_BRANCH_ID, PULSE_TENANT_ID, "Kandy", "KDY",
                    "11 Kandy Road, Kandy", "+94112000100", now));
            LOG.info("Dev seed: added Pulse Studio (Kandy)");
        }
    }

    /** The REGISTER row of the status history, as registering through the API writes it. */
    private void registered(Tenant tenant, Instant now) {
        try (TenantContext.Scope scope = TenantContext.enter(tenant.getId())) {
            history.save(TenantStatusHistory.registered(tenant.getStatus(), null, now));
        }
    }

    private Branch branch(UUID id, UUID tenantId, String name, String code, String address,
            String phone, Instant now) {
        return new Branch(id, tenantId, name, code, address, phone, null, zone.getId(), now);
    }

    private static UUID uuid(String suffix) {
        return UUID.fromString("00000000-0000-0000-0000-0000000000" + suffix);
    }
}
