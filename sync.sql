create table if not exists public.studyflow_snapshots (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 1,
 payload jsonb not null
);
alter table public.studyflow_snapshots enable row level security;
revoke all on public.studyflow_snapshots from anon, authenticated;
grant select, insert, update on public.studyflow_snapshots to authenticated;
create policy own_workspace on public.studyflow_snapshots for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
