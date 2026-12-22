"""Confere se as duas fontes da escala já têm dados para uma data."""

import argparse
from datetime import date
import json
import os
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from google.cloud import bigquery

from sincronizar_mapa_calor import QUERY as QUERY_CUPONS
from sincronizar_vendas_ly import PROJECT, QUERY as QUERY_VENDAS, lojas_da_escala


def ja_publicado(dia):
    url = os.environ["SUPABASE_URL"].rstrip("/")
    secret = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    headers = {"apikey": secret}
    if not secret.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {secret}"
    params = urlencode({"select": "data", "data": f"eq.{dia}", "limit": 1})
    for tabela in ("escala_vendas_dia", "escala_cupons_dia"):
        request = Request(f"{url}/rest/v1/{tabela}?{params}", headers=headers)
        with urlopen(request, timeout=30) as response:
            if not json.load(response):
                return False
    return True


def registros_na_origem(client, dia, lojas):
    sql = f"""
      SELECT
        (SELECT COUNT(*) FROM ({QUERY_VENDAS})) AS vendas,
        (SELECT COUNT(*) FROM ({QUERY_CUPONS})) AS cupons
    """
    params = [
        bigquery.ScalarQueryParameter("inicio", "DATE", dia),
        bigquery.ScalarQueryParameter("fim", "DATE", dia),
        bigquery.ArrayQueryParameter("lojas", "INT64", lojas),
    ]
    config = bigquery.QueryJobConfig(query_parameters=params, use_query_cache=False)
    return next(iter(client.query(sql, job_config=config).result()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", required=True, type=date.fromisoformat)
    parser.add_argument("--pular-se-publicado", action="store_true")
    args = parser.parse_args()

    if args.pular_se_publicado and ja_publicado(args.data):
        print(f"{args.data}: as duas bases do Supabase já têm dados; atualização dispensada.")
        pronto = False
    else:
        client = bigquery.Client(project=PROJECT, location="US")
        resultado = registros_na_origem(client, args.data, lojas_da_escala())
        pronto = resultado.vendas > 0 and resultado.cupons > 0
        print(f"{args.data}: {resultado.vendas} lojas com receita, {resultado.cupons} com cupons.")
        if not pronto:
            print("Aguardando dados nas duas fontes. Nenhum registro será atualizado nesta execução.")

    if output_path := os.getenv("GITHUB_OUTPUT"):
        with open(output_path, "a", encoding="utf-8") as output:
            output.write(f"pronto={str(pronto).lower()}\n")


if __name__ == "__main__":
    main()
