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

export interface ReservationCreateRequest {
  userId: string;
  reservationDate: string;
  timeSlot: string;
  notes?: string;
}

export interface ClientSearchHit {
  id: string;
  clientCode: number | null;
  firstName: string;
  lastName: string;
  phone: string | null;
}

export const bookingsApi = {
  getWeek: (startDate?: string) =>
    httpClient.get<WeekReservations>(
      startDate ? `/api/reservations/week?startDate=${startDate}` : '/api/reservations/week',
    ),
  getSlot: (date: string, timeSlot: string) =>
    httpClient.get<ReservationItem[]>(
      `/api/reservations/slot?date=${encodeURIComponent(date)}&timeSlot=${encodeURIComponent(timeSlot)}`,
    ),
  createReservation: (payload: ReservationCreateRequest) =>
    httpClient.post<ReservationItem>('/api/reservations', payload),
  deleteReservation: (id: string) => httpClient.del<void>(`/api/reservations/${id}`),
  searchClients: (search: string, size = 8) =>
    httpClient.get<{ content: ClientSearchHit[] }>(
      `/api/users?search=${encodeURIComponent(search)}&size=${size}`,
    ),

  // Public
  getPublicGym: (slug?: string, gymId?: string) => {
    const q = new URLSearchParams();
    if (slug) q.set('slug', slug);
    if (gymId) q.set('gymId', gymId);
    const qs = q.toString();
    return httpClient.get<PublicGymInfo>(
      `/api/public/reservations/gym${qs ? `?${qs}` : ''}`,
    );
  },
  getPublicAvailability: (date: string, slug?: string, gymId?: string) => {
    const q = new URLSearchParams({ date });
    if (slug) q.set('slug', slug);
    if (gymId) q.set('gymId', gymId);
    return httpClient.get<PublicSlotAvailability>(
      `/api/public/reservations/availability?${q.toString()}`,
    );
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
