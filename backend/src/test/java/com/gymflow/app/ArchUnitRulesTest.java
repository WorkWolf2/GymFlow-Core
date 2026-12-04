package com.gymflow.app;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import jakarta.persistence.Entity;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

/**
 * Baseline architectural rules enforcing GymFlow-Core modular boundaries.
 */
@AnalyzeClasses(packages = "com.gymflow.app", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchUnitRulesTest {

    @ArchTest
    static final ArchRule entities_should_not_depend_on_services_or_dtos =
        noClasses()
            .that().areAnnotatedWith(Entity.class)
            .should().dependOnClassesThat().resideInAnyPackage("com.gymflow.app..service..", "com.gymflow.app..dto..");

    @ArchTest
    static final ArchRule shared_should_not_depend_on_business_domains =
        noClasses()
            .that().resideInAPackage("com.gymflow.app.shared..")
            .should().dependOnClassesThat().resideInAnyPackage(
                "com.gymflow.app.bookings..",
                "com.gymflow.app.communications..",
                "com.gymflow.app.members..",
                "com.gymflow.app.payments..",
                "com.gymflow.app.reports..",
                "com.gymflow.app.subscriptions.."
            );

    @ArchTest
    static final ArchRule repositories_should_not_depend_on_controllers_or_services =
        noClasses()
            .that().resideInAPackage("com.gymflow.app..repository..")
            .should().dependOnClassesThat().resideInAnyPackage("com.gymflow.app..controller..", "com.gymflow.app..service..");
}
