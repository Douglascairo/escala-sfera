begin;

create table if not exists public.escala_vendas_dia (
  cod_loja integer not null check (cod_loja > 0),
  data date not null,
  receita_liquido_menos_troca numeric(16, 2) not null,
  primary key (cod_loja, data)
);

create table if not exists public.escala_vendas_acessos (
  usuario uuid not null references auth.users(id) on delete cascade,
  cod_loja integer not null check (cod_loja > 0),
  primary key (usuario, cod_loja)
);

alter table public.escala_vendas_dia enable row level security;
alter table public.escala_vendas_acessos enable row level security;
revoke all on public.escala_vendas_dia, public.escala_vendas_acessos from public, anon, authenticated;
grant select on public.escala_vendas_dia, public.escala_vendas_acessos to authenticated;
grant select, insert, update, delete on public.escala_vendas_dia, public.escala_vendas_acessos to service_role;

drop policy if exists vendas_acessos_proprios on public.escala_vendas_acessos;
create policy vendas_acessos_proprios on public.escala_vendas_acessos
  for select to authenticated using (usuario = (select auth.uid()));

drop policy if exists vendas_lojas_autorizadas on public.escala_vendas_dia;
create policy vendas_lojas_autorizadas on public.escala_vendas_dia
  for select to authenticated using (
    exists (
      select 1 from public.escala_vendas_acessos acesso
      where acesso.usuario = (select auth.uid()) and acesso.cod_loja = escala_vendas_dia.cod_loja
    )
  );

create or replace function public.atualizar_escala_vendas(
  inicio date, fim date, lojas integer[], vendas jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  if inicio is null or fim is null or fim < inicio or fim - inicio > 31
    or coalesce(cardinality(lojas), 0) = 0 or coalesce(jsonb_typeof(vendas), '') <> 'array'
    or jsonb_array_length(vendas) = 0 then
    raise exception 'Lote de vendas inválido';
  end if;
  if exists (
    select 1 from jsonb_populate_recordset(null::public.escala_vendas_dia, vendas) linha
    where linha.cod_loja is null or not (linha.cod_loja = any(lojas))
      or linha.data is null or linha.data not between inicio and fim
  ) then
    raise exception 'Venda fora do recorte solicitado';
  end if;
  delete from public.escala_vendas_dia where data between inicio and fim and cod_loja = any(lojas);
  insert into public.escala_vendas_dia
    select * from jsonb_populate_recordset(null::public.escala_vendas_dia, vendas);
end;
$$;

revoke all on function public.atualizar_escala_vendas(date, date, integer[], jsonb) from public, anon, authenticated;
grant execute on function public.atualizar_escala_vendas(date, date, integer[], jsonb) to service_role;

commit;
