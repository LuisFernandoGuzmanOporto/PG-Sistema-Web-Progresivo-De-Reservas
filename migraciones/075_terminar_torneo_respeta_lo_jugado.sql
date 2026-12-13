-- ─────────────────────────────────────────────────────────────────────────────
-- 075 · Al terminar un torneo: lo que ya se jugó no se toca
--
-- Prueba del torneo de cliente (13/12/2026). La 065 hacía al cerrar un torneo:
--   · fecha_fin = hoy (o la de inicio, si hoy es antes), si era más adelante;
--   · anular las horas de cancha del torneo de días que vienen;
--   · marcar los partidos sin jugar como no jugados o suspendidos.
-- Dos problemas:
--  1. Si los partidos se jugaron antes de su fecha (se cargaron por
--     adelantado), la fecha de fin quedaba ANTES de la final: el 27 con la
--     final el 28. Ahora no baja de la fecha del último partido jugado.
--  2. Si lo cierra un CLIENTE (el organizador de su torneo), no puede tocar
--     las reservas del complejo (RLS) y el «anular las horas que vienen» no
--     hacía nada, sin avisar: la cancha quedaba tomada para nadie. Ahora la
--     función corre con permisos propios (security definer). Quién puede
--     cerrar el torneo lo siguen decidiendo las reglas de torneos.
-- Tampoco se anula la hora de un día en que se jugó un partido.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function al_terminar_torneo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_hoy date := (now() at time zone 'America/La_Paz')::date;
  v_ultimo_jugado date;
begin
  if new.estado = 'finalizado' and old.estado is distinct from 'finalizado' then
    -- El día del último partido que se jugó
    select max((fecha_hora at time zone 'America/La_Paz')::date) into v_ultimo_jugado
      from partidos_torneo
     where torneo_id = new.id and estado = 'finalizado' and fecha_hora is not null;

    if new.fecha_fin is null or new.fecha_fin > v_hoy then
      new.fecha_fin := greatest(coalesce(new.fecha_inicio, v_hoy), v_hoy, coalesce(v_ultimo_jugado, v_hoy));
      -- nunca más allá de la que tenía
      if old.fecha_fin is not null and new.fecha_fin > old.fecha_fin then
        new.fecha_fin := old.fecha_fin;
      end if;
    end if;

    -- Las horas de días que vienen y en los que no se jugó nada, se liberan
    update reservas r set estado = 'cancelada'
     where r.torneo_id = new.id and r.origen = 'torneo' and r.fecha > v_hoy
       and r.estado in ('pendiente', 'confirmada')
       and not exists (
         select 1 from partidos_torneo p
          where p.torneo_id = new.id and p.estado = 'finalizado'
            and (p.fecha_hora at time zone 'America/La_Paz')::date = r.fecha);

    update partidos_torneo
       set estado = case estado when 'en_vivo' then 'suspendido' else 'no_jugado' end
     where torneo_id = new.id and estado in ('en_vivo', 'programado');
  end if;
  return new;
end;
$$;
