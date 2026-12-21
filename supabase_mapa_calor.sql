begin;

create table if not exists public.escala_cupons_dia (
  cod_loja integer not null check (cod_loja > 0),
  data date not null,
  horas jsonb not null check (jsonb_typeof(horas) = 'object' and horas <> '{}'::jsonb),
  primary key (cod_loja, data)
);

alter table public.escala_cupons_dia enable row level security;
revoke all on public.escala_cupons_dia from public, anon, authenticated;
grant select on public.escala_cupons_dia to authenticated;
grant select, insert, delete on public.escala_cupons_dia to service_role;

drop policy if exists cupons_lojas_autorizadas on public.escala_cupons_dia;
create policy cupons_lojas_autorizadas on public.escala_cupons_dia
  for select to authenticated using (
    exists (
      select 1 from public.escala_vendas_acessos acesso
      where acesso.usuario = (select auth.uid()) and acesso.cod_loja = escala_cupons_dia.cod_loja
    )
  );

create or replace function public.atualizar_escala_cupons(
  inicio date, fim date, lojas integer[], cupons jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  if inicio is null or fim is null or fim < inicio or fim - inicio > 31
    or coalesce(cardinality(lojas), 0) = 0 or coalesce(jsonb_typeof(cupons), '') <> 'array'
    or jsonb_array_length(cupons) = 0 then
    raise exception 'Lote de cupons inválido';
  end if;
  if exists (
    select 1 from jsonb_populate_recordset(null::public.escala_cupons_dia, cupons) dia
    where dia.cod_loja is null or not (dia.cod_loja = any(lojas))
      or dia.data is null or dia.data not between inicio and fim
      or exists (
        select 1 from jsonb_each(dia.horas) hora
        where hora.key !~ '^(0|[1-9]|1[0-9]|2[0-3])$'
          or jsonb_typeof(hora.value) <> 'number' or hora.value::text !~ '^[0-9]+$'
      )
  ) then
    raise exception 'Cupom fora do recorte ou formato esperado';
  end if;
  delete from public.escala_cupons_dia where data between inicio and fim and cod_loja = any(lojas);
  insert into public.escala_cupons_dia
    select * from jsonb_populate_recordset(null::public.escala_cupons_dia, cupons);
end;
$$;

create or replace function public.escala_mapa_calor(loja integer, data_ly date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with referencia as (
    select (current_timestamp at time zone 'America/Sao_Paulo')::date as hoje
  ), exato as (
    select horas from public.escala_cupons_dia, referencia
    where cod_loja = loja and data = data_ly and data < hoje
  ), historico as (
    select data, horas from public.escala_cupons_dia, referencia
    where cod_loja = loja and data >= hoje - 365 and data < hoje
      and extract(dow from data) = extract(dow from data_ly)
      and not exists (select 1 from exato)
  ), periodo as (
    select count(*) as dias, min(data) as inicio, max(data) as fim from historico
  ), total_hora as (
    select hora.key, sum(hora.value::numeric) as total
    from historico cross join lateral jsonb_each_text(horas) hora group by hora.key
  )
  select coalesce(
    (select jsonb_build_object('exato', true, 'horas', horas) from exato),
    (select jsonb_build_object(
      'exato', false, 'dias', dias, 'inicio', inicio, 'fim', fim,
      'horas', (select jsonb_object_agg(key, total / dias) from total_hora)
    ) from periodo where dias > 0)
  );
$$;

revoke all on function public.atualizar_escala_cupons(date, date, integer[], jsonb) from public, anon, authenticated;
grant execute on function public.atualizar_escala_cupons(date, date, integer[], jsonb) to service_role;
revoke all on function public.escala_mapa_calor(integer, date) from public, anon;
grant execute on function public.escala_mapa_calor(integer, date) to authenticated;

commit;
