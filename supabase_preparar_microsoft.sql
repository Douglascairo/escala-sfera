begin;

create schema if not exists escala_privado;
revoke all on schema escala_privado from public, anon, authenticated;
grant usage on schema escala_privado to authenticated;

create table if not exists escala_privado.permissoes_microsoft (
  email text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  cod_loja integer not null check (cod_loja > 0),
  usuario uuid references auth.users(id) on delete set null,
  primary key (email, cod_loja)
);
create index if not exists permissoes_microsoft_usuario_loja
  on escala_privado.permissoes_microsoft (usuario, cod_loja);
alter table escala_privado.permissoes_microsoft enable row level security;
revoke all on escala_privado.permissoes_microsoft from public, anon, authenticated;

create or replace function escala_privado.pode_acessar(loja bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from escala_privado.permissoes_microsoft
    where usuario = (select auth.uid()) and cod_loja = loja
  );
$$;
revoke all on function escala_privado.pode_acessar(bigint) from public, anon;
grant execute on function escala_privado.pode_acessar(bigint) to authenticated;

create or replace function public.escala_vincular_microsoft()
returns void language sql security definer set search_path = '' as $$
  update escala_privado.permissoes_microsoft p
  set usuario = u.id
  from auth.users u
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null
    and p.email = lower(u.email)
    and p.usuario is null
    and exists (
      select 1 from auth.identities i
      where i.user_id = u.id and i.provider = 'azure'
        and lower(i.identity_data->>'email') = p.email
    );
$$;
revoke all on function public.escala_vincular_microsoft() from public, anon;
grant execute on function public.escala_vincular_microsoft() to authenticated;

create table if not exists public.escala_catalogo_lojas (
  cod_loja integer primary key check (cod_loja > 0),
  ordem integer not null,
  loja jsonb not null,
  turnos jsonb not null,
  analise jsonb,
  vendas jsonb,
  periodo_vendas jsonb not null
);
alter table public.escala_catalogo_lojas enable row level security;
revoke all on public.escala_catalogo_lojas from public, anon, authenticated;
grant select on public.escala_catalogo_lojas to authenticated;
drop policy if exists catalogo_por_loja on public.escala_catalogo_lojas;
create policy catalogo_por_loja on public.escala_catalogo_lojas
  for select to authenticated using (escala_privado.pode_acessar(cod_loja));

commit;
