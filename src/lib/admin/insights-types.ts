export interface AdminActivityBucket {
  bucket: '0' | '1-2' | '3-10' | '11+';
  label: string;
  users: number;
  pct: number;
}

export interface AdminCohortRow {
  weekStart: string;
  signups: number;
  activeWeek1: number;
  activeWeek2: number;
  week1Pct: number | null;
  week2Pct: number | null;
}

export interface AdminProviderStat {
  providerId: string;
  label: string;
  accounts: number;
  users: number;
  pct: number;
}

export interface AdminPlatformStat {
  platform: string;
  label: string;
  count: number;
  pct: number;
}

export interface AdminInsightsSnapshot {
  generatedAt: string;
  funnel: {
    totalUsers: number;
    sentAtLeastOne: number;
    sentActivationPct: number;
    receivedAtLeastOne: number;
    receivedPct: number;
    bidirectionalUsers: number;
    bidirectionalPct: number;
    medianHoursToFirstLetter: number | null;
    avgHoursToFirstLetter: number | null;
    totalGuestDesks: number;
    claimedGuestDesks: number;
    guestConversionPct: number;
    activeGuestDesks24h: number;
    activeGuestDesks7d: number;
    unclaimedActiveGuestDesks7d: number;
  };
  retention: {
    activeUsers24h: number;
    activeUsers7d: number;
    activeUsers30d: number;
    dauWauPct: number;
    dauMauPct: number;
    wauMauPct: number;
    dormant14d: number;
    dormant30d: number;
    activityBuckets: AdminActivityBucket[];
    cohorts: AdminCohortRow[];
    backlog: {
      totalUncollected: number;
      usersWithUncollected: number;
      totalUnreadInbox: number;
      usersWithUnreadInbox: number;
      totalUnreadNotif: number;
      usersWithUnreadNotif: number;
    };
  };
  devices: {
    providers: AdminProviderStat[];
    multiProviderUsers: number;
    usersWithoutAccountRow: number;
    activeSessionsTotal: number;
    activeSessionUsers: number;
    multiDeviceUsers: number;
    sessionPlatforms: AdminPlatformStat[];
    pushSubscriptionsTotal: number;
    pushUniqueUsers: number;
    pushReachOfTotalPct: number;
    pushReachOfMauPct: number;
    pushPlatforms: AdminPlatformStat[];
  };
}
