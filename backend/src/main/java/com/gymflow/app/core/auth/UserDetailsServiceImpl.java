package com.gymflow.app.core.auth;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffGymMembership;
import com.gymflow.app.core.staff.StaffGymMembershipRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserDetailsServiceImpl implements UserDetailsService {

    private final StaffUserRepository staffUserRepository;

    @Autowired(required = false)
    private StaffGymMembershipRepository membershipRepository;

    @Autowired(required = false)
    private TenantLicenseValidator tenantLicenseValidator;

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        return loadUserByEmailAndGymId(email, null);
    }

    @Transactional(readOnly = true)
    public StaffUserDetails loadUserByEmailAndGymId(String email, UUID gymId) throws UsernameNotFoundException {
        String normalized = email != null ? email.trim() : "";
        StaffUser staffUser = staffUserRepository.findByEmailIgnoreCaseAndActiveTrue(normalized)
            .orElseThrow(() -> new UsernameNotFoundException("User not found: " + email));

        Gym targetGym = staffUser.getGym();
        Role targetRole = staffUser.getRole();

        if (gymId != null && membershipRepository != null) {
            StaffGymMembership membership = membershipRepository
                .findByStaffUser_EmailIgnoreCaseAndGym_IdAndActiveTrue(normalized, gymId)
                .orElse(null);
            if (membership != null) {
                targetGym = membership.getGym();
                targetRole = membership.getRole();
            } else if (!targetGym.getId().equals(gymId)) {
                throw new UsernameNotFoundException("Membership not found for gym: " + gymId);
            }
        }

        boolean licenseValid = tenantLicenseValidator == null || tenantLicenseValidator.isGymAndLicenseActive(targetGym);
        return new StaffUserDetails(staffUser, targetGym, targetRole, licenseValid);
    }
}
