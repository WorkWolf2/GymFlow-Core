export type SubscriptionCategory = 'ABBONAMENTO' | 'ASSICURAZIONE' | 'PACCHETTO';

export interface SubscriptionType {
  id: string;
  name: string;
  type: SubscriptionCategory;
  defaultPrice: number;
  validityDays: number | null;
  forcedExpiry: string | null;
  totalEntries: number | null;
  description: string | null;
  color: string | null;
  active: boolean;
  courseId: string | null;
  courseName: string | null;
  courseColor?: string | null;
}

export interface SubscriptionTypeRequest {
  name: string;
  type: SubscriptionCategory;
  defaultPrice: number;
  validityDays?: number | null;
  forcedExpiry?: string | null;
  totalEntries?: number | null;
  description?: string | null;
  color?: string | null;
  active?: boolean;
  courseId?: string | null;
}

export interface UnpaidSubscriptionItem {
  subscriptionId: string;
  userId: string;
  userFullName: string;
  subscriptionName: string;
  price: number;
  startDate: string;
  endDate: string;
}
