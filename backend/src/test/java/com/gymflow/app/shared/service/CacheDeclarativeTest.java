package com.gymflow.app.shared.service;

import com.gymflow.app.subscriptions.service.SubscriptionTypeService;
import com.gymflow.app.members.service.FiscalCodeService;
import com.gymflow.app.core.gym.GymSettingsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeResponse;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionTypeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.concurrent.ConcurrentMapCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@SpringJUnitConfig(CacheDeclarativeTest.TestConfig.class)
class CacheDeclarativeTest {

    @Configuration
    @EnableCaching
    static class TestConfig {
        @Bean
        public CacheManager cacheManager() {
            return new ConcurrentMapCacheManager(
                "subscriptionTypes", "subscriptionType", "provinces",
                "municipalities", "municipalitiesByCode", "fiscalCodes",
                "gymSettings", "emailTemplates", "expirationTemplates"
            );
        }

        @Bean
        public SubscriptionTypeRepository subscriptionTypeRepository() {
            return mock(SubscriptionTypeRepository.class);
        }

        @Bean
        public GymRepository gymRepository() {
            return mock(GymRepository.class);
        }

        @Bean
        public CourseRepository courseRepository() {
            return mock(CourseRepository.class);
        }

        @Bean
        public RealtimeEventService realtimeEventService() {
            return mock(RealtimeEventService.class);
        }

        @Bean
        public SubscriptionTypeService subscriptionTypeService(
            SubscriptionTypeRepository subscriptionTypeRepository,
            GymRepository gymRepository,
            CourseRepository courseRepository,
            RealtimeEventService realtimeEventService
        ) {
            return new SubscriptionTypeService(subscriptionTypeRepository, gymRepository, courseRepository, realtimeEventService);
        }

        @Bean
        public GymSettingsService gymSettingsService(
            GymRepository gymRepository,
            RealtimeEventService realtimeEventService
        ) {
            return new GymSettingsService(gymRepository, realtimeEventService);
        }

        @Bean
        public MunicipalityRegistry municipalityRegistry() {
            return new MunicipalityRegistry(new ObjectMapper());
        }

        @Bean
        public FiscalCodeService fiscalCodeService(MunicipalityRegistry municipalityRegistry) {
            return new FiscalCodeService(municipalityRegistry);
        }
    }

    @Autowired
    private SubscriptionTypeService subscriptionTypeService;

    @Autowired
    private GymSettingsService gymSettingsService;

    @Autowired
    private FiscalCodeService fiscalCodeService;

    @Autowired
    private MunicipalityRegistry municipalityRegistry;

    @Autowired
    private CacheManager cacheManager;

    @Autowired
    private SubscriptionTypeRepository subscriptionTypeRepository;

    @Autowired
    private GymRepository gymRepository;

    private UUID gymId;
    private UUID subTypeId;
    private SubscriptionType sampleType;

    @BeforeEach
    void setUp() {
        // Reset mocks between test runs
        reset(subscriptionTypeRepository, gymRepository);

        // Clear all caches before each test
        for (String name : cacheManager.getCacheNames()) {
            var cache = cacheManager.getCache(name);
            if (cache != null) {
                cache.clear();
            }
        }

        gymId = UUID.randomUUID();
        subTypeId = UUID.randomUUID();

        Gym gym = new Gym();
        gym.setId(gymId);
        gym.setName("GymFlow Gym");
        gym.setSettings(new java.util.HashMap<>(Map.of(
            "emailTemplates", List.of(Map.of("id", "tmpl-1", "name", "Test Tmpl")),
            "expirationTemplates", List.of(Map.of("id", "client-welcome", "name", "Welcome"))
        )));

        sampleType = new SubscriptionType();
        sampleType.setId(subTypeId);
        sampleType.setName("Open Mensile");
        sampleType.setType(SubscriptionTypeEnum.ABBONAMENTO);
        sampleType.setBasePrice(BigDecimal.valueOf(50));
        sampleType.setGym(gym);
        sampleType.setActive(true);

        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(gymRepository.save(any(Gym.class))).thenAnswer(invocation -> invocation.getArgument(0));

        when(subscriptionTypeRepository.findByGymIdAndActiveTrueOrderByNameAsc(gymId))
            .thenReturn(List.of(sampleType));
        when(subscriptionTypeRepository.findByIdAndGymId(subTypeId, gymId))
            .thenReturn(Optional.of(sampleType));
        when(subscriptionTypeRepository.save(any(SubscriptionType.class)))
            .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void testSubscriptionTypeListCachingAndEviction() {
        // First call should hit repository
        List<SubscriptionTypeResponse> list1 = subscriptionTypeService.list(gymId, null);
        assertNotNull(list1);
        assertEquals(1, list1.size());
        verify(subscriptionTypeRepository, times(1)).findByGymIdAndActiveTrueOrderByNameAsc(gymId);

        // Second call should hit the cache (repository NOT invoked again)
        List<SubscriptionTypeResponse> list2 = subscriptionTypeService.list(gymId, null);
        assertNotNull(list2);
        assertEquals(1, list2.size());
        verify(subscriptionTypeRepository, times(1)).findByGymIdAndActiveTrueOrderByNameAsc(gymId);

        // Cache eviction: create a new subscription type
        SubscriptionTypeRequest request = new SubscriptionTypeRequest(
            "Annuale",
            SubscriptionTypeEnum.ABBONAMENTO,
            BigDecimal.valueOf(500),
            365,
            null,
            null,
            "Desc",
            "#ffffff",
            true,
            null
        );
        subscriptionTypeService.create(gymId, request);

        // After eviction, next call should query repository again
        subscriptionTypeService.list(gymId, null);
        verify(subscriptionTypeRepository, times(2)).findByGymIdAndActiveTrueOrderByNameAsc(gymId);
    }

    @Test
    void testGymSettingsAndTemplatesCachingAndEviction() {
        // First call hits gymRepository
        Map<String, Object> settings1 = gymSettingsService.getSettings(gymId);
        assertNotNull(settings1);
        verify(gymRepository, times(1)).findById(gymId);

        // Second call should come from cache
        Map<String, Object> settings2 = gymSettingsService.getSettings(gymId);
        assertNotNull(settings2);
        verify(gymRepository, times(1)).findById(gymId);

        // Email templates cache
        List<Map<String, Object>> tmpls1 = gymSettingsService.getEmailTemplates(gymId);
        assertNotNull(tmpls1);
        int currentGymRepoCalls = mockingDetails(gymRepository).getInvocations().size();

        List<Map<String, Object>> tmpls2 = gymSettingsService.getEmailTemplates(gymId);
        assertNotNull(tmpls2);
        assertEquals(currentGymRepoCalls, mockingDetails(gymRepository).getInvocations().size());

        // Update email templates evicts cache
        gymSettingsService.updateEmailTemplates(gymId, List.of(Map.of("id", "new-1", "name", "New")));
        // Now getEmailTemplates should query gymRepository again
        gymSettingsService.getEmailTemplates(gymId);
        assertTrue(mockingDetails(gymRepository).getInvocations().size() > currentGymRepoCalls);
    }

    @Test
    void testMunicipalityAndFiscalCodeCaching() {
        // Provinces list caching
        var prov1 = municipalityRegistry.listProvinces();
        var prov2 = municipalityRegistry.listProvinces();
        assertNotNull(prov1);
        assertSame(prov1, prov2);

        // Cadastral code lookup caching
        var code1 = municipalityRegistry.resolveCadastralCode("Roma");
        assertTrue(code1.isPresent());
        assertEquals("H501", code1.get());

        // Fiscal code calculation caching
        Optional<String> cf1 = fiscalCodeService.generate(
            "Mario", "Rossi", LocalDate.of(1990, 5, 15), "M", "Roma", "RM"
        );
        assertTrue(cf1.isPresent());

        Optional<String> cf2 = fiscalCodeService.generate(
            "Mario", "Rossi", LocalDate.of(1990, 5, 15), "M", "Roma", "RM"
        );
        assertTrue(cf2.isPresent());
        assertEquals(cf1.get(), cf2.get());
    }

    @Test
    void testSubscriptionTypeCacheIsIsolatedAcrossTenants() {
        UUID otherGymId = UUID.randomUUID();
        Gym otherGym = new Gym();
        otherGym.setId(otherGymId);
        otherGym.setName("Other Gym");
        when(gymRepository.findById(otherGymId)).thenReturn(Optional.of(otherGym));

        // Populate cache for gymId
        subscriptionTypeService.list(gymId, null);
        subscriptionTypeService.getById(subTypeId, gymId);
        verify(subscriptionTypeRepository, times(1)).findByGymIdAndActiveTrueOrderByNameAsc(gymId);
        verify(subscriptionTypeRepository, times(1)).findByIdAndGymId(subTypeId, gymId);

        // Mutate otherGymId -> must NOT evict gymId cache
        SubscriptionTypeRequest req = new SubscriptionTypeRequest(
            "Mensile B", SubscriptionTypeEnum.ABBONAMENTO, BigDecimal.valueOf(60),
            30, null, null, "Desc", "#000000", true, null
        );
        subscriptionTypeService.create(otherGymId, req);

        // gymId cache should still be warm
        subscriptionTypeService.list(gymId, null);
        subscriptionTypeService.getById(subTypeId, gymId);
        verify(subscriptionTypeRepository, times(1)).findByGymIdAndActiveTrueOrderByNameAsc(gymId);
        verify(subscriptionTypeRepository, times(1)).findByIdAndGymId(subTypeId, gymId);
    }
}
