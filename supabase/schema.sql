-- CYBER LINK starter schema. Run this entire script in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'New user',
  avatar_url text,
  about text default 'Available',
  created_at timestamptz not null default now()
);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  name text,
  is_group boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_members (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(chat_id,user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  created_at timestamptz not null default now()
);

create index if not exists messages_chat_created_idx on public.messages(chat_id,created_at);
create index if not exists chat_members_user_idx on public.chat_members(user_id);

create or replace function public.is_chat_member(target_chat uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.chat_members where chat_id=target_chat and user_id=auth.uid()); $$;

alter table public.profiles enable row level security;
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Profiles visible to signed in users" on public.profiles;
create policy "Profiles visible to signed in users" on public.profiles for select to authenticated using (true);
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles for insert to authenticated with check (id=auth.uid());
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());

drop policy if exists "Members see chats" on public.chats;
create policy "Members see chats" on public.chats for select to authenticated using (public.is_chat_member(id));
drop policy if exists "Signed in users create chats" on public.chats;
create policy "Signed in users create chats" on public.chats for insert to authenticated with check (created_by=auth.uid());
drop policy if exists "Members update chats" on public.chats;
create policy "Members update chats" on public.chats for update to authenticated using (public.is_chat_member(id));

drop policy if exists "Members see membership" on public.chat_members;
create policy "Members see membership" on public.chat_members for select to authenticated using (public.is_chat_member(chat_id) or user_id=auth.uid());
drop policy if exists "Chat creator adds members" on public.chat_members;
create policy "Chat creator adds members" on public.chat_members for insert to authenticated with check (
  user_id=auth.uid() or exists(select 1 from public.chats c where c.id=chat_id and c.created_by=auth.uid())
);

drop policy if exists "Members read messages" on public.messages;
create policy "Members read messages" on public.messages for select to authenticated using (public.is_chat_member(chat_id));
drop policy if exists "Members send as themselves" on public.messages;
create policy "Members send as themselves" on public.messages for insert to authenticated with check (sender_id=auth.uid() and public.is_chat_member(chat_id));

-- Enable realtime updates for message inserts and membership changes.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.chat_members;
exception when duplicate_object then null; when others then null; end $$;

-- Create a Storage bucket named chat-files in Dashboard > Storage.
-- For production, use a PRIVATE bucket and signed URLs. This starter uses public URLs for simple setup.