-- Migration: 001_profiles_and_rls.sql
-- Production-ready Supabase PostgreSQL schema for Kiriya Auth
-- Enforces strict Row Level Security, unique case-insensitive usernames,
-- automatic profile creation, updated_at timestamps, and role-escalation protection.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  full_name text not null check (char_length(full_name) between 2 and 64),
  avatar_url text not null default '/assets/aistudio/cb1938350b130d29c88fd04d273a888f_09398202.jpg'
    check (char_length(avatar_url) <= 300),
  bio text not null default '' check (char_length(bio) <= 240),
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enforce case-insensitive username uniqueness and fast lookup
create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username));

create index if not exists profiles_created_at_idx
  on public.profiles (created_at desc);

-- Enable Row Level Security (deny all by default unless matched by policy)
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Drop prior policies for idempotent re-runs
drop policy if exists "Users can view their own profile" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;

-- 1. Owner-only read (anonymous and other users blocked)
create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

-- 2. Owner-only insert (cannot self-assign admin role)
create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id and role = 'user');

-- 3. Owner-only update (role mutation blocked by trigger below)
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Trigger: maintain updated_at automatically
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- Trigger: prevent non-service-role users from changing their own role or id
create or replace function public.prevent_role_and_identity_mutation()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if current_setting('role', true) = 'service_role' then
    return new;
  end if;
  if new.id is distinct from old.id then
    raise exception 'Cannot change profile owner id.';
  end if;
  if new.role is distinct from old.role then
    raise exception 'Users cannot modify their own role.';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'Cannot alter account creation timestamp.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profiles_immutable_fields on public.profiles;
create trigger guard_profiles_immutable_fields
  before update on public.profiles
  for each row execute function public.prevent_role_and_identity_mutation();

-- Trigger: reliable collision-safe profile creation on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  base_username text;
  candidate_username text;
begin
  base_username := regexp_replace(
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    '[^a-zA-Z0-9_]',
    '',
    'g'
  );
  if char_length(base_username) < 3 then
    base_username := 'user_' || left(replace(new.id::text, '-', ''), 8);
  end if;
  base_username := left(base_username, 20);

  candidate_username := base_username;
  if exists (select 1 from public.profiles where lower(username) = lower(candidate_username)) then
    candidate_username := left(base_username, 17) || '_' || left(replace(new.id::text, '-', ''), 6);
  end if;

  insert into public.profiles (id, username, full_name, avatar_url, role)
  values (
    new.id,
    left(candidate_username, 24),
    left(coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)), 64),
    coalesce(
      nullif(new.raw_user_meta_data->>'avatar_url', ''),
      '/assets/aistudio/cb1938350b130d29c88fd04d273a888f_09398202.jpg'
    ),
    'user'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
