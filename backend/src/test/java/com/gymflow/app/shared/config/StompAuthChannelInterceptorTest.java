package com.gymflow.app.shared.config;

import com.gymflow.app.core.auth.JwtService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.auth.UserDetailsServiceImpl;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StompAuthChannelInterceptorTest {

    @Mock private JwtService jwtService;
    @Mock private UserDetailsServiceImpl userDetailsService;
    @Mock private MessageChannel channel;

    @InjectMocks
    private StompAuthChannelInterceptor interceptor;

    private UUID gymId;
    private StaffUserDetails userDetails;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        Gym gym = Gym.builder().id(gymId).name("Gym A").build();
        Role role = Role.builder().name("ADMIN").permissions(Set.of()).build();
        StaffUser staffUser = StaffUser.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .email("admin@gyma.it")
            .passwordHash("hash")
            .role(role)
            .active(true)
            .build();
        userDetails = new StaffUserDetails(staffUser);
    }

    @Test
    void connect_rejectsMissingAuthorizationHeader() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        assertThrows(AccessDeniedException.class, () -> interceptor.preSend(msg, channel));
    }

    @Test
    void connect_authenticatesValidJwt() {
        when(jwtService.extractUsername("valid.jwt")).thenReturn("admin@gyma.it");
        when(userDetailsService.loadUserByUsername("admin@gyma.it")).thenReturn(userDetails);
        when(jwtService.isAccessTokenValid("valid.jwt", userDetails)).thenReturn(true);

        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setLeaveMutable(true);
        accessor.addNativeHeader("Authorization", "Bearer valid.jwt");
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        interceptor.preSend(msg, channel);

        assertNotNull(accessor.getUser());
    }

    @Test
    void subscribe_allowsOwnGymTopicAndBlocksOtherGymOrGlobalTopic() {
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
            userDetails, null, userDetails.getAuthorities()
        );

        StompHeaderAccessor own = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        own.setUser(auth);
        own.setDestination("/topic/realtime/" + gymId);
        assertDoesNotThrow(() -> interceptor.preSend(
            MessageBuilder.createMessage(new byte[0], own.getMessageHeaders()), channel
        ));

        StompHeaderAccessor other = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        other.setUser(auth);
        other.setDestination("/topic/realtime/" + UUID.randomUUID());
        assertThrows(AccessDeniedException.class, () -> interceptor.preSend(
            MessageBuilder.createMessage(new byte[0], other.getMessageHeaders()), channel
        ));

        StompHeaderAccessor global = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        global.setUser(auth);
        global.setDestination("/topic/realtime");
        assertThrows(AccessDeniedException.class, () -> interceptor.preSend(
            MessageBuilder.createMessage(new byte[0], global.getMessageHeaders()), channel
        ));
    }
}
