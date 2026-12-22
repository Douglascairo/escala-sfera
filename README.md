# Escala 5×2 — Sfera Multifranquias

Painel de escala 5×2 (42h semanais) das lojas O Boticário da Sfera.

- **Link das gerentes:** https://douglascairo.github.io/escala-sfera/
- **Página:** `index.html` (arquivo único: HTML + CSS + JS)
- **Dados:** Supabase, projeto `visitas-sfera-v2`, tabela `escala_lojas` (estrutura em `supabase_escala.sql`)

## Como colaborar

1. Antes de começar: `git pull`
2. Edite o `index.html` e teste no navegador.
3. Ao terminar: `git add`, `git commit` e `git push`. O GitHub Pages publica em ~1 minuto.

## Mapa de calor e LY

No calendário mensal, o valor de **Líquido − troca LY** aparece abaixo de cada
data. Clique no dia para abrir o mapa da loja e conferir a data de referência.
O mapa prioriza os cupons por hora da data LY e usa a média histórica daquele
dia da semana quando falta esse detalhamento. As faixas com menor volume
registrado ajudam a planejar almoço e lanche dentro do horário da escala. O
botão com lápis abre o editor de horário, carga e feriado.

Para visualizar o LY, entre com o e-mail cadastrado em **Entrar para ver LY**.
A escala consulta automaticamente as lojas autorizadas e as datas visíveis.
O LY usa a data selecionada menos 364 dias, inclusive nas semanas que cruzam
meses ou anos.

O mesmo acesso libera o mapa de calor da loja automaticamente. Se houver
cupons da data LY, o mapa abre com esse detalhe. Se faltar, usa os últimos
365 dias completos para calcular a média do mesmo dia da semana.

### Atualização automática do mapa de calor

- Depois de aplicar `supabase_vendas.sql`, aplique `supabase_mapa_calor.sql`
  para criar a base de cupons. Ela usa as permissões por loja já configuradas
  para o LY.
- No mesmo executor da carga do LY, rode
  `python sincronizar_mapa_calor.py --inicio 2025-11-30` para a carga inicial.
  Agende a execução diária sem argumentos após a atualização do BigQuery.
  O script revisa os últimos 14 dias completos. Use `--conferir` para
  consultar sem gravar, ou `--inicio` e `--fim` para reprocessar um período.
- A base de cupons usa `vw_franqueado_vendas_hora_cp19825`, canal `LOJ` e
  unidade `BOT`, com unidade `QDB` para o PDV 910595. O GitHub Pages recebe
  só o código da escala.

### Atualização automática do LY

1. Aplique `supabase_vendas.sql` no projeto Supabase da escala. Cadastre os
   usuários em Supabase Auth, autorize o endereço da escala como redirecionamento
   de login e cadastre cada par `usuario` (UUID do Supabase Auth) e `cod_loja`
   em `escala_vendas_acessos`. Autorize as supervisoras nas lojas que atendem.
2. No executor do agendamento, instale `google-cloud-bigquery` e use uma
   identidade do Google Cloud com acesso de leitura à origem e permissão
   para executar consultas. Configure `SUPABASE_URL` e
   `SUPABASE_SERVICE_ROLE_KEY` nesse executor.
3. Execute a carga inicial com
   `python sincronizar_vendas_ly.py --inicio 2025-11-30`. Com `--conferir`,
   o script apenas consulta o BigQuery. Agende a execução diária, sem
   argumentos, depois da atualização da origem. Ela revisa os últimos
   14 dias completos. Para corrigir um período mais antigo, informe
   `--inicio` e `--fim`.

A origem é `vw_gi_receita_consultor_cp19825`, filtrada por tipo de receita 3,
canal `LOJ` e unidade `BOT`, com unidade `QDB` para o PDV 910595 e soma
de `vlr_receita` por loja e data.
A conferência cobriu 20 lojas do recorte da Bússola de 01/12/2026 a
16/12/2026, com LY de 02/12/2025 a 17/12/2025. Os 39 valores exibidos
bateram na precisão do relatório. Valença também ficou sem LY nas duas
fontes. A 3R Galeria tem dados no código 21484 até 22/10/2026 e no 25321
a partir de 23/10/2026. A carga mantém o código 21484, usado na escala.
Caratinga Olegário usa o código 25236 a partir de 29/09/2026 nas fontes.
A carga reúne os dois períodos sob o código 23453, usado na escala.

### Atualização agendada dos indicadores

O workflow **Atualizar indicadores da escala** roda na `main` às 6h20 e
repete de hora em hora até 11h20 (São Paulo). Cada tentativa procura dados de
ontem nas duas fontes do BigQuery antes de atualizar. Se uma fonte ainda não
tiver registros para a data, não há gravação. Se as duas bases do Supabase já
tiverem registros para a data, as tentativas restantes dispensam a carga.

A aba Actions também permite executar manualmente para uma data encerrada,
no formato `AAAA-MM-DD`. O processo de origem pode disparar a mesma carga
com `repository_dispatch` do tipo `carga-bigquery-concluida` e
`client_payload.data` nesse formato.

Configure as variáveis `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`
e `SUPABASE_URL`, e o segredo `SUPABASE_SERVICE_ROLE_KEY` no GitHub Actions.
A identidade do Google Cloud precisa consultar as duas fontes no BigQuery.
O vínculo OIDC deve aceitar apenas o repositório e a branch `main`.

## Cuidados com os dados

- Cada loja tem uma linha com `cod` = código da loja.
- Linhas com `cod` negativo (`-(1000000 + código)`) guardam a configuração mensal, férias/banco de horas e intervalos. **Não apagar.**
- Funções novas que guardem dados devem acrescentar campos, sem mudar o formato do que já existe.
- Antes de mudar como os dados são salvos, faça um backup só de leitura da tabela.
- Regras de negócio validadas: 42h/semana (DOM→SÁB), folga só SEG–QUI, mínimo 2 por turno em lojas com mais de 4 pessoas, domingos intercalados (gerente no domingo com menos consultoras), intervalo CLT (até 4h sem; 4–6h 15 min; acima de 6h almoço da loja, 1h a 2h).
