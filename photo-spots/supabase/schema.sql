-- Photo Spots: run once in the Supabase SQL editor. Safe to run again.

create table if not exists public.items (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text    not null check (kind in ('spot', 'plan', 'challenge')),
  id         text    not null check (length(id) <= 100),
  data       jsonb   not null check (pg_column_size(data) <= 100000),
  updated_at bigint  not null, -- milliseconds, set by the device that made the change
  deleted    boolean not null default false,
  primary key (user_id, kind, id)
);

-- Projects set up before daily challenges existed only allowed spots and shoots.
alter table public.items drop constraint if exists items_kind_check;
alter table public.items add constraint items_kind_check check (kind in ('spot', 'plan', 'challenge'));

-- People can only ever reach their own rows.
alter table public.items enable row level security;
revoke all on public.items from anon;
grant select, insert, update on public.items to authenticated;

drop policy if exists "read own items" on public.items;
create policy "read own items" on public.items for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "add own items" on public.items;
create policy "add own items" on public.items for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "change own items" on public.items;
create policy "change own items" on public.items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- A device that was offline must not overwrite a newer change.
create or replace function public.keep_newest_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end $$;

drop trigger if exists keep_newest_item on public.items;
create trigger keep_newest_item before update on public.items
  for each row execute function public.keep_newest_item();

-- Lets a signed-in person delete their own account; their items go with it.
create or replace function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
