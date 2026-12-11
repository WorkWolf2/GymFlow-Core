import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { httpClient, ApiError } from '@core/api/httpClient';
import { realtimeClient } from '@core/ws/StompClient';
import type { UserSession } from './types';

interface AuthContextValue {
  user: UserSession | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  refreshSession: () => Promise<UserSession | null>;
  logout: () => Promise<void>;
  switchTenant: (gymId: string) => Promise<void>;
  hasPermission: (permission: string) => boolean;
  hasFeature: (featureKey: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const qc = useQueryClient();

  const refreshSession = useCallback(async (): Promise<UserSession | null> => {
    try {
      const me = await httpClient.get<UserSession>('/api/auth/me');
      setUser(me);
      return me;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        return null;
      }
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    httpClient.configure({
      onUnauthorized: () => {
        setUser(null);
        realtimeClient.disconnect();
      },
    });
    const path = window.location.pathname;
    if (path.startsWith('/prenota') || path.startsWith('/platform')) {
      setIsLoading(false);
      return;
    }
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (user) {
      realtimeClient.connect('/ws', user.gymId);
    } else {
      realtimeClient.disconnect();
    }
  }, [user]);

  const logout = useCallback(async () => {
    try {
      await httpClient.post('/api/auth/logout');
    } finally {
      realtimeClient.disconnect();
      qc.clear();
      setUser(null);
    }
  }, [qc]);

  const switchTenant = useCallback(
    async (gymId: string) => {
      await httpClient.post(`/api/auth/switch-gym/${gymId}`);
      qc.clear();
      await refreshSession();
    },
    [qc, refreshSession],
  );

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user) return false;
      if (user.permissions.includes('ROLE_ADMIN') || user.role === 'ADMIN') return true;
      return user.permissions.includes(permission);
    },
    [user],
  );

  const hasFeature = useCallback(
    (featureKey: string): boolean => {
      if (!user) return false;
      const val = user.planFeatures?.[featureKey];
      if (typeof val === 'boolean') return val;
      if (typeof val === 'number') return val > 0;
      if (typeof val === 'string') return val.toLowerCase() === 'true';
      return false;
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      refreshSession,
      logout,
      switchTenant,
      hasPermission,
      hasFeature,
    }),
    [user, isLoading, refreshSession, logout, switchTenant, hasPermission, hasFeature],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
