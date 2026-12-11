-- ════════════════════════════════════════════════════════════════════════════
-- 053 · Seguridad y velocidad de la base (avisos del asesor de Supabase)
--
-- No borra datos ni cambia quién puede ver o escribir qué. Son cuatro ajustes:
--
-- 1. Siete funciones auxiliares no fijaban su search_path. Si alguien creara
--    una tabla o función con el mismo nombre en otro esquema, podría colarse
--    dentro de ellas. Ahora buscan solo en public.
--
-- 2. Veinticuatro llaves foráneas no tenían índice. Al borrar o filtrar por
--    esas columnas (el capitán de un equipo, la cancha de un partido, quién
--    confirmó una reserva) la base recorría la tabla entera.
--
-- 3. Treinta y cinco reglas de acceso (RLS) llamaban a auth.uid() una vez por
--    cada fila. Envuelta en (select auth.uid()) se calcula una sola vez por
--    consulta: la regla es la misma, solo que más rápida.
--
-- 4. Tres funciones que solo sirven con sesión iniciada (canjear una
--    recompensa, revisar un código de canje, guardar el teléfono para los
--    avisos) se podían llamar sin sesión. Por dentro ya rechazaban al
--    anónimo; ahora ni siquiera se le deja llamarlas.
--
-- Lo que NO se toca, a propósito:
--   · Las funciones que usan las reglas de acceso (es_superadmin,
--     administra_empresa, organiza_torneo…) siguen abiertas al anónimo: las
--     reglas de las tablas públicas (torneos, complejos) las llaman también
--     cuando el visitante no inició sesión. Quitarlas rompería esas pantallas.
--   · Las vistas SECURITY DEFINER (horarios_ocupados, perfiles_publicos…)
--     existen justamente para mostrar datos públicos sin abrir las tablas.
--   · Juntar las reglas permisivas repetidas: es solo velocidad y un error ahí
--     podría abrir o cerrar datos de más.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · search_path fijo
alter function uuid_seguro(text)                        set search_path = public;
alter function update_updated_at()                      set search_path = public;
alter function cuando(date, time)                       set search_path = public;
alter function plata(numeric)                           set search_path = public;
alter function version_esquema()                        set search_path = public;
alter function dia_corto(date)                          set search_path = public;
alter function fin_de_reserva(date, time, time)         set search_path = public;

-- 2 · Índices para las llaves foráneas que no tenían
do $$
declare
  r record;
  nombre text;
begin
  for r in
    select c.conrelid::regclass as tabla, c.conname,
           string_agg(quote_ident(a.attname), ', ' order by k.ord) as columnas
    from pg_constraint c
    cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
    where c.contype = 'f'
      and c.connamespace = 'public'::regnamespace
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid
          and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] = c.conkey
      )
    group by c.conrelid, c.conname
  loop
    nombre := 'idx_' || replace(r.conname, '_fkey', '');
    execute format('create index if not exists %I on %s (%s)', nombre, r.tabla, r.columnas);
  end loop;
end;
$$;

-- 3 · auth.uid() una vez por consulta en las reglas de acceso
do $$
declare
  r record;
  usando text;
  chequeo text;
  sentencia text;
begin
  for r in
    select tablename, policyname, cmd, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (qual ~ 'auth\.uid\(\)' or with_check ~ 'auth\.uid\(\)')
  loop
    usando  := replace(replace(r.qual,       '( SELECT auth.uid() AS uid)', 'auth.uid()'), 'auth.uid()', '(select auth.uid())');
    chequeo := replace(replace(r.with_check, '( SELECT auth.uid() AS uid)', 'auth.uid()'), 'auth.uid()', '(select auth.uid())');
    sentencia := format('alter policy %I on public.%I', r.policyname, r.tablename);
    if usando is not null then
      sentencia := sentencia || ' using (' || usando || ')';
    end if;
    if chequeo is not null then
      sentencia := sentencia || ' with check (' || chequeo || ')';
    end if;
    execute sentencia;
  end loop;
end;
$$;

-- 4 · Funciones que exigen sesión: fuera el anónimo
revoke execute on function canjear_recompensa(uuid)                       from public, anon;
revoke execute on function revisar_codigo_canje(text, uuid)               from public, anon;
revoke execute on function guardar_suscripcion_push(text, text, text, text) from public, anon;
grant  execute on function canjear_recompensa(uuid)                       to authenticated;
grant  execute on function revisar_codigo_canje(text, uuid)               to authenticated;
grant  execute on function guardar_suscripcion_push(text, text, text, text) to authenticated;
