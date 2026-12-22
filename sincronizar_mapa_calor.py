"""Atualiza os cupons por loja, data e hora usados no mapa de calor da escala."""

import argparse
from datetime import date, datetime, timedelta
import json
import os
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from google.cloud import bigquery

from sincronizar_vendas_ly import PROJECT, lojas_da_escala


QUERY = """
  WITH por_hora AS (
    SELECT CASE cod_pdv WHEN 25321 THEN 21484 WHEN 25236 THEN 23453 ELSE cod_pdv END AS cod_loja,
      dt_venda AS data,
      hr_venda AS hora, SUM(qt_boletos) AS cupons
    FROM `grupo-boticario-501814.gb_dados_cp19825.vw_franqueado_vendas_hora_cp19825`
    WHERE dt_venda BETWEEN @inicio AND @fim
      AND (cod_pdv IN UNNEST(@lojas)
        OR (cod_pdv = 25321 AND 21484 IN UNNEST(@lojas))
        OR (cod_pdv = 25236 AND 23453 IN UNNEST(@lojas)))
      AND CASE cod_pdv
        WHEN 21484 THEN dt_venda < DATE '2026-10-23'
        WHEN 25321 THEN dt_venda >= DATE '2026-10-23'
      WHEN 23453 THEN dt_venda < DATE '2026-09-29'
      WHEN 25236 THEN dt_venda >= DATE '2026-09-29'
        ELSE TRUE
      END
      AND cod_canal_venda = 'LOJ'
      AND cod_unidade = IF(cod_pdv = 910595, 'QDB', 'BOT')
      AND hr_venda BETWEEN 0 AND 23 AND qt_boletos > 0
    GROUP BY 1, 2, 3
  )
  SELECT cod_loja, data,
    ARRAY_AGG(STRUCT(hora, cupons) ORDER BY hora) AS horas
  FROM por_hora
  GROUP BY cod_loja, data
"""


def main():
    ontem = datetime.now(ZoneInfo("America/Sao_Paulo")).date() - timedelta(days=1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inicio", type=date.fromisoformat, default=ontem-timedelta(days=13))
    parser.add_argument("--fim", type=date.fromisoformat, default=ontem)
    parser.add_argument("--conferir", action="store_true", help="Consulta o BigQuery sem gravar no Supabase.")
    args = parser.parse_args()
    if args.inicio > args.fim or args.fim > ontem:
        parser.error("use um intervalo válido, encerrado até ontem")

    lojas = lojas_da_escala()
    if not args.conferir:
        endpoint = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/rpc/atualizar_escala_cupons"
        secret = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        headers = {"Content-Type": "application/json", "apikey": secret}
        if not secret.startswith("sb_secret_"):
            headers["Authorization"] = f"Bearer {secret}"

    client = bigquery.Client(project=PROJECT, location="US")
    inicio = args.inicio
    while inicio <= args.fim:
        fim = min(inicio + timedelta(days=30), args.fim)
        parametros = [
            bigquery.ScalarQueryParameter("inicio", "DATE", inicio),
            bigquery.ScalarQueryParameter("fim", "DATE", fim),
            bigquery.ArrayQueryParameter("lojas", "INT64", lojas),
        ]
        rows = client.query(QUERY, job_config=bigquery.QueryJobConfig(query_parameters=parametros)).result()
        cupons = [
            {"cod_loja": row.cod_loja, "data": row.data.isoformat(),
             "horas": {str(hora["hora"]): hora["cupons"] for hora in row.horas}}
            for row in rows
        ]
        if not cupons:
            raise RuntimeError(f"Nenhum registro em {inicio} a {fim}.")
        if not args.conferir:
            body = json.dumps({"inicio": inicio.isoformat(), "fim": fim.isoformat(),
                               "lojas": lojas, "cupons": cupons}).encode()
            with urlopen(Request(endpoint, data=body, headers=headers, method="POST"), timeout=60):
                pass
        print(f"{inicio} a {fim} · {len(cupons)} registros")
        inicio = fim + timedelta(days=1)


if __name__ == "__main__":
    main()
