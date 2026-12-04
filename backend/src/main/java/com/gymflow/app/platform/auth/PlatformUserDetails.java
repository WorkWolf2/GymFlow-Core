package com.gymflow.app.platform.auth;

import com.gymflow.app.platform.entity.PlatformAdmin;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Set;
import java.util.UUID;

@Getter
public class PlatformUserDetails implements UserDetails {

    private final UUID adminId;
    private final String email;
    private final String fullName;
    private final String passwordHash;
    private final String roleName;
    private final boolean active;
    private final Set<GrantedAuthority> authorities;

    public PlatformUserDetails(PlatformAdmin admin) {
        this.adminId = admin.getId();
        this.email = admin.getEmail();
        this.fullName = admin.getFullName();
        this.passwordHash = admin.getPasswordHash();
        this.roleName = admin.getRole();
        this.active = admin.isActive();
        this.authorities = Set.of(new SimpleGrantedAuthority("ROLE_PLATFORM_ADMIN"));
    }

    @Override public String getUsername() { return email; }
    @Override public String getPassword() { return passwordHash; }
    @Override public Collection<? extends GrantedAuthority> getAuthorities() { return authorities; }
    @Override public boolean isAccountNonExpired() { return true; }
    @Override public boolean isAccountNonLocked() { return active; }
    @Override public boolean isCredentialsNonExpired() { return true; }
    @Override public boolean isEnabled() { return active; }
}
