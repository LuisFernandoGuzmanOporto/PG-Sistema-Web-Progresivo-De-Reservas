-- ─────────────────────────────────────────────────────────────────────────────
-- 076 · «En vivo» al instante
--
-- La pantalla «En vivo» volvía a leer los partidos cada 15 segundos. Fernando
-- (13/12/2026): «por algo es en vivo», tiene que actualizarse al toque, sin
-- tocar nada. Con esto la base avisa a la pantalla cada vez que la mesa
-- cambia un partido o anota un evento (Supabase Realtime), y la pantalla lo
-- vuelve a leer en ese momento. Los 15 segundos quedan de respaldo por si se
-- corta la conexión.
--
-- Las dos tablas ya las puede leer cualquiera (partidos_lectura y
-- eventos_lectura): esto no abre nada nuevo.
-- ─────────────────────────────────────────────────────────────────────────────

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'partidos_torneo') then
    alter publication supabase_realtime add table partidos_torneo;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'eventos_partido') then
    alter publication supabase_realtime add table eventos_partido;
  end if;
end $$;
