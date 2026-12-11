import { httpClient } from '@core/api/httpClient';

export interface ReservationItem {
  id: string;
  userId: string | null;
  clientCode: number | null;
  userFullName: string;
  userPhone: string | null;
  userEmail: string | null;
  isGuest: boolean;
  reservationDate: string;
  timeSlot: string;
  notes: string | null;
}

export interface WeekReservations {
  startDate: string;
  endDate: string;
  totalReservations: number;
  slots: Record<string, ReservationItem[]>;
  counts: Record<string, number>;
}

export interface PublicGymInfo {
  id: string | null;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  bookingAccentColor: string | null;
  gdprDpoEmail: string | null;
  gdprTermsText: string | null;
  gdprPrivacyPolicy: string | null;
  publicBookingEnabled: boolean;
}

export interface PublicSlotAvailability {
  date: string;
  totalReservations: number;
  slots: Array<{
    timeSlot: string;
    timeSlotLabel: string;
    count: number;
    status: string;
    statusLabel: string;
    isPast: boolean;
  }>;
}

export const bookingsApi = {
  getWeek: (startDate?: string) =>
    httpClient.get<WeekReservations>(
      startDate ? `/api/reservations/week?startDate=${startDate}` : '/api/reservations/week',
    ),
  deleteReservation: (id: string) => httpClient.del<void>(`/api/reservations/${id}`),

  // Public
  getPublicGym: (slug?: string) =>
    httpClient.get<PublicGymInfo>(
      slug ? `/api/public/reservations/gym?slug=${encodeURIComponent(slug)}` : '/api/public/reservations/gym',
    ),
  getPublicAvailability: (date: string, slug?: string) => {
    const q = new URLSearchParams({ date });
    if (slug) q.set('slug', slug);
    return httpClient.get<PublicSlotAvailability>(`/api/public/reservations/availability?${q.toString()}`);
  },
  createPublicReservation: (
    payload: {
      gymId?: string | null;
      fullName: string;
      phone: string;
      email?: string;
      reservationDate: string;
      timeSlot: string;
      notes?: string;
    },
    slug?: string,
  ) =>
    httpClient.post<ReservationItem>(
      slug ? `/api/public/reservations?slug=${encodeURIComponent(slug)}` : '/api/public/reservations',
      payload,
    ),
};
