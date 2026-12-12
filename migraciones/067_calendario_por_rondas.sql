-- ─────────────────────────────────────────────────────────────────────────────
-- 067 · Calendario por rondas de un torneo
--
-- Antes un torneo reservaba el mismo bloque de horas en todas sus jornadas,
-- aunque en una eliminación cada ronda tiene la mitad de partidos que la
-- anterior: se pagaban horas que nadie usaba. Ahora cada etapa (fecha de la
-- liga o de grupos, octavos, cuartos, semifinales, final) reserva solo las
-- horas de sus partidos (src/lib/calendario.js). Pedido de Fernando,
-- revisión del 11/12/2026.
--
--   · torneos.calendario: los días de juego de cada etapa, con sus horas y
--     cuántos partidos entran. Con él se pone la hora de cada partido, también
--     de las llaves que todavía no existen («Cuartos 3 · sáb 19, 10:00»).
--   · torneos.horas_por_partido: 1 o 2 horas de cancha por partido.
--   · ajustar_jornadas_torneo(): al sortear se sabe cuántos equipos y grupos
--     hay de verdad. Las horas que sobran se sueltan (la reserva se achica o
--     se cancela). Nunca agrega horas: lo que no entra se avisa en pantalla.
--     Si el torneo es de un cliente, el complejo recibe un aviso.
-- Los torneos anteriores no tienen calendario y siguen funcionando igual.
-- No borra ni cambia datos existentes.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.torneos add column if not exists calendario jsonb;
alter table public.torneos add column if not exists horas_por_partido smallint not null default 1;
alter table public.torneos drop constraint if exists torneos_horas_por_partido_check;
alter table public.torneos add constraint torneos_horas_por_partido_check check (horas_por_partido between 1 and 3);

create or replace function public.ajustar_jornadas_torneo(p_torneo uuid, p_calendario jsonb)
returns numeric language plpgsql security definer set search_path to 'public' as $function$
declare
  v_t        torneos%rowtype;
  r          record;
  f          jsonb;
  v_fin      time;
  v_antes    numeric;
  v_despues  numeric;
  v_soltadas numeric := 0;
begin
  select * into v_t from torneos where id = p_torneo;
  if not found then
    raise exception 'Ese torneo no existe';
  end if;
  if not (organiza_torneo(p_torneo) or trabaja_en_empresa(v_t.empresa_id) or es_superadmin()) then
    raise exception 'Solo quien organiza el torneo puede ajustar su calendario';
  end if;
  if jsonb_typeof(p_calendario) is distinct from 'array' then
    raise exception 'El calendario no es válido';
  end if;

  for r in select * from reservas
            where torneo_id = p_torneo and origen = 'torneo'
              and estado in ('pendiente', 'confirmada')
  loop
    f := null;
    select x into f from jsonb_array_elements(p_calendario) x
     where (x->>'fecha')::date = r.fecha and (x->>'horaInicio')::time = r.hora_inicio
     limit 1;

    v_antes := extract(epoch from (fin_de_reserva(r.fecha, r.hora_inicio, r.hora_fin) - (r.fecha + r.hora_inicio))) / 3600;

    if f is null or coalesce((f->>'partidos')::int, 0) <= 0 then
      -- Ese día ya no se juega nada: la cancha queda libre para otros
      update reservas set estado = 'cancelada' where id = r.id;
      v_soltadas := v_soltadas + v_antes;
    else
      v_fin := case when f->>'horaFin' in ('24:00', '00:00') then time '00:00' else (f->>'horaFin')::time end;
      v_despues := extract(epoch from (fin_de_reserva(r.fecha, r.hora_inicio, v_fin) - (r.fecha + r.hora_inicio))) / 3600;
      -- Solo se achica: nunca se toman horas que no estaban reservadas
      if v_despues > 0 and v_despues < v_antes then
        update reservas
           set hora_fin = v_fin,
               monto_total = round(monto_total * v_despues / v_antes, 2)
         where id = r.id;
        v_soltadas := v_soltadas + (v_antes - v_despues);
      end if;
    end if;
  end loop;

  update torneos set calendario = p_calendario where id = p_torneo;

  if v_soltadas > 0 and v_t.creador_tipo = 'cliente' then
    perform avisar_al_complejo(v_t.empresa_id, 'reservas_confirmar', 'torneo',
      'Un torneo soltó horas de cancha',
      v_t.nombre || ': al sortear quedaron libres ' || trim(to_char(v_soltadas, 'FM999990')) ||
      ' horas de cancha que ya no se van a usar. Revisa si corresponde devolver esa parte del pago.',
      '/admin/torneos');
  end if;

  return v_soltadas;
end;
$function$;

revoke all on function public.ajustar_jornadas_torneo(uuid, jsonb) from public, anon;
grant execute on function public.ajustar_jornadas_torneo(uuid, jsonb) to authenticated;
