-- ─────────────────────────────────────────────────────────────────────────────
-- 072 · Los avisos del pedido de cancha de un torneo de cliente
--
-- 1. Un torneo por rondas no guarda días de la semana (cada etapa tiene su
--    fecha), y el aviso al administrador decía «quiere la cancha todos los
--    días». Ahora dice las fechas: «del 27/03 al 28/03, por rondas».
-- 2. Al aprobar, al organizador se le decía «Ya puedes abrir las
--    inscripciones», pero se abren solas al aprobar: ahora dice que los
--    equipos ya pueden inscribirse.
-- (Prueba del torneo de cliente, 13/12/2026.)
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function notificar_solicitud_cancha()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t record;
  nombre_cancha text;
  dias_texto text;
  cuando text;
begin
  select nombre, creador_id, calendario, fecha_inicio, fecha_fin into t
    from torneos where id = new.torneo_id;
  select nombre into nombre_cancha from canchas where id = new.cancha_id;

  select string_agg(case d when 'Mie' then 'Mié' when 'Sab' then 'Sáb' else d end, ', '
                    order by array_position(array['Lun','Mar','Mie','Jue','Vie','Sab','Dom'], d))
    into dias_texto
    from unnest(coalesce(new.dias, '{}')) as d;

  cuando := case
    when t.calendario is not null and jsonb_typeof(t.calendario) = 'array'
         and jsonb_array_length(t.calendario) > 0 then
      case when t.fecha_inicio = t.fecha_fin
        then ' el ' || to_char(t.fecha_inicio, 'DD/MM') || ', por rondas'
        else ' del ' || to_char(t.fecha_inicio, 'DD/MM') || ' al ' || to_char(t.fecha_fin, 'DD/MM') || ', por rondas'
      end
    else coalesce(' los ' || dias_texto, ' todos los días')
  end;

  if tg_op = 'INSERT' and new.estado = 'pendiente' then
    perform avisar_al_complejo(new.empresa_id, 'solo_administrador', 'torneo',
      'Te piden una cancha para un torneo',
      '«' || t.nombre || '» quiere ' || coalesce(nombre_cancha, 'una cancha') ||
      cuando || ' · Bs. ' || plata(new.costo_total),
      '/admin/torneos');
    return new;
  end if;

  if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
    if new.estado = 'aprobada' then
      perform avisar(t.creador_id, 'torneo', 'Te aprobaron la cancha',
        '«' || t.nombre || '» ya tiene ' || coalesce(nombre_cancha, 'cancha') ||
        ' reservada. Los equipos ya pueden inscribirse.',
        '/app/torneos/' || new.torneo_id);
    elsif new.estado = 'rechazada' then
      perform avisar(t.creador_id, 'torneo', 'No te dieron la cancha',
        '«' || t.nombre || '»' ||
        coalesce(': ' || new.motivo, '. El complejo no dio un motivo.'),
        '/app/torneos/' || new.torneo_id);
    end if;
  end if;

  return new;
end;
$$;
