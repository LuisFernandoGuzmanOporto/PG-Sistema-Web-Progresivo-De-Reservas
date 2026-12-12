-- ─────────────────────────────────────────────────────────────────────────────
-- 065 · Un torneo cerrado no deja partidos «en vivo» ni «programados»
--
-- Qué pasó (revisión del 11/12/2026): la Copa Vértice Wally, la Copa Sportika
-- Fútbol 2025 y la Copa Prueba Sportika se dieron por terminadas con partidos
-- abiertos. Los resultados seguían diciendo «🔴 EN VIVO» semanas después y los
-- no jugados, «Programado». Se cerraron a mano desde la base (revisión del
-- superadministrador), y nada en la base obligaba a cerrar sus partidos.
--
-- Ahora la regla vive en la base, la cierre quien la cierre:
--   1. Dos estados nuevos para un partido: 'suspendido' (empezó y no se
--      terminó) y 'no_jugado' (nunca empezó).
--   2. Al pasar un torneo a 'finalizado', en la misma operación, lo que estaba
--      'en_vivo' queda 'suspendido' y lo 'programado', 'no_jugado'.
--   3. Con el torneo cerrado, sus partidos y sus goles/tarjetas ya no se
--      pueden cambiar ni reabrir (así se reabrió uno el 13/11 y quedó abierto).
--   4. Se corrigen los tres torneos que ya estaban así. No se borra nada: solo
--      cambia el estado de esos partidos; marcadores y eventos quedan iguales.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Los estados nuevos
alter table public.partidos_torneo drop constraint if exists partidos_torneo_estado_check;
alter table public.partidos_torneo add constraint partidos_torneo_estado_check
  check (estado = any (array['programado', 'en_vivo', 'finalizado', 'suspendido', 'no_jugado']));

-- 2. Al cerrar el torneo se cierran sus partidos (el disparador ya existía:
--    ajustaba la fecha de fin y soltaba las jornadas que quedaban)
create or replace function public.al_terminar_torneo()
returns trigger language plpgsql set search_path to 'public' as $function$
declare
  v_hoy date := (now() at time zone 'America/La_Paz')::date;
begin
  if new.estado = 'finalizado' and old.estado is distinct from 'finalizado' then
    -- Terminó antes de lo previsto: la fecha de fin es la de hoy
    if new.fecha_fin is null or new.fecha_fin > v_hoy then
      new.fecha_fin := greatest(coalesce(new.fecha_inicio, v_hoy), v_hoy);
    end if;
    -- Y las jornadas que quedaban dejan de ocupar la cancha
    update reservas set estado = 'cancelada'
     where torneo_id = new.id and origen = 'torneo' and fecha > v_hoy
       and estado in ('pendiente', 'confirmada');
    -- Ningún partido queda «en vivo» ni «programado» en un torneo cerrado.
    -- Corre antes de guardar el torneo (BEFORE): el candado del punto 3 todavía
    -- lo ve abierto y deja hacer este cambio.
    update partidos_torneo
       set estado = case estado when 'en_vivo' then 'suspendido' else 'no_jugado' end
     where torneo_id = new.id and estado in ('en_vivo', 'programado');
  end if;
  return new;
end;
$function$;

-- 3. Candado: un torneo cerrado no se toca
create or replace function public.torneo_cerrado_no_se_toca()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_torneo uuid;
begin
  -- Los arreglos desde el editor SQL (sin sesión) pasan, como en las demás reglas
  if auth.uid() is null then
    return new;
  end if;

  if tg_table_name = 'partidos_torneo' then
    v_torneo := new.torneo_id;
  else
    select torneo_id into v_torneo from partidos_torneo where id = new.partido_id;
  end if;

  if exists (select 1 from torneos where id = v_torneo and estado = 'finalizado') then
    raise exception 'Ese torneo ya terminó: sus partidos y resultados ya no se pueden cambiar.';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_torneo_cerrado on public.partidos_torneo;
create trigger trg_torneo_cerrado before insert or update on public.partidos_torneo
  for each row execute function public.torneo_cerrado_no_se_toca();

drop trigger if exists trg_torneo_cerrado on public.eventos_partido;
create trigger trg_torneo_cerrado before insert or update on public.eventos_partido
  for each row execute function public.torneo_cerrado_no_se_toca();

-- 4. Los torneos que ya quedaron cerrados con partidos abiertos
update public.partidos_torneo p
   set estado = case p.estado when 'en_vivo' then 'suspendido' else 'no_jugado' end
  from public.torneos t
 where t.id = p.torneo_id and t.estado = 'finalizado'
   and p.estado in ('en_vivo', 'programado');
