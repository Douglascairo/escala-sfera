begin;

create or replace function escala_privado.codigo_da_loja(registro integer)
returns bigint language sql immutable strict set search_path = '' as $$
  select case
    when registro > 0 then registro::bigint
    when registro < -1000000 then -registro::bigint - 1000000
  end;
$$;
revoke all on function escala_privado.codigo_da_loja(integer) from public, anon;
grant execute on function escala_privado.codigo_da_loja(integer) to authenticated;

create or replace function escala_privado.registro_da_loja(registro integer, conteudo jsonb)
returns boolean language sql immutable strict set search_path = '' as $$
  select jsonb_typeof(conteudo) = 'object' and case when registro < 0 then
    coalesce(conteudo->>'tipo' = 'config_mensal_v2'
      and conteudo->>'cod_loja' = escala_privado.codigo_da_loja(registro)::text, false)
  else not exists (
    select 1 from unnest(array['ovr', 'ext']) as c(campo)
    where case
      when conteudo->campo is null then false
      when jsonb_typeof(conteudo->campo) <> 'object' then true
      else exists (
        select 1 from jsonb_object_keys(conteudo->campo) as ch(chave)
        where split_part(chave, '|', 2) <> registro::text
      )
    end
  ) end;
$$;
revoke all on function escala_privado.registro_da_loja(integer, jsonb) from public, anon;
grant execute on function escala_privado.registro_da_loja(integer, jsonb) to authenticated;

drop policy if exists "allow_all" on public.escala_lojas;
drop policy if exists escala_ler_loja on public.escala_lojas;
drop policy if exists escala_inserir_loja on public.escala_lojas;
drop policy if exists escala_atualizar_loja on public.escala_lojas;
revoke all on public.escala_lojas from public, anon, authenticated;
grant select, insert, update on public.escala_lojas to authenticated;

create policy escala_ler_loja on public.escala_lojas for select to authenticated
  using (escala_privado.pode_acessar(escala_privado.codigo_da_loja(cod)));
create policy escala_inserir_loja on public.escala_lojas for insert to authenticated
  with check (escala_privado.pode_acessar(escala_privado.codigo_da_loja(cod))
    and escala_privado.registro_da_loja(cod, dados));
create policy escala_atualizar_loja on public.escala_lojas for update to authenticated
  using (escala_privado.pode_acessar(escala_privado.codigo_da_loja(cod)))
  with check (escala_privado.pode_acessar(escala_privado.codigo_da_loja(cod))
    and escala_privado.registro_da_loja(cod, dados));

drop policy if exists vendas_leitura_publica on public.escala_vendas_dia;
drop policy if exists vendas_lojas_autorizadas on public.escala_vendas_dia;
drop policy if exists cupons_leitura_publica on public.escala_cupons_dia;
drop policy if exists cupons_lojas_autorizadas on public.escala_cupons_dia;
revoke select on public.escala_vendas_dia, public.escala_cupons_dia from public, anon;
revoke execute on function public.escala_mapa_calor(integer, date) from public, anon;
create policy vendas_lojas_autorizadas on public.escala_vendas_dia
  for select to authenticated using (escala_privado.pode_acessar(cod_loja));
create policy cupons_lojas_autorizadas on public.escala_cupons_dia
  for select to authenticated using (escala_privado.pode_acessar(cod_loja));

commit;
