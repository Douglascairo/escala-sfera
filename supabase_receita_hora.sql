-- Migração aditiva: não altera tabelas de escala, cupons ou LY existentes.
BEGIN;
-- O carregador de serviço verifica os IDs do catálogo antes de gravar; sem acesso anônimo.
GRANT SELECT ON public.escala_catalogo_lojas TO service_role;
CREATE TABLE IF NOT EXISTS public.escala_receita_hora_dia (
  cod_loja integer NOT NULL CHECK(cod_loja>0),
  data date NOT NULL,
  horas jsonb NOT NULL CHECK(jsonb_typeof(horas)='object' AND horas <> '{}'::jsonb),
  PRIMARY KEY(cod_loja,data)
);
ALTER TABLE public.escala_receita_hora_dia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.escala_receita_hora_dia FROM public,anon,authenticated;
GRANT SELECT ON public.escala_receita_hora_dia TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.escala_receita_hora_dia TO service_role;
DROP POLICY IF EXISTS receita_hora_por_loja ON public.escala_receita_hora_dia;
CREATE POLICY receita_hora_por_loja ON public.escala_receita_hora_dia FOR SELECT TO authenticated USING(escala_privado.pode_acessar(cod_loja));
-- Contagem candidata de boletos tipo 4 (Boletos 2026), separada da série histórica anterior.
-- A contagem antiga permanece intacta para rollback/auditoria.
CREATE TABLE IF NOT EXISTS public.escala_cupons_tipo4_dia (
  cod_loja integer NOT NULL CHECK(cod_loja>0),
  data date NOT NULL,
  horas jsonb NOT NULL CHECK(jsonb_typeof(horas)='object' AND horas <> '{}'::jsonb),
  PRIMARY KEY(cod_loja,data)
);
ALTER TABLE public.escala_cupons_tipo4_dia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.escala_cupons_tipo4_dia FROM public,anon,authenticated;
GRANT SELECT ON public.escala_cupons_tipo4_dia TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.escala_cupons_tipo4_dia TO service_role;
DROP POLICY IF EXISTS cupons_tipo4_por_loja ON public.escala_cupons_tipo4_dia;
CREATE POLICY cupons_tipo4_por_loja ON public.escala_cupons_tipo4_dia FOR SELECT TO authenticated USING(escala_privado.pode_acessar(cod_loja));
-- RPC independente. Não retorna o histórico antigo somado por tipo de receita.
CREATE OR REPLACE FUNCTION public.escala_mapa_calor_com_receita(loja integer,data_ly date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH referencia AS (SELECT (current_timestamp AT TIME ZONE 'America/Sao_Paulo')::date AS hoje),
  exato AS (
    SELECT c.horas,r.horas AS receita FROM public.escala_cupons_tipo4_dia c
    LEFT JOIN public.escala_receita_hora_dia r USING(cod_loja,data),referencia
    WHERE c.cod_loja=loja AND c.data=data_ly AND c.data<hoje
  ), historico AS (
    SELECT c.data,c.horas,r.horas AS receita FROM public.escala_cupons_tipo4_dia c
    LEFT JOIN public.escala_receita_hora_dia r USING(cod_loja,data),referencia
    WHERE c.cod_loja=loja AND c.data>=DATE '2026-01-01' AND c.data<DATE '2027-01-01' AND c.data<hoje
      AND extract(dow FROM c.data)=extract(dow FROM data_ly) AND NOT EXISTS(SELECT 1 FROM exato)
  ), periodo AS (SELECT count(*) AS dias,count(receita) AS dias_receita,min(data) AS inicio,max(data) AS fim FROM historico),
  total_hora AS (SELECT hora.key,sum(hora.value::numeric) AS total FROM historico CROSS JOIN LATERAL jsonb_each_text(horas) hora GROUP BY hora.key),
  receita_hora AS (SELECT hora.key,sum(hora.value::numeric) AS total FROM historico CROSS JOIN LATERAL jsonb_each_text(receita) hora GROUP BY hora.key)
  SELECT coalesce(
    (SELECT jsonb_build_object('exato',true,'horas',horas,'receita',receita) FROM exato),
    (SELECT jsonb_build_object('exato',false,'dias',dias,'inicio',inicio,'fim',fim,
      'horas',(SELECT jsonb_object_agg(key,total/dias) FROM total_hora),
      'receita',CASE WHEN dias_receita=dias THEN (SELECT jsonb_object_agg(key,total/dias) FROM receita_hora) END
    ) FROM periodo WHERE dias>0)
  );
$$;
REVOKE ALL ON FUNCTION public.escala_mapa_calor_com_receita(integer,date) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.escala_mapa_calor_com_receita(integer,date) TO authenticated;
COMMIT;
