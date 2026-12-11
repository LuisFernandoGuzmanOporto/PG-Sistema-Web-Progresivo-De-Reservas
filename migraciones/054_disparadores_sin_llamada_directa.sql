-- ════════════════════════════════════════════════════════════════════════════
-- 054 · Los disparadores no se pueden llamar desde afuera
--
-- Las funciones de disparador (sumar puntos, avisar al complejo, validar una
-- reserva, numerarla…) corren solas cuando se guarda una fila. El asesor de
-- Supabase las marcaba porque igual figuraban como /rest/v1/rpc/… para el
-- visitante y el usuario con sesión. Llamarlas así fallaba, pero no tenían por
-- qué estar ahí.
--
-- Postgres revisa el permiso EXECUTE de un disparador solo al crearlo, no cada
-- vez que se dispara: quitarlo no cambia nada de lo que hace la base.
-- No borra datos.
-- ════════════════════════════════════════════════════════════════════════════

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as firma
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prorettype = 'trigger'::regtype
      and p.prosecdef
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
  end loop;
end;
$$;
