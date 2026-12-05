package com.gymflow.app.core.auth;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Permission;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Getter
public class StaffUserDetails implements UserDetails {

    private final UUID userId;
    private final UUID gymId;
    private final String email;
    private final String passwordHash;
    private final String roleName;
    private final long tokenVersion;
    private final Set<GrantedAuthority> authorities;
    private final boolean active;
    private final boolean gymActive;
    private final boolean licenseValid;
    private final boolean mustChangePassword;

    public StaffUserDetails(StaffUser staffUser) {
        this(staffUser, staffUser.getGym(), staffUser.getRole(), true);
    }

    public StaffUserDetails(StaffUser staffUser, Gym gym, Role role, boolean licenseValid) {
        this.userId = staffUser.getId();
        this.gymId = gym.getId();
        this.email = staffUser.getEmail();
        this.passwordHash = staffUser.getPasswordHash();
        this.roleName = role.getName();
        this.tokenVersion = staffUser.getTokenVersion();
        this.active = staffUser.isActive();
        this.gymActive = gym.isActive()
            && !"SUSPENDED".equalsIgnoreCase(gym.getStatus())
            && !"ARCHIVED".equalsIgnoreCase(gym.getStatus());
        this.licenseValid = licenseValid;
        this.mustChangePassword = staffUser.isMustChangePassword();

        this.authorities = Stream.concat(
            Stream.of(new SimpleGrantedAuthority("ROLE_" + roleName)),
            role.getPermissions().stream().map(Permission::getName).map(SimpleGrantedAuthority::new)
        ).collect(Collectors.toSet());
    }

    @Override public String getUsername() { return email; }
    @Override public String getPassword() { return passwordHash; }
    @Override public Collection<? extends GrantedAuthority> getAuthorities() { return authorities; }
    @Override public boolean isAccountNonExpired() { return true; }
    @Override public boolean isAccountNonLocked() { return active; }
    @Override public boolean isCredentialsNonExpired() { return true; }
    @Override public boolean isEnabled() { return active && gymActive; }
}
