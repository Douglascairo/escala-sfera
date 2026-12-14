# Escala 5×2 — Sfera Multifranquias

Painel de escala 5×2 (42h semanais) das lojas O Boticário da Sfera.

- **Link das gerentes:** https://douglascairo.github.io/escala-sfera/
- **Página:** `index.html` (arquivo único: HTML + CSS + JS)
- **Dados:** Supabase, projeto `visitas-sfera-v2`, tabela `escala_lojas` (estrutura em `supabase_escala.sql`)

## Como colaborar

1. Antes de começar: `git pull`
2. Edite o `index.html` e teste no navegador.
3. Ao terminar: `git add`, `git commit` e `git push`. O GitHub Pages publica em ~1 minuto.

## Cuidados com os dados

- Cada loja tem uma linha com `cod` = código da loja.
- Linhas com `cod` negativo (`-(1000000 + código)`) guardam a configuração mensal, férias/banco de horas e intervalos. **Não apagar.**
- Funções novas que guardem dados devem acrescentar campos, sem mudar o formato do que já existe.
- Antes de mudar como os dados são salvos, faça um backup só de leitura da tabela.
- Regras de negócio validadas: 42h/semana (DOM→SÁB), folga só SEG–QUI, mínimo 2 por turno em lojas com mais de 4 pessoas, domingos intercalados (gerente no domingo com menos consultoras), intervalo CLT (até 4h sem; 4–6h 15 min; acima de 6h almoço da loja, 1h a 2h).
