package com.fitora;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;

import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.Dependency;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;

import jakarta.persistence.Entity;

/** Module boundaries and tenant scoping from docs/contracts.md, checked on every build. */
@AnalyzeClasses(packages = "com.fitora", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

    /**
     * Platform-wide entities (tables tenants, subscription_plans, platform_users) that are not
     * tenant-scoped, by simple class name. A new platform table must be added here.
     */
    private static final Set<String> PLATFORM_ENTITIES =
            Set.of("Tenant", "SubscriptionPlan", "PlatformUser");

    // Not compiled against: TenantScopedEntity arrives with F4.
    private static final String TENANT_SCOPED_ENTITY =
            "com.fitora.common.domain.TenantScopedEntity";

    private static final Pattern MODULE = Pattern.compile("^com\\.fitora\\.([^.]+)(\\..*)?$");
    private static final Pattern MODULE_INTERNALS =
            Pattern.compile("^com\\.fitora\\.([^.]+)\\.(repository|service)(\\..*)?$");

    @ArchTest
    static final ArchRule modulesUseOnlyApiAndEventsOfOtherModules = classes()
            .that().resideInAPackage("com.fitora.*..")
            .should(notUseRepositoryOrServiceOfAnotherModule())
            .allowEmptyShould(true)
            .because("a module may use another module only through its api package or events");

    @ArchTest
    static final ArchRule entitiesAreTenantScoped = classes()
            .that().areAnnotatedWith(Entity.class)
            .and(DescribedPredicate.describe("are not platform entities " + PLATFORM_ENTITIES,
                    (JavaClass c) -> !PLATFORM_ENTITIES.contains(c.getSimpleName())))
            .should().beAssignableTo(TENANT_SCOPED_ENTITY)
            .allowEmptyShould(true)
            .because("every tenant table must carry tenant_id via TenantScopedEntity");

    private static ArchCondition<JavaClass> notUseRepositoryOrServiceOfAnotherModule() {
        return new ArchCondition<>("not use another module's repository or service") {
            @Override
            public void check(JavaClass origin, ConditionEvents events) {
                String originModule = moduleOf(origin.getPackageName());
                for (Dependency dependency : origin.getDirectDependenciesFromSelf()) {
                    JavaClass target = dependency.getTargetClass().getBaseComponentType();
                    Matcher internals = MODULE_INTERNALS.matcher(target.getPackageName());
                    if (internals.matches() && !internals.group(1).equals(originModule)) {
                        events.add(SimpleConditionEvent.violated(
                                dependency, dependency.getDescription()));
                    }
                }
            }
        };
    }

    private static String moduleOf(String packageName) {
        Matcher matcher = MODULE.matcher(packageName);
        return matcher.matches() ? matcher.group(1) : null;
    }
}
