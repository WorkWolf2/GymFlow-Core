import { httpClient } from '@core/api/httpClient';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ChangePasswordPayload {
  newPassword: string;
}

export const authApi = {
  login: (payload: LoginPayload) => httpClient.post<unknown>('/api/auth/login', payload),
  changePassword: (payload: ChangePasswordPayload) =>
    httpClient.post<unknown>('/api/auth/change-password', payload),
  completeOnboarding: (termsAccepted: boolean, dpaVersion = '2026.1') =>
    httpClient.post<{ onboardingCompleted: boolean; status: string }>('/api/gym/onboarding/complete', {
      termsAccepted,
      dpaVersion,
    }),
};
