begin;

-- O link público da escala pode consultar os indicadores agregados.
-- As permissões de gravação e as tabelas da escala e de acessos seguem separadas.
grant select on public.escala_vendas_dia, public.escala_cupons_dia to anon;
grant execute on function public.escala_mapa_calor(integer, date) to anon;

drop policy if exists vendas_leitura_publica on public.escala_vendas_dia;
create policy vendas_leitura_publica on public.escala_vendas_dia
  for select to anon, authenticated
  using (data < (current_timestamp at time zone 'America/Sao_Paulo')::date);

drop policy if exists cupons_leitura_publica on public.escala_cupons_dia;
create policy cupons_leitura_publica on public.escala_cupons_dia
  for select to anon, authenticated
  using (data < (current_timestamp at time zone 'America/Sao_Paulo')::date);

commit;
