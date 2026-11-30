package com.gymflow.app.access.entity;

public enum DenialReason {
    TAG_UNKNOWN,
    NO_USER,
    USER_INACTIVE,
    NO_ACTIVE_SUBSCRIPTION,
    NO_ACTIVE_INSURANCE,
    CERT_EXPIRED,
    CERT_MISSING,
    PACKAGE_ENTRIES_EXHAUSTED
}
