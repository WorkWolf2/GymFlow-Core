export interface DashboardSummary {
  activeUsers: number;
  accessesToday: number;
  deniedToday: number;
  expiringSubscriptions: number;
  expiringCerts: number;
  todayRevenue: number;
  todayExpenses: number;
  unpaidSubscriptions: number;
}

export interface ExpiringItem {
  userId: string;
  userFullName: string;
  expiryDate: string;
  subscriptionName: string | null;
}

export interface UnpaidSubscription {
  subscriptionId: string;
  userId: string;
  userFullName: string;
  subscriptionName: string;
  price: number;
  startDate: string;
  endDate: string;
}

export interface MonthlyTrendPoint {
  month: string;
  revenue: number;
  expenses: number;
  profit: number;
}

export interface DashboardInsight {
  type?: string;
  severity?: string;
  title?: string;
  message: string;
}

export interface DashboardAnalytics {
  economics: {
    revenue: number;
    expenses: number;
    profit: number;
    previousMonthRevenue: number;
    revenueGrowthPercent: number;
  };
  customers: {
    active: number;
    inactive: number;
    newMembers: number;
    renewals: number;
    lostMembers: number;
  };
  attendance: {
    peakHour: string | null;
    busiestDay: string | null;
    averageVisitsPerMemberPerWeek: number;
    visitsThisWeek: number;
    weeklyChangePercent: number;
  };
  payments: {
    amountByMethod: Record<string, number>;
    percentageByMethod: Record<string, number>;
  };
  forecast: {
    subscriptionsExpiringIn7Days: number;
    renewalValueAtRisk: number;
    expectedRevenueNextMonth: number;
  };
  monthlyTrend: MonthlyTrendPoint[];
  insights: DashboardInsight[];
}

export interface AccessLogItem {
  id: string;
  userId: string | null;
  clientCode: number | null;
  userFullName: string;
  nfcTagUid: string | null;
  deviceId: string | null;
  accessTime: string;
  granted: boolean;
  denialReason: string | null;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}
