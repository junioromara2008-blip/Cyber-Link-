-- CYBERLINK SOCIAL MEDIA DATABASE
create extension if not exists pgcrypto;

-- POSTS
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  image_url text,
  created_at timestamptz not null default now()
);

-- LIKES
create table if not exists public.post_likes (
  post_id uuid references public.posts(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);

-- COMMENTS
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

-- FRIEND REQUESTS
create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  unique(sender_id,receiver_id),
  check(sender_id <> receiver_id)
);

-- STORIES
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_url text,
  caption text default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

-- INDEXES
create index if not exists posts_created_idx
on public.posts(created_at desc);

create index if not exists comments_post_idx
on public.post_comments(post_id);

create index if not exists stories_expiry_idx
on public.stories(expires_at);

-- ENABLE SECURITY
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.friend_requests enable row level security;
alter table public.stories enable row level security;

-- POSTS POLICIES
create policy "Members read posts"
on public.posts for select to authenticated
using (true);

create policy "Members create own posts"
on public.posts for insert to authenticated
with check (author_id = auth.uid());

create policy "Authors update own posts"
on public.posts for update to authenticated
using (author_id = auth.uid())
with check (author_id = auth.uid());

create policy "Authors delete own posts"
on public.posts for delete to authenticated
using (author_id = auth.uid());

-- LIKES POLICIES
create policy "Members read likes"
on public.post_likes for select to authenticated
using (true);

create policy "Members like posts"
on public.post_likes for insert to authenticated
with check (user_id = auth.uid());

create policy "Members remove own likes"
on public.post_likes for delete to authenticated
using (user_id = auth.uid());

-- COMMENTS POLICIES
create policy "Members read comments"
on public.post_comments for select to authenticated
using (true);

create policy "Members comment"
on public.post_comments for insert to authenticated
with check (user_id = auth.uid());

create policy "Members delete own comments"
on public.post_comments for delete to authenticated
using (user_id = auth.uid());

-- FRIEND REQUEST POLICIES
create policy "Members view their requests"
on public.friend_requests for select to authenticated
using (sender_id = auth.uid() or receiver_id = auth.uid());

create policy "Members send requests"
on public.friend_requests for insert to authenticated
with check (sender_id = auth.uid());

create policy "Receivers update requests"
on public.friend_requests for update to authenticated
using (receiver_id = auth.uid())
with check (receiver_id = auth.uid());

-- STORIES POLICIES
create policy "Members view active stories"
on public.stories for select to authenticated
using (expires_at > now());

create policy "Members publish stories"
on public.stories for insert to authenticated
with check (user_id = auth.uid());

create policy "Members delete own stories"
on public.stories for delete to authenticated
using (user_id = auth.uid());
