-- Stojan Vhallar · Ejecutar entero en SQL Editor de un proyecto nuevo y exclusivo.
-- Primero crea y confirma tu único usuario en Authentication > Users y desactiva el registro.
-- Si no se puede identificar a un único propietario, se cancela la instalación.
begin;

create table if not exists public.stojan_editor (
  id smallint primary key default 1 check (id = 1),
  owner_id uuid not null references auth.users(id) on delete restrict
);
alter table public.stojan_editor enable row level security;
revoke all on public.stojan_editor from public, anon, authenticated;
grant select on public.stojan_editor to authenticated;

-- Configura el nombre de usuario del propietario desde el panel de Supabase.
alter table public.stojan_editor
 add column if not exists login_name text
 check (login_name collate "C" ~ '^[A-Za-z0-9_]{3,32}$');
grant select (id,owner_id,login_name) on table public.stojan_editor to service_role;

do $setup$
declare
  editor uuid;
begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Se requiere un proyecto dedicado con un único usuario de Authentication.';
  end if;
  select id into editor from auth.users where email_confirmed_at is not null;
  if editor is null then
    raise exception 'Confirma el correo del usuario en Authentication > Users.';
  end if;
  insert into public.stojan_editor (id,owner_id) values (1,editor) on conflict (id) do nothing;
  if not exists(select 1 from public.stojan_editor where owner_id = editor) then
    raise exception 'El propietario existente es distinto. No se ha modificado el álbum.';
  end if;
end;
$setup$;

drop policy if exists "stojan_owner_self" on public.stojan_editor;
create policy "stojan_owner_self" on public.stojan_editor
 for select to authenticated using (owner_id = (select auth.uid()));

create or replace function public.stojan_is_editor()
returns boolean language sql stable security invoker set search_path = ''
as $sql$
  select coalesce((auth.jwt()->'amr') @> '[{"method":"password"}]'::jsonb, false)
    and exists (
      select 1 from public.stojan_editor where owner_id = (select auth.uid())
    );
$sql$;
revoke all on function public.stojan_is_editor() from public,anon,authenticated;
grant execute on function public.stojan_is_editor() to authenticated;
grant usage on schema public to anon,authenticated;

create table if not exists public.stojan_album (
  id smallint primary key check (id=1),
  revision integer not null default 0 check (revision>=0),
  doc jsonb not null default '{"cats":[],"photos":[],"links":{}}'::jsonb,
  constraint valid_catalog check (
    doc ?& array['cats','photos','links']
    and jsonb_typeof(doc)='object'
    and jsonb_typeof(doc->'cats')='array'
    and jsonb_typeof(doc->'photos')='array'
    and jsonb_typeof(doc->'links')='object'
  )
);
insert into public.stojan_album(id) values(1) on conflict(id) do nothing;
alter table public.stojan_album enable row level security;
revoke all on public.stojan_album from public,anon,authenticated;
grant select on public.stojan_album to anon,authenticated;
grant update (revision,doc) on public.stojan_album to authenticated;
drop policy if exists "stojan_public_read" on public.stojan_album;
create policy "stojan_public_read" on public.stojan_album
 for select to anon,authenticated using (id=1);
drop policy if exists "stojan_owner_write" on public.stojan_album;
create policy "stojan_owner_write" on public.stojan_album
 for update to authenticated
 using (id=1 and (select public.stojan_is_editor()))
 with check (id=1 and (select public.stojan_is_editor()));

-- El contenedor es de lectura pública. Los archivos reciben nombres aleatorios.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('stojan-fotos','stojan-fotos',true,10485760,
  array['image/jpeg','image/webp','image/png','image/gif']::text[])
on conflict(id) do nothing;
do $bucket$
begin
  if not exists(select 1 from storage.buckets where id='stojan-fotos' and public is true
                 and name='stojan-fotos' and file_size_limit=10485760
                 and allowed_mime_types=array['image/jpeg','image/webp','image/png','image/gif']::text[]) then
    raise exception 'El contenedor stojan-fotos existente tiene otros ajustes. Usa un proyecto nuevo.';
  end if;
end;
$bucket$;

drop policy if exists "stojan_upload" on storage.objects;
create policy "stojan_upload" on storage.objects
 for insert to authenticated with check (
  bucket_id='stojan-fotos' and (select public.stojan_is_editor())
  and name ~ '^p_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|gif|webp)$'
 );
-- Estos dos permisos permiten limpiar subidas fallidas antes de confirmar el catálogo.
drop policy if exists "stojan_owner_files" on storage.objects;
create policy "stojan_owner_files" on storage.objects
 for select to authenticated using (bucket_id='stojan-fotos' and (select public.stojan_is_editor()));
drop policy if exists "stojan_cleanup" on storage.objects;
create policy "stojan_cleanup" on storage.objects
 for delete to authenticated using (bucket_id='stojan-fotos' and (select public.stojan_is_editor()));

notify pgrst,'reload schema';
commit;
