package com.gymflow.app.shared.config;

import com.gymflow.app.core.auth.JwtService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.auth.UserDetailsServiceImpl;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    private final JwtService jwtService;
    private final UserDetailsServiceImpl userDetailsService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        if (StompCommand.CONNECT.equals(accessor.getCommand())) {
            authenticateConnect(accessor);
        } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            authorizeSubscribe(accessor);
        }

        return message;
    }

    private void authenticateConnect(StompHeaderAccessor accessor) {
        if (accessor.getUser() instanceof Authentication auth && auth.getPrincipal() instanceof StaffUserDetails) {
            return;
        }

        String authHeader = accessor.getFirstNativeHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            throw new AccessDeniedException("Token JWT mancante per connessione WebSocket");
        }

        String token = authHeader.substring(7).trim();
        try {
            if (jwtService.isRefreshToken(token) || jwtService.isPlatformToken(token)) {
                throw new AccessDeniedException("Token JWT WebSocket non valido");
            }
            String username = jwtService.extractUsername(token);
            UUID gymId = jwtService.extractGymId(token);
            StaffUserDetails userDetails = gymId != null
                ? userDetailsService.loadUserByEmailAndGymId(username, gymId)
                : (StaffUserDetails) userDetailsService.loadUserByUsername(username);
            if (!userDetails.isEnabled() || !jwtService.isAccessTokenValid(token, userDetails)) {
                throw new AccessDeniedException("Token JWT WebSocket non valido");
            }
            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                userDetails, null, userDetails.getAuthorities()
            );
            accessor.setUser(auth);
        } catch (AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            log.warn("WebSocket STOMP CONNECT authentication failed: {}", e.getMessage());
            throw new AccessDeniedException("Autenticazione WebSocket fallita");
        }
    }

    private void authorizeSubscribe(StompHeaderAccessor accessor) {
        Principal principal = accessor.getUser();
        if (!(principal instanceof Authentication auth) || !(auth.getPrincipal() instanceof StaffUserDetails details)) {
            throw new AccessDeniedException("Sessione WebSocket non autenticata");
        }
        if (!details.isEnabled()) {
            throw new AccessDeniedException("Tenant sospeso o disabilitato");
        }

        String destination = accessor.getDestination();
        UUID gymId = details.getGymId();
        if (destination == null || !isAllowedDestination(destination, gymId)) {
            log.warn("Blocked unauthorized STOMP SUBSCRIBE to {} by gym {}", destination, gymId);
            throw new AccessDeniedException("Sottoscrizione topic non autorizzata");
        }
    }

    private boolean isAllowedDestination(String destination, UUID gymId) {
        String suffix = "/" + gymId;
        return destination.equals("/topic/realtime" + suffix)
            || destination.equals("/topic/accesses" + suffix)
            || destination.equals("/topic/nfc/unknown-tag" + suffix);
    }
}
