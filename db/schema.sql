-- PostgreSQL 16+. Target schema for the production data layer.
create table offices (
  code text primary key,
  state_code text not null,
  name text not null
);

create table users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('citizen','dealer','clerk','inspector','approver','rto','vigilance','hr','state_admin','financier','checkpost','platform_admin','leader')),
  office_code text references offices(code),
  display_name text not null,
  active boolean not null default true
);

create table applications (
  no text primary key,
  service text not null,
  applicant_id uuid not null references users(id),
  -- Registration, chassis or licence number, by the service's subject.
  vehicle text not null,
  office_code text not null references offices(code),
  status text not null check (status in ('in_progress','with_applicant','approved','rejected','withdrawn')),
  stage_index int not null default 0,
  assignee_id uuid references users(id),
  stage_started_at timestamptz not null,
  submitted_at timestamptz not null default now(),
  note text,
  outage text,
  checks jsonb not null default '[]',
  request jsonb not null default '{}',
  -- Items the officer sent back, and supplied items verified with who verified them.
  return_items text[] not null default '{}',
  verified jsonb not null default '{}',
  version int not null default 1
);
create unique index one_open_request on applications (vehicle, service)
  where status in ('in_progress','with_applicant');
create index work_queue on applications (office_code, stage_started_at) where status = 'in_progress';

create table consents (
  application_no text not null references applications(no),
  user_id uuid not null references users(id),
  party text not null check (party in ('financier','buyer')),
  given_at timestamptz,
  primary key (application_no, party)
);

-- Applicant escalation of a late stage; the level is derived from raised_at and the ladder.
create table escalations (
  id bigserial primary key,
  application_no text not null references applications(no),
  stage_index int not null,
  raised_by uuid not null references users(id),
  raised_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index one_open_escalation on escalations (application_no) where resolved_at is null;

create table escalation_responses (
  id bigserial primary key,
  escalation_id bigint not null references escalations(id),
  level int not null,
  responder_id uuid not null references users(id),
  at timestamptz not null default now(),
  note text not null check (length(note) <= 500)
);

create table stage_history (
  id bigserial primary key,
  application_no text not null references applications(no),
  role text not null,
  action text not null check (action in ('forward','return','reject','resubmit')),
  actor_id uuid not null references users(id),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  breached boolean not null,
  excused boolean not null default false
);
create index stage_history_actor on stage_history (actor_id, ended_at);

create table complaints (
  id uuid primary key default gen_random_uuid(),
  officer_id uuid references users(id),
  application_no text not null references applications(no),
  raised_by uuid not null references users(id),
  body text not null check (length(body) <= 500),
  status text not null default 'open' check (status in ('open','confirmed','dismissed')),
  decided_by uuid references users(id),
  finding text
);

create table performance_cases (
  id uuid primary key default gen_random_uuid(),
  officer_id uuid not null references users(id),
  step text not null,
  opened_by uuid not null references users(id),
  ordered_at timestamptz
);

-- Grant the application role INSERT and SELECT only, so entries cannot be altered.
create table audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  action text not null,
  entity text not null,
  detail jsonb not null default '{}'
);

create table vacancies (
  id uuid primary key default gen_random_uuid(),
  role text not null,
  office_code text not null references offices(code),
  case_id uuid not null references performance_cases(id),
  opened_at timestamptz not null default now(),
  filled_at timestamptz,
  filled_by uuid references users(id)
);

-- Read through interfaces in production; held here only for the prototype.
create table licences (
  no text primary key,
  holder_id uuid not null references users(id),
  kind text not null check (kind in ('learner','driving')),
  classes text[] not null,
  issued_at timestamptz not null,
  valid_until timestamptz not null,
  address text not null,
  idp_until timestamptz
);

create table dealer_stock (
  chassis text primary key,
  engine text not null,
  model text not null,
  dealer_id uuid not null references users(id),
  invoice_no text,
  insurance_until timestamptz,
  body_built boolean not null,
  temp_reg_no text unique,
  temp_until timestamptz
);

-- Read from the e-challan system in production.
create table challans (
  no text primary key,
  reg_no text not null,
  offence text not null,
  amount int not null check (amount >= 0),
  issued_at timestamptz not null,
  status text not null check (status in ('pending','court','paid')),
  contested text
);

create table receipts (
  no text primary key,
  reg_no text not null,
  kind text not null check (kind in ('tax','challan','toll')),
  ref text not null,
  amount int not null,
  paid_at timestamptz not null default now(),
  paid_by uuid not null references users(id)
);

create table pass_limits (
  route text primary key,
  weekday int check (weekday >= 0),
  weekend int check (weekend >= 0),
  per_slot int check (per_slot >= 0),
  resident_reserve int not null default 0 check (resident_reserve >= 0)
);

create table pass_limit_changes (
  id bigserial primary key,
  route text not null,
  limits jsonb not null,
  changed_by uuid not null references users(id),
  changed_at timestamptz not null default now(),
  reason text not null
);

create table travel_passes (
  no text primary key,
  route text not null,
  reg_no text not null,
  holder_id uuid not null references users(id),
  travel_date date not null,
  entry time not null,
  resident boolean not null default false,
  entered_at timestamptz,
  exited_at timestamptz,
  checked_by uuid references users(id),
  issued_at timestamptz not null default now(),
  unique (route, reg_no, travel_date)
);
create index passes_by_day on travel_passes (route, travel_date);

-- Platform configuration. Rows are archived, never deleted; every change is an approved proposal.
create table regions (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('state','district','city','town','village')),
  parent_id text references regions(id),
  status text not null default 'active' check (status in ('active','archived')),
  archived jsonb
);

create table platform_offices (
  code text primary key,
  name text not null,
  region_id text not null references regions(id),
  registered_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active','archived')),
  archived jsonb
);

create table office_holders (
  id text primary key,
  level text not null check (level in ('union','state','district','local')),
  region_id text references regions(id),
  name text,
  designation text,
  email text,
  source text check (source is null or source like 'https://%'),
  checked_on date,
  status text not null default 'active' check (status in ('active','archived')),
  archived jsonb
);

create table config_proposals (
  id text primary key,
  change jsonb not null,
  summary text not null,
  reason text not null,
  before_state text not null,
  proposed_by uuid not null references users(id),
  proposed_at timestamptz not null default now(),
  status text not null check (status in ('pending','approved','rejected','withdrawn')),
  decided_by uuid references users(id),
  decided_at timestamptz,
  note text,
  check (decided_by is null or decided_by <> proposed_by or status = 'withdrawn')
);

-- Nothing in configuration is ever deleted.
create rule no_delete_regions as on delete to regions do instead nothing;
create rule no_delete_offices as on delete to platform_offices do instead nothing;
create rule no_delete_holders as on delete to office_holders do instead nothing;
create rule no_delete_proposals as on delete to config_proposals do instead nothing;

-- Leaders' attention notes: acknowledged within 15 days, answered within 15 days of acknowledgement.
create table attention_notes (
  id text primary key,
  raised_by uuid not null references users(id),
  raised_at timestamptz not null default now(),
  addressed_to uuid not null references users(id),
  office text,
  region text,
  category text,
  files text[] not null default '{}',
  body text not null,
  ack_due timestamptz not null,
  reply_due timestamptz,
  status text not null check (status in ('open','acknowledged','answered','closed'))
);
create table attention_log (
  note_id text not null references attention_notes(id),
  at timestamptz not null default now(),
  by_user uuid not null references users(id),
  what text not null,
  note text
);
create rule no_delete_attention as on delete to attention_notes do instead nothing;
create rule no_delete_attention_log as on delete to attention_log do instead nothing;
