package com.gymflow.app.payments.service;

import com.gymflow.app.members.entity.User;
import com.gymflow.app.payments.entity.Voucher;
import com.gymflow.app.payments.dto.VoucherRequest;
import com.gymflow.app.payments.dto.VoucherResponse;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.repository.VoucherRepository;
import com.gymflow.app.core.auth.StaffUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.UUID;

@Service @RequiredArgsConstructor
public class VoucherService {
    private final VoucherRepository voucherRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<VoucherResponse> list(UUID userId) {
        user(userId);
        return voucherRepository.findByUserIdOrderByCreatedAtDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional
    public VoucherResponse create(UUID userId, VoucherRequest request) {
        if (request.startDate() != null && request.endDate() != null && request.startDate().isAfter(request.endDate()))
            throw new BusinessException("La data iniziale non può superare la data finale");
        if (request.cost() != null && request.cost().signum() < 0)
            throw new BusinessException("Il costo non può essere negativo");
        Voucher voucher = Voucher.builder().user(user(userId)).name(clean(request.name())).code(clean(request.code()))
            .cost(request.cost()).startDate(request.startDate()).endDate(request.endDate()).build();
        return toResponse(voucherRepository.save(voucher));
    }

    @Transactional
    public void delete(UUID id) {
        Voucher voucher = voucherRepository.findByIdAndUserGymId(id, gymId())
            .orElseThrow(() -> new ResourceNotFoundException("Voucher non trovato"));
        voucherRepository.delete(voucher);
    }

    private User user(UUID id) {
        return userRepository.findByIdAndGymIdAndDeletedAtIsNull(id, gymId())
            .orElseThrow(() -> new ResourceNotFoundException("Cliente non trovato"));
    }
    private UUID gymId() {
        return ((StaffUserDetails) SecurityContextHolder.getContext().getAuthentication().getPrincipal()).getGymId();
    }
    private String clean(String value) { return value == null || value.isBlank() ? null : value.trim(); }
    private VoucherResponse toResponse(Voucher v) {
        return new VoucherResponse(v.getId(), v.getUser().getId(), v.getName(), v.getCode(), v.getCost(), v.getStartDate(), v.getEndDate());
    }
}
