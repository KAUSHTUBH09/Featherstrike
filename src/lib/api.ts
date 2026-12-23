import { BookingRecord, EmailDispatchResult, PendingJob, ReviewRecord, TakenSlotRecord, UserProfile } from './types';

const TOKEN_STORAGE_KEY = 'fs_session_token';

export function getSessionToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getSessionToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export const api = {
  async register(payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    photoDataUrl: string;
  }): Promise<{ token: string; profile: UserProfile }> {
    const res = await apiRequest<{ token: string; profile: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setSessionToken(res.token);
    return res;
  },

  async login(payload: {
    email: string;
    password: string;
  }): Promise<{ token: string; profile: UserProfile }> {
    const res = await apiRequest<{ token: string; profile: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setSessionToken(res.token);
    return res;
  },

  async me(): Promise<{ profile: UserProfile }> {
    return apiRequest<{ profile: UserProfile }>('/api/auth/me');
  },

  async logout(): Promise<void> {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setSessionToken(null);
    }
  },

  async getSlots(date: string): Promise<{ slots: TakenSlotRecord[] }> {
    return apiRequest<{ slots: TakenSlotRecord[] }>(`/api/slots?date=${encodeURIComponent(date)}`);
  },

  async createBooking(payload: PendingJob & {
    paymentMethod: 'UPI' | 'Cash';
    utr?: string;
    associationId?: string;
    level?: string;
  }): Promise<{ booking: BookingRecord; emailResult: EmailDispatchResult }> {
    return apiRequest('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getMyBookings(): Promise<{ bookings: BookingRecord[] }> {
    return apiRequest('/api/bookings/mine');
  },

  async getBooking(id: string, token?: string): Promise<{ booking: BookingRecord }> {
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    return apiRequest(`/api/bookings/${encodeURIComponent(id)}${qs}`);
  },

  async getAdminBookings(): Promise<{ bookings: BookingRecord[] }> {
    return apiRequest('/api/admin/bookings');
  },

  async decideBooking(
    id: string,
    payload: { decision: 'approve' | 'reject'; token?: string; note?: string }
  ): Promise<{ booking: BookingRecord }> {
    return apiRequest(`/api/bookings/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getReviews(): Promise<{ reviews: ReviewRecord[] }> {
    return apiRequest('/api/reviews');
  },

  async postReview(payload: { rating: number; text: string }): Promise<{ review: ReviewRecord }> {
    return apiRequest('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
