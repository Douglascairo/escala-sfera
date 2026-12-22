begin;

-- Mantém a data LY exata e usa o ano civil de 2026 para a média de referência.
create or replace function public.escala_mapa_calor(loja integer, data_ly date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with referencia as (
    select (current_timestamp at time zone 'America/Sao_Paulo')::date as hoje
  ), exato as (
    select horas from public.escala_cupons_dia, referencia
    where cod_loja = loja and data = data_ly and data < hoje
  ), historico as (
    select data, horas from public.escala_cupons_dia, referencia
    where cod_loja = loja and data >= date '2026-01-01'
      and data < date '2027-01-01' and data < hoje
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

commit;
