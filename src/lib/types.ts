export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  phone: string;
  memberId: string;
  photoDataUrl: string;
  isAdmin?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminMemberSummary {
  userId: string;
  name: string;
  email: string;
  phone: string;
  memberId: string;
  photoDataUrl: string;
  createdAt?: string;
  bookingCount: number;
  approvedCount?: number;
  pendingCount?: number;
  totalSpent?: number;
}

export interface AdminSlotDetail {
  slotKey: string;
  date: string;
  court: number;
  hour: number;
  status: 'pending' | 'approved';
  bookingId: string;
  userName: string;
  memberId: string;
  amount: number;
}

export interface AdminAuthStatus {
  adminEmail: string;
  passwordConfigured: boolean;
  referencePhotoUrl: string;
}

export interface AdminSessionProfile {
  email: string;
  role: 'admin';
  name: string;
}

export type BookingType = 'court' | 'personal' | 'membership';
export type BookingStatus = 'pending' | 'approved' | 'rejected';
export type PaymentMethod = 'UPI' | 'Cash';

export interface BookingRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  memberId: string;
  userPhotoDataUrl?: string;
  type: BookingType;
  title: string;
  summary: string;
  date?: string;
  court?: number;
  slotKeys: string[];
  category?: string;
  preferredTime?: string;
  amount: number;
  baseAmount: number;
  discountPercent: number;
  discountLabel?: string;
  paymentMethod: PaymentMethod;
  utr?: string;
  associationId?: string;
  level?: string;
  status: BookingStatus;
  receiptNumber?: string;
  adminNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TakenSlotRecord {
  slotKey: string;
  date: string;
  court: number;
  hour: number;
  status: 'pending' | 'approved';
}

export type ReviewVoteValue = 'like' | 'dislike';

export interface ReviewRecord {
  id: string;
  userId: string;
  name: string;
  rating: number;
  text: string;
  createdAt?: string;
  likesCount?: number;
  dislikesCount?: number;
  myVote?: ReviewVoteValue | null;
}

export interface PendingJob {
  type: BookingType;
  title: string;
  summary: string;
  date?: string;
  court?: number;
  slotKeys: string[];
  slotHours?: number[];
  category?: string;
  preferredTime?: string;
  amount: number;
  baseAmount: number;
  discountPercent: number;
  discountLabel?: string;
  needId: boolean;
}

export interface EmailDispatchResult {
  sent: boolean;
  reason?: string;
  adminEmail: string;
  approvalUrl: string;
  mailtoUrl: string;
}
