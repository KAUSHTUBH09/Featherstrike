-- Featherstrike Badminton Academy — Supabase PostgreSQL Schema
-- Paste this into Supabase Dashboard -> SQL Editor -> New Query -> Run

create table if not exists public.users (
  user_id text primary key,
  name text not null,
  email text not null unique,
  phone text not null,
  member_id text not null unique,
  photo_data_url text not null,
  password_salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sessions (
  token_hash text primary key,
  user_id text not null references public.users(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_sessions_user_id on public.sessions(user_id);
create index if not exists idx_sessions_expires_at on public.sessions(expires_at);

create table if not exists public.bookings (
  id text primary key,
  user_id text not null references public.users(user_id) on delete cascade,
  user_name text not null,
  user_email text not null,
  user_phone text not null,
  member_id text not null,
  user_photo_data_url text not null default '',
  type text not null check (type in ('court', 'personal', 'membership')),
  title text not null,
  summary text not null,
  date text,
  court integer check (court is null or (court >= 1 and court <= 6)),
  slot_keys text[] not null default '{}',
  slot_hours integer[] not null default '{}',
  category text,
  preferred_time text,
  amount integer not null check (amount >= 0),
  base_amount integer not null check (base_amount >= 0),
  discount_percent numeric not null default 0,
  discount_label text,
  payment_method text not null check (payment_method in ('UPI', 'Cash')),
  utr text,
  association_id text,
  level text,
  status text not null check (status in ('pending', 'approved', 'rejected')),
  approval_token text not null,
  receipt_number text,
  admin_note text,
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_user_id on public.bookings(user_id);
create index if not exists idx_bookings_created_at on public.bookings(created_at desc);

create table if not exists public.taken_slots (
  slot_key text primary key,
  date text not null,
  court integer not null check (court >= 1 and court <= 6),
  hour integer not null check (hour >= 5 and hour <= 23),
  booking_id text not null references public.bookings(id) on delete cascade,
  user_id text not null references public.users(user_id) on delete cascade,
  status text not null check (status in ('pending', 'approved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_taken_slots_date on public.taken_slots(date);
create index if not exists idx_taken_slots_booking_id on public.taken_slots(booking_id);

create table if not exists public.reviews (
  id text primary key,
  user_id text not null references public.users(user_id) on delete cascade,
  name text not null,
  rating integer not null check (rating >= 1 and rating <= 5),
  text text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_reviews_created_at on public.reviews(created_at desc);

create table if not exists public.review_votes (
  review_id text not null references public.reviews(id) on delete cascade,
  user_id text not null references public.users(user_id) on delete cascade,
  vote text not null check (vote in ('like', 'dislike')),
  updated_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

create index if not exists idx_review_votes_review_id on public.review_votes(review_id);

create table if not exists public.admin_config (
  id text primary key,
  email text not null,
  password_salt text not null,
  password_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_sessions (
  token_hash text primary key,
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_admin_sessions_expires_at on public.admin_sessions(expires_at);

-- Lock down direct public access; only your Render server (using SUPABASE_SERVICE_ROLE_KEY) reads/writes these tables.
alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.bookings enable row level security;
alter table public.taken_slots enable row level security;
alter table public.reviews enable row level security;
alter table public.review_votes enable row level security;
alter table public.admin_config enable row level security;
alter table public.admin_sessions enable row level security;
