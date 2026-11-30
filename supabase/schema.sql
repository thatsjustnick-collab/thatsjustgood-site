-- That's Just Good: events, RSVPs, bookings and impact.
-- Run once in Supabase: SQL Editor -> New query -> paste this whole file -> Run.
-- Safe to run again: it only creates what's missing.

create extension if not exists pgcrypto;

-- People who can log in to the dashboard. Owners can add and remove team members.
create table if not exists team_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text,
  role text not null default 'staff' check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now()
);

-- Team building requests and bookings from companies.
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,                       -- short code shown to clients, e.g. TJG-4K7Q
  org_name text not null,
  contact_name text not null,
  email text not null,
  phone text,
  format text not null check (format in ('host_only', 'all_inclusive')),
  cause text,
  group_size int,
  duration_min int,
  preferred_date date,
  alt_date date,
  start_time text,
  location_type text,                             -- office, restaurant, venue, other
  address text,
  notes text,
  estimate_cents int,                             -- instant estimate shown on the site
  total_cents int,                                -- final price (estimate or Nick's quote)
  deposit_cents int,
  status text not null default 'requested'
    check (status in ('requested', 'quoted', 'deposit_pending', 'confirmed', 'completed', 'cancelled')),
  stripe_checkout_id text,
  deposit_paid_at timestamptz,
  stripe_customer_id text,
  balance_invoice_id text,
  balance_invoice_url text,
  balance_paid_at timestamptz,
  portal_code text unique,                        -- link employees use to RSVP
  organizer_token text unique,                    -- private link for the organizer's headcount view
  event_id uuid,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every event: public community pop-ups, kids events and private company events.
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null default 'community' check (kind in ('community', 'kids', 'private')),
  title text not null,
  cause text,
  summary text,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  venue_name text,
  address text,
  parking text,
  what_to_bring text,
  capacity int,                                   -- total spots (party sizes add up); null = no limit
  waitlist boolean not null default true,
  allow_chip_in boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled', 'completed')),
  booking_id uuid references bookings (id) on delete set null,
  cover_url text,
  impact jsonb not null default '{}'::jsonb,      -- { items:[{label,count}], partner, summary, photos:[] }
  report_token text unique,
  report_published_at timestamptz,
  feedback_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table bookings drop constraint if exists bookings_event_fk;
alter table bookings add constraint bookings_event_fk foreign key (event_id) references events (id) on delete set null;

-- RSVPs for any event (community attendees and company employees).
create table if not exists rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  name text not null,
  email text not null,
  phone text,
  sms_opt_in boolean not null default false,
  party_size int not null default 1 check (party_size between 1 and 20),
  status text not null default 'going' check (status in ('going', 'waitlist', 'cancelled')),
  token text not null unique,                     -- manage link and check-in QR
  checked_in_at timestamptz,
  reminder_sent_at timestamptz,
  chip_in_cents int,
  email_opt_in boolean not null default true,     -- hear about future pop-ups
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists rsvps_one_per_email on rsvps (event_id, lower(email)) where status <> 'cancelled';
create index if not exists rsvps_event on rsvps (event_id);
create index if not exists events_starts on events (starts_at);

-- Post-event feedback (also the source of testimonials).
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  name text,
  rating int check (rating between 1 and 5),
  comment text,
  can_quote boolean not null default false,
  created_at timestamptz not null default now()
);

-- Lock everything down. The website reaches the data only through the site's own server functions,
-- which use the secret service key, so no public read or write rules are needed.
alter table team_members enable row level security;
alter table bookings enable row level security;
alter table events enable row level security;
alter table rsvps enable row level security;
alter table feedback enable row level security;

-- Public bucket for event photos shown on impact reports.
insert into storage.buckets (id, name, public)
values ('event-photos', 'event-photos', true)
on conflict (id) do nothing;

-- ================= My Impact Hub =================
-- Everyone who uses the Hub. The id is their sign-in account.
create table if not exists hub_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null,
  grad_year int,
  plan text not null default 'free' check (plan in ('free', 'pro', 'verified')),   -- pro = My Impact Hub Pro ($5 a month); verified is the old name
  plan_until date,
  age_ok boolean not null default false,                                      -- confirmed 13 or older
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists hub_profiles_email on hub_profiles (lower(email));

-- Clubs, chapters, schools, companies and other groups.
create table if not exists hub_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'club' check (kind in ('club', 'chapter', 'school', 'company', 'nonprofit', 'faith', 'team', 'other')),
  join_code text not null unique,
  plan text not null default 'starter' check (plan in ('starter', 'group', 'group_plus', 'network', 'team', 'business', 'business_plus', 'enterprise')),
  goal_hours numeric,
  goal_label text,                                 -- e.g. "Fall semester"
  goal_ends date,
  per_member_hours numeric,                        -- requirement for each member, optional
  email_domain text,                               -- e.g. lincolnisd.org: matching emails join automatically
  created_by uuid references hub_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists hub_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references hub_groups (id) on delete cascade,
  profile_id uuid not null references hub_profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('leader', 'member')),
  status text not null default 'active' check (status in ('active', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, profile_id)
);

-- Every logged activity. Supervisors confirm by email; group leaders approve for their group.
create table if not exists hub_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references hub_profiles (id) on delete cascade,
  group_id uuid references hub_groups (id) on delete set null,
  activity text not null,
  org_name text,
  cause text,
  date date not null,
  hours numeric not null default 0 check (hours >= 0 and hours <= 2000),
  reflection text,
  photo_url text,
  supervisor_name text,
  supervisor_email text,
  verify_token text unique,
  status text not null default 'unverified' check (status in ('unverified', 'awaiting_supervisor', 'verified', 'declined')),
  verified_at timestamptz,
  approval text check (approval in ('approved', 'returned')),
  approved_at timestamptz,
  approved_by uuid,
  return_note text,
  honor boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hub_entries_profile on hub_entries (profile_id, date);
create index if not exists hub_entries_group on hub_entries (group_id, date);

-- Verified transcripts: a frozen copy anyone can check with its code.
create table if not exists hub_transcripts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references hub_profiles (id) on delete cascade,
  code text not null unique,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Skills-based (pro bono) projects. Hours are logged to a project as entries.
create table if not exists hub_projects (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references hub_profiles (id) on delete cascade,
  group_id uuid references hub_groups (id) on delete set null,
  title text not null,
  org_name text,
  cause text,
  skill text not null,
  description text,
  start_date date not null default current_date,
  status text not null default 'active' check (status in ('active', 'completed')),
  completed_on date,
  outcome text,
  outcome_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hub_projects_profile on hub_projects (profile_id, start_date);

-- Activity types (time, a one-time act, an ongoing commitment like fostering), how many, projects and up to 3 photos.
-- Safe to run again on a database that already has hub_entries.
alter table hub_entries add column if not exists kind text not null default 'hours';
alter table hub_entries add column if not exists end_date date;
alter table hub_entries add column if not exists quantity integer;
alter table hub_entries add column if not exists unit text;
alter table hub_entries add column if not exists project_id uuid references hub_projects (id) on delete set null;
alter table hub_entries add column if not exists photo_urls jsonb not null default '[]'::jsonb;
alter table hub_entries alter column hours set default 0;
alter table hub_entries drop constraint if exists hub_entries_hours_check;
alter table hub_entries add constraint hub_entries_hours_check check (hours >= 0 and hours <= 2000);
alter table hub_entries drop constraint if exists hub_entries_kind_check;
alter table hub_entries add constraint hub_entries_kind_check check (kind in ('hours', 'act', 'ongoing'));
create index if not exists hub_entries_project on hub_entries (project_id);

-- Organization directory: saved the first time someone there confirms an activity,
-- so the next volunteer can pick it and the request goes to the right person automatically.
create table if not exists hub_orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_key text not null unique,
  contact_name text,
  contact_email text,
  verified_at timestamptz,
  confirmations int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Teens (birthday, parent link), Pro plan and billing.
alter table hub_profiles add column if not exists birthdate date;
alter table hub_profiles add column if not exists parent_email text;
alter table hub_profiles add column if not exists parent_token text unique;
alter table hub_profiles add column if not exists parent_status text check (parent_status in ('pending', 'approved', 'revoked'));
alter table hub_profiles add column if not exists parent_decided_at timestamptz;
alter table hub_profiles add column if not exists stripe_customer_id text;
alter table hub_profiles add column if not exists stripe_subscription_id text;
alter table hub_profiles drop constraint if exists hub_profiles_plan_check;
alter table hub_profiles add constraint hub_profiles_plan_check check (plan in ('free', 'pro', 'verified'));
update hub_profiles set plan = 'pro' where plan = 'verified';

-- Confirmation requests: reminders, and "self-reported" after 14 days with no reply.
alter table hub_entries add column if not exists org_id uuid references hub_orgs (id) on delete set null;
alter table hub_entries add column if not exists reminders_sent int not null default 0;
alter table hub_entries add column if not exists requested_at timestamptz;
alter table hub_entries add column if not exists expired_at timestamptz;
create index if not exists hub_entries_supervisor on hub_entries (lower(supervisor_email)) where supervisor_email is not null;

-- Hub photos are private (many are of teens). The app shows them through links that expire.
insert into storage.buckets (id, name, public)
values ('hub-photos', 'hub-photos', false)
on conflict (id) do update set public = false;

-- Learn: Before the Line stories and volunteer training. One row per person per story or training (best result kept).
create table if not exists hub_learning (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references hub_profiles (id) on delete cascade,
  item_type text not null check (item_type in ('story', 'module')),
  item_id text not null,
  score numeric,
  passed boolean not null default false,
  outcome jsonb,
  reflection text,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, item_type, item_id)
);
-- Trainings a group requires its members to finish
alter table hub_groups add column if not exists required_training text[] not null default '{}';

-- Website leads: Hub waitlist, Impact Partners inquiries and contact messages.
create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('hub_waitlist', 'partners', 'contact')),
  name text,
  email text not null,
  organization text,
  details jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'contacted', 'invited', 'won', 'lost')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table hub_profiles enable row level security;
alter table hub_groups enable row level security;
alter table hub_members enable row level security;
alter table hub_entries enable row level security;
alter table hub_transcripts enable row level security;
alter table hub_projects enable row level security;
alter table hub_orgs enable row level security;
alter table hub_learning enable row level security;
alter table leads enable row level security;
