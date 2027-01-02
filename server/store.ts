import fs from 'fs';
import path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface StoredUser {
  userId: string;
  name: string;
  email: string;
  phone: string;
  memberId: string;
  photoDataUrl: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredBooking {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  memberId: string;
  userPhotoDataUrl: string;
  type: 'court' | 'personal' | 'membership';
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
  paymentMethod: 'UPI' | 'Cash';
  utr?: string;
  associationId?: string;
  level?: string;
  status: 'pending' | 'approved' | 'rejected';
  approvalToken: string;
  receiptNumber?: string;
  adminNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSlot {
  slotKey: string;
  date: string;
  court: number;
  hour: number;
  bookingId: string;
  userId: string;
  status: 'pending' | 'approved';
  createdAt: string;
}

export interface StoredReview {
  id: string;
  userId: string;
  name: string;
  rating: number;
  text: string;
  createdAt: string;
}

export type ReviewVoteValue = 'like' | 'dislike';

export interface StoredReviewVote {
  reviewId: string;
  userId: string;
  vote: ReviewVoteValue;
  updatedAt: string;
}

export interface ReviewVoteSummary {
  reviewId: string;
  likesCount: number;
  dislikesCount: number;
  myVote: ReviewVoteValue | null;
}

export interface StoredAdminConfig {
  id: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  updatedAt: string;
}

export interface StoredAdminSession {
  tokenHash: string;
  email: string;
  createdAt: string;
  expiresAt: string;
}

interface DatabaseShape {
  users: StoredUser[];
  sessions: StoredSession[];
  bookings: StoredBooking[];
  takenSlots: StoredSlot[];
  reviews: StoredReview[];
  reviewVotes: StoredReviewVote[];
  adminConfig?: StoredAdminConfig | null;
  adminSessions: StoredAdminSession[];
}

export interface SlotConflictError extends Error {
  code: 'SLOT_CONFLICT';
}

export function isSlotConflictError(err: unknown): err is SlotConflictError {
  return err instanceof Error && 'code' in err && (err as { code?: unknown }).code === 'SLOT_CONFLICT';
}

export interface AdminSchemaMissingError extends Error {
  code: 'ADMIN_SCHEMA_MISSING';
}

export function isAdminSchemaMissingError(err: unknown): err is AdminSchemaMissingError {
  return (
    err instanceof Error &&
    'code' in err &&
    (err as { code?: unknown }).code === 'ADMIN_SCHEMA_MISSING'
  );
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function makeAdminSchemaMissingError(tableName: string): AdminSchemaMissingError {
  const err = new Error(
    `Database table "${tableName}" has not been created yet. Run the latest supabase/schema.sql in Supabase SQL Editor, or set ADMIN_PORTAL_PASSWORD in Render Environment Variables.`
  ) as AdminSchemaMissingError;
  err.code = 'ADMIN_SCHEMA_MISSING';
  return err;
}

export interface ReviewVotesMigrationError extends Error {
  code: 'REVIEW_VOTES_MIGRATION_REQUIRED';
}

export function isReviewVotesMigrationError(err: unknown): err is ReviewVotesMigrationError {
  return (
    err instanceof Error &&
    'code' in err &&
    (err as { code?: unknown }).code === 'REVIEW_VOTES_MIGRATION_REQUIRED'
  );
}

function makeReviewVotesMigrationError(): ReviewVotesMigrationError {
  const err = new Error(
    'Review voting needs a one-time database update. Please run the updated supabase/schema.sql in Supabase SQL Editor to create the review_votes table.'
  ) as ReviewVotesMigrationError;
  err.code = 'REVIEW_VOTES_MIGRATION_REQUIRED';
  return err;
}

function makeSlotConflictError(): SlotConflictError {
  const err = new Error(
    'One of the selected court slots was just reserved by another player. Please pick another slot.'
  ) as SlotConflictError;
  err.code = 'SLOT_CONFLICT';
  return err;
}

export interface AcademyStore {
  mode: 'supabase' | 'local';
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(userId: string): Promise<StoredUser | null>;
  createUser(user: StoredUser): Promise<void>;
  updateUserPassword(
    userId: string,
    passwordSalt: string,
    passwordHash: string,
    updatedAt: string
  ): Promise<void>;
  createSession(session: StoredSession): Promise<void>;
  findValidSession(tokenHash: string, nowIso: string): Promise<StoredSession | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteSessionsByUser(userId: string): Promise<void>;
  listSlots(date?: string): Promise<StoredSlot[]>;
  listBookingsByUser(userId: string): Promise<StoredBooking[]>;
  listAllBookings(): Promise<StoredBooking[]>;
  findBookingById(bookingId: string): Promise<StoredBooking | null>;
  createBookingWithSlots(booking: StoredBooking, slots: StoredSlot[]): Promise<void>;
  applyBookingDecision(
    bookingId: string,
    updates: {
      status: 'approved' | 'rejected';
      receiptNumber?: string;
      adminNote?: string;
      approvedBy: string;
      approvedAt: string;
      updatedAt: string;
    }
  ): Promise<StoredBooking | null>;
  listReviews(): Promise<StoredReview[]>;
  findReviewById(reviewId: string): Promise<StoredReview | null>;
  createReview(review: StoredReview): Promise<void>;
  deleteReview(reviewId: string): Promise<boolean>;
  getReviewVoteSummaries(
    reviewIds: string[],
    viewerUserId?: string
  ): Promise<Record<string, ReviewVoteSummary>>;
  toggleReviewVote(
    reviewId: string,
    userId: string,
    vote: ReviewVoteValue
  ): Promise<ReviewVoteSummary>;
  listAllUsers(): Promise<StoredUser[]>;
  getAdminConfig(): Promise<StoredAdminConfig | null>;
  saveAdminConfig(config: StoredAdminConfig): Promise<void>;
  createAdminSession(session: StoredAdminSession): Promise<void>;
  findValidAdminSession(tokenHash: string, nowIso: string): Promise<StoredAdminSession | null>;
  deleteAdminSession(tokenHash: string): Promise<void>;
}

// --- Supabase row mappers ---
function userFromRow(r: Record<string, unknown>): StoredUser {
  return {
    userId: String(r.user_id),
    name: String(r.name),
    email: String(r.email),
    phone: String(r.phone),
    memberId: String(r.member_id),
    photoDataUrl: String(r.photo_data_url),
    passwordSalt: String(r.password_salt),
    passwordHash: String(r.password_hash),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function bookingFromRow(r: Record<string, unknown>): StoredBooking {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    userName: String(r.user_name),
    userEmail: String(r.user_email),
    userPhone: String(r.user_phone),
    memberId: String(r.member_id),
    userPhotoDataUrl: String(r.user_photo_data_url || ''),
    type: r.type as StoredBooking['type'],
    title: String(r.title),
    summary: String(r.summary),
    date: r.date ? String(r.date) : undefined,
    court: typeof r.court === 'number' ? r.court : undefined,
    slotKeys: Array.isArray(r.slot_keys) ? r.slot_keys.map(String) : [],
    slotHours: Array.isArray(r.slot_hours) ? r.slot_hours.map(Number) : [],
    category: r.category ? String(r.category) : undefined,
    preferredTime: r.preferred_time ? String(r.preferred_time) : undefined,
    amount: Number(r.amount),
    baseAmount: Number(r.base_amount),
    discountPercent: Number(r.discount_percent || 0),
    discountLabel: r.discount_label ? String(r.discount_label) : undefined,
    paymentMethod: r.payment_method as StoredBooking['paymentMethod'],
    utr: r.utr ? String(r.utr) : undefined,
    associationId: r.association_id ? String(r.association_id) : undefined,
    level: r.level ? String(r.level) : undefined,
    status: r.status as StoredBooking['status'],
    approvalToken: String(r.approval_token),
    receiptNumber: r.receipt_number ? String(r.receipt_number) : undefined,
    adminNote: r.admin_note ? String(r.admin_note) : undefined,
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    approvedAt: r.approved_at ? String(r.approved_at) : undefined,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function slotFromRow(r: Record<string, unknown>): StoredSlot {
  return {
    slotKey: String(r.slot_key),
    date: String(r.date),
    court: Number(r.court),
    hour: Number(r.hour),
    bookingId: String(r.booking_id),
    userId: String(r.user_id),
    status: r.status as StoredSlot['status'],
    createdAt: String(r.created_at),
  };
}

function reviewFromRow(r: Record<string, unknown>): StoredReview {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    rating: Number(r.rating),
    text: String(r.text),
    createdAt: String(r.created_at),
  };
}

function createSupabaseStore(supabaseUrl: string, serviceRoleKey: string): AcademyStore {
  const client: SupabaseClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  const fallbackAdminSessions = new Map<string, StoredAdminSession>();

  return {
    mode: 'supabase',

    async findUserByEmail(email) {
      const { data, error } = await client
        .from('users')
        .select('*')
        .eq('email', email.toLowerCase())
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? userFromRow(data as Record<string, unknown>) : null;
    },

    async findUserById(userId) {
      const { data, error } = await client
        .from('users')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? userFromRow(data as Record<string, unknown>) : null;
    },

    async createUser(user) {
      const { error } = await client.from('users').insert({
        user_id: user.userId,
        name: user.name,
        email: user.email.toLowerCase(),
        phone: user.phone,
        member_id: user.memberId,
        photo_data_url: user.photoDataUrl,
        password_salt: user.passwordSalt,
        password_hash: user.passwordHash,
        created_at: user.createdAt,
        updated_at: user.updatedAt,
      });
      if (error) throw new Error(error.message);
    },

    async updateUserPassword(userId, passwordSalt, passwordHash, updatedAt) {
      const { error } = await client
        .from('users')
        .update({
          password_salt: passwordSalt,
          password_hash: passwordHash,
          updated_at: updatedAt,
        })
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
    },

    async createSession(session) {
      // Opportunistically clean expired sessions
      await client.from('sessions').delete().lt('expires_at', session.createdAt);
      const { error } = await client.from('sessions').insert({
        token_hash: session.tokenHash,
        user_id: session.userId,
        created_at: session.createdAt,
        expires_at: session.expiresAt,
      });
      if (error) throw new Error(error.message);
    },

    async findValidSession(tokenHash, nowIso) {
      const { data, error } = await client
        .from('sessions')
        .select('*')
        .eq('token_hash', tokenHash)
        .gt('expires_at', nowIso)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        tokenHash: String(data.token_hash),
        userId: String(data.user_id),
        createdAt: String(data.created_at),
        expiresAt: String(data.expires_at),
      };
    },

    async deleteSession(tokenHash) {
      const { error } = await client.from('sessions').delete().eq('token_hash', tokenHash);
      if (error) throw new Error(error.message);
    },

    async deleteSessionsByUser(userId) {
      const { error } = await client.from('sessions').delete().eq('user_id', userId);
      if (error) throw new Error(error.message);
    },

    async listSlots(date) {
      let query = client
        .from('taken_slots')
        .select('*')
        .in('status', ['pending', 'approved']);
      if (date) query = query.eq('date', date);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((r) => slotFromRow(r as Record<string, unknown>));
    },

    async listBookingsByUser(userId) {
      const { data, error } = await client
        .from('bookings')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return (data || []).map((r) => bookingFromRow(r as Record<string, unknown>));
    },

    async listAllBookings() {
      const { data, error } = await client
        .from('bookings')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw new Error(error.message);
      return (data || []).map((r) => bookingFromRow(r as Record<string, unknown>));
    },

    async findBookingById(bookingId) {
      const { data, error } = await client
        .from('bookings')
        .select('*')
        .eq('id', bookingId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? bookingFromRow(data as Record<string, unknown>) : null;
    },

    async createBookingWithSlots(booking, slots) {
      const { error: bookingErr } = await client.from('bookings').insert({
        id: booking.id,
        user_id: booking.userId,
        user_name: booking.userName,
        user_email: booking.userEmail,
        user_phone: booking.userPhone,
        member_id: booking.memberId,
        user_photo_data_url: booking.userPhotoDataUrl,
        type: booking.type,
        title: booking.title,
        summary: booking.summary,
        date: booking.date ?? null,
        court: booking.court ?? null,
        slot_keys: booking.slotKeys,
        slot_hours: booking.slotHours || [],
        category: booking.category ?? null,
        preferred_time: booking.preferredTime ?? null,
        amount: booking.amount,
        base_amount: booking.baseAmount,
        discount_percent: booking.discountPercent,
        discount_label: booking.discountLabel ?? null,
        payment_method: booking.paymentMethod,
        utr: booking.utr ?? null,
        association_id: booking.associationId ?? null,
        level: booking.level ?? null,
        status: booking.status,
        approval_token: booking.approvalToken,
        receipt_number: booking.receiptNumber ?? null,
        admin_note: booking.adminNote ?? null,
        approved_by: booking.approvedBy ?? null,
        approved_at: booking.approvedAt ?? null,
        created_at: booking.createdAt,
        updated_at: booking.updatedAt,
      });
      if (bookingErr) throw new Error(bookingErr.message);

      if (slots.length > 0) {
        const { error: slotErr } = await client.from('taken_slots').insert(
          slots.map((s) => ({
            slot_key: s.slotKey,
            date: s.date,
            court: s.court,
            hour: s.hour,
            booking_id: s.bookingId,
            user_id: s.userId,
            status: s.status,
            created_at: s.createdAt,
          }))
        );
        if (slotErr) {
          // Roll back booking cleanly on unique slot collision or error
          await client.from('bookings').delete().eq('id', booking.id);
          if (slotErr.code === '23505') {
            throw makeSlotConflictError();
          }
          throw new Error(slotErr.message);
        }
      }
    },

    async applyBookingDecision(bookingId, updates) {
      const { data, error } = await client
        .from('bookings')
        .update({
          status: updates.status,
          receipt_number: updates.receiptNumber ?? null,
          admin_note: updates.adminNote ?? null,
          approved_by: updates.approvedBy,
          approved_at: updates.approvedAt,
          updated_at: updates.updatedAt,
        })
        .eq('id', bookingId)
        .eq('status', 'pending')
        .select('*')
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!data) return this.findBookingById(bookingId);

      if (updates.status === 'approved') {
        const { error: slotErr } = await client
          .from('taken_slots')
          .update({ status: 'approved' })
          .eq('booking_id', bookingId);
        if (slotErr) throw new Error(slotErr.message);
      } else {
        const { error: slotErr } = await client
          .from('taken_slots')
          .delete()
          .eq('booking_id', bookingId);
        if (slotErr) throw new Error(slotErr.message);
      }

      return bookingFromRow(data as Record<string, unknown>);
    },

    async listReviews() {
      const { data, error } = await client
        .from('reviews')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return (data || []).map((r) => reviewFromRow(r as Record<string, unknown>));
    },

    async findReviewById(reviewId) {
      const { data, error } = await client
        .from('reviews')
        .select('*')
        .eq('id', reviewId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? reviewFromRow(data as Record<string, unknown>) : null;
    },

    async createReview(review) {
      const { error } = await client.from('reviews').insert({
        id: review.id,
        user_id: review.userId,
        name: review.name,
        rating: review.rating,
        text: review.text,
        created_at: review.createdAt,
      });
      if (error) throw new Error(error.message);
    },

    async deleteReview(reviewId) {
      const { data, error } = await client
        .from('reviews')
        .delete()
        .eq('id', reviewId)
        .select('id');
      if (error) throw new Error(error.message);
      return Array.isArray(data) && data.length > 0;
    },

    async getReviewVoteSummaries(reviewIds, viewerUserId) {
      const summaries: Record<string, ReviewVoteSummary> = {};
      for (const id of reviewIds) {
        summaries[id] = { reviewId: id, likesCount: 0, dislikesCount: 0, myVote: null };
      }
      if (reviewIds.length === 0) return summaries;

      const { data, error } = await client
        .from('review_votes')
        .select('review_id, user_id, vote')
        .in('review_id', reviewIds);
      if (error) {
        if (isMissingTableError(error)) {
          return summaries;
        }
        throw new Error(error.message);
      }

      for (const row of data || []) {
        const rid = String((row as Record<string, unknown>).review_id);
        const uid = String((row as Record<string, unknown>).user_id);
        const v = String((row as Record<string, unknown>).vote);
        const summary = summaries[rid];
        if (!summary) continue;
        if (v === 'like') summary.likesCount += 1;
        else if (v === 'dislike') summary.dislikesCount += 1;
        if (viewerUserId && uid === viewerUserId && (v === 'like' || v === 'dislike')) {
          summary.myVote = v;
        }
      }
      return summaries;
    },

    async toggleReviewVote(reviewId, userId, vote) {
      const { data: existing, error: fetchErr } = await client
        .from('review_votes')
        .select('vote')
        .eq('review_id', reviewId)
        .eq('user_id', userId)
        .maybeSingle();

      if (fetchErr) {
        if (isMissingTableError(fetchErr)) throw makeReviewVotesMigrationError();
        throw new Error(fetchErr.message);
      }

      const currentVote = existing ? String((existing as Record<string, unknown>).vote) : null;
      const nowIso = new Date().toISOString();

      if (currentVote === vote) {
        const { error: delErr } = await client
          .from('review_votes')
          .delete()
          .eq('review_id', reviewId)
          .eq('user_id', userId);
        if (delErr) throw new Error(delErr.message);
      } else if (currentVote) {
        const { error: updErr } = await client
          .from('review_votes')
          .update({ vote, updated_at: nowIso })
          .eq('review_id', reviewId)
          .eq('user_id', userId);
        if (updErr) throw new Error(updErr.message);
      } else {
        const { error: insErr } = await client.from('review_votes').insert({
          review_id: reviewId,
          user_id: userId,
          vote,
          updated_at: nowIso,
        });
        if (insErr) {
          if (isMissingTableError(insErr)) throw makeReviewVotesMigrationError();
          throw new Error(insErr.message);
        }
      }

      const map = await this.getReviewVoteSummaries([reviewId], userId);
      return map[reviewId] || { reviewId, likesCount: 0, dislikesCount: 0, myVote: null };
    },

    async listAllUsers() {
      const { data, error } = await client
        .from('users')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      return (data || []).map((r) => userFromRow(r as Record<string, unknown>));
    },

    async getAdminConfig() {
      const { data, error } = await client
        .from('admin_config')
        .select('*')
        .eq('id', 'primary')
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) {
          console.warn('Supabase table admin_config not found; run updated supabase/schema.sql.');
          return null;
        }
        throw new Error(error.message);
      }
      if (!data) return null;
      return {
        id: String(data.id),
        email: String(data.email),
        passwordSalt: String(data.password_salt),
        passwordHash: String(data.password_hash),
        updatedAt: String(data.updated_at),
      };
    },

    async saveAdminConfig(config) {
      const { error } = await client.from('admin_config').upsert({
        id: config.id,
        email: config.email.toLowerCase(),
        password_salt: config.passwordSalt,
        password_hash: config.passwordHash,
        updated_at: config.updatedAt,
      });
      if (error) {
        if (isMissingTableError(error)) {
          throw makeAdminSchemaMissingError('admin_config');
        }
        throw new Error(error.message);
      }
    },

    async createAdminSession(session) {
      const nowMs = new Date(session.createdAt).getTime();
      for (const [key, val] of fallbackAdminSessions.entries()) {
        if (new Date(val.expiresAt).getTime() <= nowMs) fallbackAdminSessions.delete(key);
      }
      const { error: cleanupErr } = await client
        .from('admin_sessions')
        .delete()
        .lt('expires_at', session.createdAt);
      if (cleanupErr && isMissingTableError(cleanupErr)) {
        fallbackAdminSessions.set(session.tokenHash, session);
        return;
      }
      const { error } = await client.from('admin_sessions').insert({
        token_hash: session.tokenHash,
        email: session.email.toLowerCase(),
        created_at: session.createdAt,
        expires_at: session.expiresAt,
      });
      if (error) {
        if (isMissingTableError(error)) {
          console.warn('Supabase table admin_sessions not found; using fallback session store.');
          fallbackAdminSessions.set(session.tokenHash, session);
          return;
        }
        throw new Error(error.message);
      }
    },

    async findValidAdminSession(tokenHash, nowIso) {
      const nowMs = new Date(nowIso).getTime();
      const cached = fallbackAdminSessions.get(tokenHash);
      if (cached && new Date(cached.expiresAt).getTime() > nowMs) {
        return cached;
      }
      const { data, error } = await client
        .from('admin_sessions')
        .select('*')
        .eq('token_hash', tokenHash)
        .gt('expires_at', nowIso)
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) {
          return cached && new Date(cached.expiresAt).getTime() > nowMs ? cached : null;
        }
        throw new Error(error.message);
      }
      if (!data) return null;
      return {
        tokenHash: String(data.token_hash),
        email: String(data.email),
        createdAt: String(data.created_at),
        expiresAt: String(data.expires_at),
      };
    },

    async deleteAdminSession(tokenHash) {
      fallbackAdminSessions.delete(tokenHash);
      const { error } = await client.from('admin_sessions').delete().eq('token_hash', tokenHash);
      if (error && !isMissingTableError(error)) {
        throw new Error(error.message);
      }
    },
  };
}

// --- Local JSON fallback (preview mode when Supabase env vars are unset) ---
function createLocalStore(baseDir: string): AcademyStore {
  const dataDir = path.resolve(baseDir, 'data');
  const dbFile = path.join(dataDir, 'featherstrike-db.json');

  const emptyDb = (): DatabaseShape => ({
    users: [],
    sessions: [],
    bookings: [],
    takenSlots: [],
    reviews: [],
    reviewVotes: [],
    adminConfig: null,
    adminSessions: [],
  });

  const loadDb = (): DatabaseShape => {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      if (!fs.existsSync(dbFile)) {
        const init = emptyDb();
        fs.writeFileSync(dbFile, JSON.stringify(init, null, 2), 'utf8');
        return init;
      }
      const parsed = JSON.parse(fs.readFileSync(dbFile, 'utf8')) as Partial<DatabaseShape>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
        takenSlots: Array.isArray(parsed.takenSlots) ? parsed.takenSlots : [],
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
        reviewVotes: Array.isArray(parsed.reviewVotes) ? parsed.reviewVotes : [],
        adminConfig: parsed.adminConfig || null,
        adminSessions: Array.isArray(parsed.adminSessions) ? parsed.adminSessions : [],
      };
    } catch {
      return emptyDb();
    }
  };

  let state = loadDb();

  const saveDb = () => {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${dbFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, dbFile);
  };

  return {
    mode: 'local',

    async findUserByEmail(email) {
      const target = email.toLowerCase();
      return state.users.find((u) => u.email.toLowerCase() === target) || null;
    },

    async findUserById(userId) {
      return state.users.find((u) => u.userId === userId) || null;
    },

    async createUser(user) {
      state.users.push(user);
      saveDb();
    },

    async updateUserPassword(userId, passwordSalt, passwordHash, updatedAt) {
      const user = state.users.find((u) => u.userId === userId);
      if (!user) throw new Error('User not found.');
      user.passwordSalt = passwordSalt;
      user.passwordHash = passwordHash;
      user.updatedAt = updatedAt;
      saveDb();
    },

    async createSession(session) {
      const nowMs = new Date(session.createdAt).getTime();
      state.sessions = state.sessions.filter((s) => new Date(s.expiresAt).getTime() > nowMs);
      state.sessions.push(session);
      saveDb();
    },

    async findValidSession(tokenHash, nowIso) {
      const nowMs = new Date(nowIso).getTime();
      return (
        state.sessions.find(
          (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > nowMs
        ) || null
      );
    },

    async deleteSession(tokenHash) {
      state.sessions = state.sessions.filter((s) => s.tokenHash !== tokenHash);
      saveDb();
    },

    async deleteSessionsByUser(userId) {
      state.sessions = state.sessions.filter((s) => s.userId !== userId);
      saveDb();
    },

    async listSlots(date) {
      return state.takenSlots.filter(
        (s) => (!date || s.date === date) && (s.status === 'pending' || s.status === 'approved')
      );
    },

    async listBookingsByUser(userId) {
      return state.bookings
        .filter((b) => b.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listAllBookings() {
      return [...state.bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async findBookingById(bookingId) {
      return state.bookings.find((b) => b.id === bookingId) || null;
    },

    async createBookingWithSlots(booking, slots) {
      if (slots.length > 0) {
        const conflict = slots.find((sl) =>
          state.takenSlots.some(
            (existing) =>
              existing.slotKey === sl.slotKey &&
              (existing.status === 'pending' || existing.status === 'approved')
          )
        );
        if (conflict) throw makeSlotConflictError();
      }
      state.bookings.push(booking);
      state.takenSlots.push(...slots);
      saveDb();
    },

    async applyBookingDecision(bookingId, updates) {
      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking) return null;
      if (booking.status !== 'pending') return booking;

      booking.status = updates.status;
      booking.approvedBy = updates.approvedBy;
      booking.approvedAt = updates.approvedAt;
      booking.updatedAt = updates.updatedAt;
      if (updates.receiptNumber) booking.receiptNumber = updates.receiptNumber;
      if (updates.adminNote) booking.adminNote = updates.adminNote;

      if (updates.status === 'approved') {
        state.takenSlots.forEach((s) => {
          if (s.bookingId === bookingId) s.status = 'approved';
        });
      } else {
        state.takenSlots = state.takenSlots.filter((s) => s.bookingId !== bookingId);
      }

      saveDb();
      return booking;
    },

    async listReviews() {
      return [...state.reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async findReviewById(reviewId) {
      return state.reviews.find((r) => r.id === reviewId) || null;
    },

    async createReview(review) {
      state.reviews.unshift(review);
      saveDb();
    },

    async deleteReview(reviewId) {
      const before = state.reviews.length;
      state.reviews = state.reviews.filter((r) => r.id !== reviewId);
      state.reviewVotes = (state.reviewVotes || []).filter((v) => v.reviewId !== reviewId);
      if (state.reviews.length !== before) {
        saveDb();
        return true;
      }
      return false;
    },

    async getReviewVoteSummaries(reviewIds, viewerUserId) {
      const idSet = new Set(reviewIds);
      const summaries: Record<string, ReviewVoteSummary> = {};
      for (const id of reviewIds) {
        summaries[id] = { reviewId: id, likesCount: 0, dislikesCount: 0, myVote: null };
      }
      for (const v of state.reviewVotes || []) {
        if (!idSet.has(v.reviewId)) continue;
        const summary = summaries[v.reviewId];
        if (!summary) continue;
        if (v.vote === 'like') summary.likesCount += 1;
        else if (v.vote === 'dislike') summary.dislikesCount += 1;
        if (viewerUserId && v.userId === viewerUserId) {
          summary.myVote = v.vote;
        }
      }
      return summaries;
    },

    async toggleReviewVote(reviewId, userId, vote) {
      if (!Array.isArray(state.reviewVotes)) state.reviewVotes = [];
      const idx = state.reviewVotes.findIndex(
        (v) => v.reviewId === reviewId && v.userId === userId
      );
      const nowIso = new Date().toISOString();

      if (idx >= 0) {
        if (state.reviewVotes[idx].vote === vote) {
          state.reviewVotes.splice(idx, 1);
        } else {
          state.reviewVotes[idx] = { reviewId, userId, vote, updatedAt: nowIso };
        }
      } else {
        state.reviewVotes.push({ reviewId, userId, vote, updatedAt: nowIso });
      }

      saveDb();
      const map = await this.getReviewVoteSummaries([reviewId], userId);
      return map[reviewId] || { reviewId, likesCount: 0, dislikesCount: 0, myVote: null };
    },

    async listAllUsers() {
      return [...state.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async getAdminConfig() {
      return state.adminConfig || null;
    },

    async saveAdminConfig(config) {
      state.adminConfig = config;
      saveDb();
    },

    async createAdminSession(session) {
      const nowMs = new Date(session.createdAt).getTime();
      state.adminSessions = (state.adminSessions || []).filter(
        (s) => new Date(s.expiresAt).getTime() > nowMs
      );
      state.adminSessions.push(session);
      saveDb();
    },

    async findValidAdminSession(tokenHash, nowIso) {
      const nowMs = new Date(nowIso).getTime();
      return (
        (state.adminSessions || []).find(
          (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > nowMs
        ) || null
      );
    },

    async deleteAdminSession(tokenHash) {
      state.adminSessions = (state.adminSessions || []).filter((s) => s.tokenHash !== tokenHash);
      saveDb();
    },
  };
}

export function createAcademyStore(baseDir: string): AcademyStore {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (supabaseUrl && serviceRoleKey) {
    console.log('Featherstrike storage: Supabase PostgreSQL');
    return createSupabaseStore(supabaseUrl, serviceRoleKey);
  }

  console.log('Featherstrike storage: Local JSON fallback (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for Supabase)');
  return createLocalStore(baseDir);
}
