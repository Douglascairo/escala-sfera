"""Atualiza os valores diários da escala a partir da receita validada na Bússola."""

import argparse
from datetime import date, timedelta
import json
import os
from pathlib import Path
import re
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from datetime import datetime

from google.cloud import bigquery


PROJECT = "grupo-boticario-501814"
QUERY = """
  WITH vendas AS (
    SELECT
      CASE cod_pdv WHEN 25321 THEN 21484 WHEN 25236 THEN 23453 ELSE cod_pdv END AS cod_loja,
      dt_venda AS data,
      CAST(vlr_receita AS NUMERIC) AS receita
    FROM `grupo-boticario-501814.gb_dados_cp19825.vw_gi_receita_consultor_cp19825`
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
      AND cod_tipo_receita = '3'
  )
  SELECT cod_loja, data, ROUND(SUM(receita), 2) AS receita_liquido_menos_troca
  FROM vendas
  GROUP BY cod_loja, data
  HAVING COUNT(receita) > 0
"""


def lojas_da_escala():
    html = Path(__file__).with_name("index.html").read_text(encoding="utf-8")
    lojas = json.loads(re.search(r"^const LOJAS=(\[.*\]);$", html, re.MULTILINE)[1])
    novas = re.search(r"^\s*const NOVAS=\{([^;]*)\};", html, re.MULTILINE)[1]
    return sorted({loja["cod"] for loja in lojas} | {int(cod) for cod in re.findall(r"\bcod\s*:\s*(\d+)", novas)})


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
        endpoint = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/rpc/atualizar_escala_vendas"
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
        vendas = [
            {"cod_loja": row.cod_loja, "data": row.data.isoformat(),
             "receita_liquido_menos_troca": str(row.receita_liquido_menos_troca)}
            for row in rows
        ]
        if not vendas:
            raise RuntimeError(f"Nenhum registro em {inicio} a {fim}.")
        if not args.conferir:
            body = json.dumps({"inicio": inicio.isoformat(), "fim": fim.isoformat(),
                               "lojas": lojas, "vendas": vendas}).encode()
            with urlopen(Request(endpoint, data=body, headers=headers, method="POST"), timeout=60):
                pass
        print(f"{inicio} a {fim} · {len(vendas)} registros")
        inicio = fim + timedelta(days=1)


if __name__ == "__main__":
    main()
