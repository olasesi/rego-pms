export interface ApiEnvelope<T = unknown> {
  success: boolean;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  message?: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    message: string;
    code: string;
    details?: unknown;
  };
}

export interface UserProfile {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  orgId: number | null;
  status: string;
  title?: string | null;
  avatarUrl?: string | null;
  locale?: string;
  timezone?: string;
  departmentId?: number | null;
  managerId?: number | null;
  department?: { id: number; name: string } | null;
  manager?: { id: number; firstName: string; lastName: string; email: string } | null;
  roles?: string[];
  permissions?: string[];
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: UserProfile;
}

/** Common shape returned by every list endpoint. */
export interface ListRow {
  id: number;
  [key: string]: unknown;
}

export interface GoalKeyResult {
  id: number;
  goalId?: number;
  title: string;
  description?: string | null;
  initialValue: number;
  currentValue: number;
  targetValue: number;
  unit?: string | null;
  weight?: number;
  status: string;
}

export interface GoalCheckIn {
  id: number;
  goalId: number;
  userId: number;
  progress?: number | null;
  confidence?: number | null;
  note?: string | null;
  blockers?: string | null;
  createdAt?: string;
  user?: { id: number; firstName: string; lastName: string };
}

export interface Goal {
  id: number;
  title: string;
  description?: string | null;
  parentId?: number | null;
  ownerId?: number | null;
  alignmentType: string;
  status: string;
  priority: string;
  startDate?: string | null;
  endDate?: string | null;
  progress: number;
  createdAt?: string;
  owner?: { id: number; firstName: string; lastName: string; email: string } | null;
  parent?: { id: number; title: string } | null;
  children?: Goal[];
  keyResults?: GoalKeyResult[];
  checkIns?: GoalCheckIn[];
}

export interface ReportSummary {
  headcount?: number;
  activeGoals?: number;
  reviewsInProgress?: number;
  averageRating?: number | null;
  [key: string]: unknown;
}

export interface NotificationRow {
  id: number;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  readAt?: string | null;
  createdAt: string;
}
