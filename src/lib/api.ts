import {
  AdminAuthStatus,
  AdminMemberSummary,
  AdminSessionProfile,
  AdminSlotDetail,
  BookingRecord,
  EmailDispatchResult,
  PendingJob,
  ReviewRecord,
  TakenSlotRecord,
  UserProfile,
} from './types';

const TOKEN_STORAGE_KEY = 'fs_session_token';

// Admin session token is kept strictly in JS memory (never written to localStorage/sessionStorage)
let inMemoryAdminToken: string | null = null;

export function getAdminToken(): string | null {
  return inMemoryAdminToken;
}

export function setAdminToken(token: string | null) {
  inMemoryAdminToken = token;
}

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

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  useAdminToken = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (useAdminToken) {
    if (inMemoryAdminToken) {
      headers['X-Admin-Token'] = inMemoryAdminToken;
    }
  } else {
    const token = getSessionToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const method = (options.method || 'GET').toUpperCase();
  const isSafeRetry = method === 'GET' || method === 'HEAD';
  const maxAttempts = isSafeRetry ? 3 : 1;
  const retryStatuses = new Set([502, 503, 504, 505]);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(path, {
        ...options,
        headers,
      });

      if (!response.ok && isSafeRetry && retryStatuses.has(response.status) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }

      const data = (await response.json().catch(() => ({}))) as T & { error?: string };
      if (!response.ok) {
        throw new ApiError(data.error || `Request failed (${response.status})`, response.status);
      }
      return data;
    } catch (err) {
      lastError = err;
      if (err instanceof ApiError) throw err;
      if (!isSafeRetry || attempt >= maxAttempts) {
        throw new ApiError('Connection temporarily unavailable. Please try again in a moment.', 503);
      }
      await new Promise((r) => setTimeout(r, 900 * attempt));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new ApiError('Connection temporarily unavailable. Please try again.', 503);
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

  async getResetStatus(): Promise<{ emailResetEnabled: boolean }> {
    return apiRequest<{ emailResetEnabled: boolean }>('/api/auth/reset-status');
  },

  async requestPasswordReset(
    email: string
  ): Promise<{ ok: boolean; emailResetEnabled: boolean; message: string }> {
    return apiRequest('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPasswordWithCode(payload: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<{ ok: boolean; message: string }> {
    return apiRequest('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async resetPasswordWithIdentity(payload: {
    email: string;
    phone: string;
    memberId: string;
    newPassword: string;
  }): Promise<{ ok: boolean; message: string }> {
    return apiRequest('/api/auth/reset-password-verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // --- Dedicated Admin Portal endpoints ---
  async getAdminStatus(): Promise<AdminAuthStatus> {
    return apiRequest<AdminAuthStatus>('/api/admin/auth/status', {}, true);
  },

  async verifyAdminFace(payload: {
    livePhotoDataUrl: string;
    matchScore: number;
    brightness: number;
    variance: number;
  }): Promise<{ verified: boolean; faceVerificationToken: string; matchScore: number }> {
    return apiRequest('/api/admin/face-verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, true);
  },

  async setupAdminPassword(payload: {
    email: string;
    password: string;
    faceVerificationToken: string;
  }): Promise<{ token: string; admin: AdminSessionProfile }> {
    const res = await apiRequest<{ token: string; admin: AdminSessionProfile }>(
      '/api/admin/auth/setup',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
    setAdminToken(res.token);
    return res;
  },

  async adminLogin(payload: {
    email: string;
    password: string;
    faceVerificationToken: string;
  }): Promise<{ token: string; admin: AdminSessionProfile }> {
    const res = await apiRequest<{ token: string; admin: AdminSessionProfile }>(
      '/api/admin/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
    setAdminToken(res.token);
    return res;
  },

  async adminMe(): Promise<{ admin: AdminSessionProfile }> {
    return apiRequest('/api/admin/auth/me', {}, true);
  },

  async adminLogout(): Promise<void> {
    try {
      await apiRequest('/api/admin/auth/logout', { method: 'POST' }, true);
    } finally {
      setAdminToken(null);
    }
  },

  async getAdminMembers(): Promise<{ members: AdminMemberSummary[] }> {
    return apiRequest('/api/admin/members', {}, true);
  },

  async getAdminBookings(useAdminToken = false): Promise<{ bookings: BookingRecord[] }> {
    return apiRequest('/api/admin/bookings', {}, useAdminToken);
  },

  async getAdminSlots(date: string): Promise<{ slots: AdminSlotDetail[] }> {
    return apiRequest(`/api/admin/slots?date=${encodeURIComponent(date)}`, {}, true);
  },

  async bulkDecideBookings(payload: {
    ids: string[];
    decision: 'approve' | 'reject';
    note?: string;
  }): Promise<{ updatedCount: number; bookings: BookingRecord[] }> {
    return apiRequest(
      '/api/admin/bookings/bulk-decision',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
  },

  async deleteAdminReview(id: string): Promise<{ ok: boolean; id: string }> {
    return apiRequest(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
  },

  // --- Member & Booking endpoints ---
  async getSlots(date: string): Promise<{ slots: TakenSlotRecord[] }> {
    return apiRequest<{ slots: TakenSlotRecord[] }>(`/api/slots?date=${encodeURIComponent(date)}`);
  },

  async getPaymentConfig(): Promise<{
    razorpayEnabled: boolean;
    keyId?: string;
    gatewayName: string;
    webhookConfigured: boolean;
    screenshotVerifyEnabled: boolean;
    expectedUpiId: string;
    manualUtrEnabled: boolean;
  }> {
    return apiRequest('/api/payments/config');
  },

  async verifyReceiptScreenshot(payload: PendingJob & {
    level: string;
    associationId?: string;
    screenshotDataUrl: string;
  }): Promise<{
    verified: boolean;
    receiptToken?: string;
    checks?: Array<{ key: string; label: string; passed: boolean; detail: string }>;
    extracted?: {
      appDetected: string | null;
      amountFound: number | null;
      upiIdFound: string | null;
      utrFound: string | null;
      dateTimeFound: string | null;
      status: string;
    };
    error?: string;
  }> {
    const token = getSessionToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch('/api/payments/verify-receipt', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 422) {
      throw new ApiError(data.error || `Verification failed (${res.status})`, res.status);
    }
    return data;
  },

  async fetchReceiptProofUrl(bookingId: string, useAdminToken = true): Promise<string> {
    const headers: Record<string, string> = {};
    if (useAdminToken && inMemoryAdminToken) {
      headers['X-Admin-Token'] = inMemoryAdminToken;
    } else {
      const token = getSessionToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/receipt-proof`, {
      headers,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new ApiError(errData.error || 'No payment screenshot found for this booking.', res.status);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async createRazorpayOrder(payload: PendingJob & {
    associationId?: string;
    level: string;
  }): Promise<{
    orderId: string;
    orderRef: string;
    amount: number;
    currency: string;
    keyId: string;
    amountINR: number;
    baseAmount: number;
    discountPercent: number;
    discountLabel?: string;
  }> {
    return apiRequest('/api/payments/razorpay/order', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async verifyRazorpayPayment(payload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): Promise<{ booking: BookingRecord }> {
    return apiRequest('/api/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async checkUtr(utr: string): Promise<{ valid: boolean; duplicate: boolean; reason?: string }> {
    return apiRequest(`/api/payments/check-utr?utr=${encodeURIComponent(utr)}`);
  },

  async createBooking(payload: PendingJob & {
    paymentMethod: 'UPI' | 'Cash';
    receiptToken?: string;
    associationId?: string;
    level: string;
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

  async decideBooking(
    id: string,
    payload: { decision: 'approve' | 'reject'; token?: string; note?: string },
    useAdminToken = false
  ): Promise<{ booking: BookingRecord }> {
    return apiRequest(
      `/api/bookings/${encodeURIComponent(id)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      useAdminToken
    );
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

  async voteReview(
    reviewId: string,
    vote: 'like' | 'dislike'
  ): Promise<{
    reviewId: string;
    likesCount: number;
    dislikesCount: number;
    myVote: 'like' | 'dislike' | null;
  }> {
    return apiRequest(`/api/reviews/${encodeURIComponent(reviewId)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ vote }),
    });
  },

  async getAssistantStatus(): Promise<{ mode: 'ai' | 'lookup'; ttsEnabled?: boolean }> {
    return apiRequest('/api/assistant/status');
  },

  async askAssistant(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>
  ): Promise<{ reply: string; mode: 'ai' | 'lookup' }> {
    return apiRequest('/api/assistant/chat', {
      method: 'POST',
      body: JSON.stringify({ messages }),
    });
  },

  async speakAssistant(
    text: string,
    voice: 'Charon' | 'Fenrir' = 'Charon'
  ): Promise<{ audioBase64: string; mimeType: string; voice: 'Charon' | 'Fenrir' }> {
    return apiRequest('/api/assistant/speak', {
      method: 'POST',
      body: JSON.stringify({ text, voice }),
    });
  },

  async getWelcomeVoice(
    isSignup: boolean
  ): Promise<{ audioBase64: string; mimeType: string; text: string }> {
    return apiRequest('/api/assistant/welcome-voice', {
      method: 'POST',
      body: JSON.stringify({ isSignup }),
    });
  },
};
