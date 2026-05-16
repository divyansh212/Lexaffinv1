-- =====================================================================
-- Lexaffin v2 — Supabase initialization
-- Run in Supabase SQL editor: Dashboard > SQL > New query
-- =====================================================================

create extension if not exists vector;

-- ---------------------------------------------------------------------
-- Sources: one row per ingested document
-- ---------------------------------------------------------------------
create table if not exists public.sources (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade,
    source_type text not null check (source_type in ('pdf', 'text', 'url', 'ticker')),
    -- domain hint: legal | tax | financial | other (helps with filtering)
    domain text default 'other' check (domain in ('legal', 'tax', 'financial', 'other')),
    title text not null,
    source_ref text,
    metadata jsonb default '{}'::jsonb,
    chunk_count int default 0,
    flagged boolean default false,
    suspicious_flags jsonb default '[]'::jsonb,
    created_at timestamptz default now()
);

-- ---------------------------------------------------------------------
-- Document chunks with embeddings
-- ---------------------------------------------------------------------
create table if not exists public.documents (
    id uuid primary key default gen_random_uuid(),
    source_id uuid references public.sources(id) on delete cascade,
    user_id uuid references auth.users(id) on delete cascade,
    chunk_index int not null,
    content text not null,
    embedding vector(384) not null,
    metadata jsonb default '{}'::jsonb,
    created_at timestamptz default now()
);

-- ---------------------------------------------------------------------
-- Conversations
-- ---------------------------------------------------------------------
create table if not exists public.chats (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade,
    title text default 'New chat',
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

create table if not exists public.messages (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid references public.chats(id) on delete cascade,
    user_id uuid references auth.users(id) on delete cascade,
    role text not null check (role in ('user', 'assistant', 'system')),
    content text not null,
    sources jsonb default '[]'::jsonb,
    disclaimer_added boolean default false,
    created_at timestamptz default now()
);

-- ---------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------
create index if not exists documents_embedding_idx
    on public.documents
    using ivfflat (embedding vector_cosine_ops)
    with (lists = 100);

create index if not exists documents_user_id_idx on public.documents(user_id);
create index if not exists documents_source_id_idx on public.documents(source_id);
create index if not exists sources_user_id_idx on public.sources(user_id);
create index if not exists sources_domain_idx on public.sources(domain);
create index if not exists chats_user_id_idx on public.chats(user_id);
create index if not exists messages_chat_id_idx on public.messages(chat_id);

-- ---------------------------------------------------------------------
-- Similarity search RPC
-- ---------------------------------------------------------------------
create or replace function public.match_documents(
    query_embedding vector(384),
    match_count int default 5,
    filter_user_id uuid default null,
    filter_domain text default null
)
returns table (
    id uuid,
    source_id uuid,
    content text,
    metadata jsonb,
    similarity float
)
language plpgsql
security definer
set search_path = public
as $$
begin
    return query
    select
        d.id,
        d.source_id,
        d.content,
        d.metadata,
        1 - (d.embedding <=> query_embedding) as similarity
    from public.documents d
    left join public.sources s on s.id = d.source_id
    where
        (filter_user_id is null or d.user_id = filter_user_id)
        and (filter_domain is null or s.domain = filter_domain)
    order by d.embedding <=> query_embedding
    limit match_count;
end;
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.sources enable row level security;
alter table public.documents enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;

create policy "users_select_own_sources" on public.sources
    for select using (auth.uid() = user_id);
create policy "users_insert_own_sources" on public.sources
    for insert with check (auth.uid() = user_id);
create policy "users_update_own_sources" on public.sources
    for update using (auth.uid() = user_id);
create policy "users_delete_own_sources" on public.sources
    for delete using (auth.uid() = user_id);

create policy "users_select_own_documents" on public.documents
    for select using (auth.uid() = user_id);
create policy "users_insert_own_documents" on public.documents
    for insert with check (auth.uid() = user_id);
create policy "users_delete_own_documents" on public.documents
    for delete using (auth.uid() = user_id);

create policy "users_all_own_chats" on public.chats
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "users_all_own_messages" on public.messages
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.update_updated_at()
returns trigger language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists chats_updated_at on public.chats;
create trigger chats_updated_at
    before update on public.chats
    for each row execute function public.update_updated_at();
