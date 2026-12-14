-- Escala 5x2 Sfera: uma linha por loja (o que a gerente/supervisora editou)
create table if not exists escala_lojas (
  cod integer primary key,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table escala_lojas enable row level security;
drop policy if exists "allow_all" on escala_lojas;
create policy "allow_all" on escala_lojas for all using (true) with check (true);
-- atualização ao vivo entre computadores
do $$ begin
  alter publication supabase_realtime add table escala_lojas;
exception when duplicate_object then null; end $$;
