-- Aplicar em staging antes do novo JS. Não modifica registros existentes.
BEGIN;
CREATE OR REPLACE FUNCTION escala_privado.proteger_semanas_existentes()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF OLD.cod < -1000000 AND EXISTS (
    SELECT 1 FROM jsonb_each(coalesce(OLD.dados->'mensal','{}'::jsonb)) m
    WHERE jsonb_typeof(m.value->'semanas')='object' AND m.value->'semanas'<>'{}'::jsonb
  ) THEN
    IF NEW.dados->>'formato_semanal' IS DISTINCT FROM '1' OR EXISTS (
      SELECT 1 FROM jsonb_each(coalesce(OLD.dados->'mensal','{}'::jsonb)) m
      CROSS JOIN LATERAL jsonb_object_keys(CASE WHEN jsonb_typeof(m.value->'semanas')='object' THEN m.value->'semanas' ELSE '{}'::jsonb END) w(dom)
      WHERE NEW.dados->'mensal'->m.key->'semanas'->w.dom IS NULL
    ) THEN RAISE EXCEPTION 'Atualize a escala antes de salvar: há cabeçalhos semanais existentes' USING ERRCODE='40001'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS proteger_semanas_existentes ON public.escala_lojas;
CREATE TRIGGER proteger_semanas_existentes BEFORE UPDATE ON public.escala_lojas
FOR EACH ROW EXECUTE FUNCTION escala_privado.proteger_semanas_existentes();
REVOKE ALL ON FUNCTION escala_privado.proteger_semanas_existentes() FROM public,anon,authenticated;
-- Compare-and-set: uma sessão antiga não pode substituir uma versão mais recente.
CREATE OR REPLACE FUNCTION public.escala_salvar_recursos_semanais(registro integer, conteudo jsonb, versao timestamptz)
RETURNS timestamptz LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE nova timestamptz;
BEGIN
  IF registro >= -1000000 OR conteudo->>'formato_semanal' IS DISTINCT FROM '1'
     OR NOT escala_privado.pode_acessar(escala_privado.codigo_da_loja(registro))
     OR NOT escala_privado.registro_da_loja(registro,conteudo) THEN
    RAISE EXCEPTION 'Registro ou loja não autorizada' USING ERRCODE='42501';
  END IF;
  IF versao IS NULL THEN
    INSERT INTO public.escala_lojas(cod,dados,atualizado_em)
    VALUES(registro,conteudo,clock_timestamp()) ON CONFLICT(cod) DO NOTHING RETURNING atualizado_em INTO nova;
  ELSE
    UPDATE public.escala_lojas SET dados=conteudo,atualizado_em=clock_timestamp()
    WHERE cod=registro AND atualizado_em=versao RETURNING atualizado_em INTO nova;
  END IF;
  IF nova IS NULL THEN RAISE EXCEPTION 'Outra sessão alterou a escala; recarregue antes de editar' USING ERRCODE='40001'; END IF;
  RETURN nova;
END;
$$;
REVOKE ALL ON FUNCTION public.escala_salvar_recursos_semanais(integer,jsonb,timestamptz) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.escala_salvar_recursos_semanais(integer,jsonb,timestamptz) TO authenticated;
COMMIT;
