-- ════════════════════════════════════════════════════════════════════════════
-- 057 · El aviso de «Te piden una cancha» se lee completo
--
-- Cuando el torneo se juega todos los días del rango, la lista de días viene
-- vacía y el aviso decía «quiere Cancha de Fútbol 5 los · Bs. 1.080». Los días
-- además salían sin tilde y en el orden en que se marcaron («Mie, Vie, Lun»).
-- Ahora dice «todos los días» o los días en orden y con tilde.
--
-- Además el aviso les llegaba a los empleados con permiso de confirmar
-- reservas, que no pueden aprobar una cancha de torneo (eso lo hace solo el
-- administrador). Ahora va solo al administrador: se pide un permiso que
-- ningún empleado tiene.
--
-- Solo cambia el texto de los avisos nuevos. No borra datos.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.notificar_solicitud_cancha()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  t record;
  nombre_cancha text;
  dias_texto text;
begin
  select nombre, creador_id into t from torneos where id = new.torneo_id;
  select nombre into nombre_cancha from canchas where id = new.cancha_id;

  -- Lun, Mar, Mié… en el orden de la semana; sin días marcados, todos
  select string_agg(case d when 'Mie' then 'Mié' when 'Sab' then 'Sáb' else d end, ', '
                    order by array_position(array['Lun','Mar','Mie','Jue','Vie','Sab','Dom'], d))
    into dias_texto
    from unnest(coalesce(new.dias, '{}')) as d;

  if tg_op = 'INSERT' and new.estado = 'pendiente' then
    perform avisar_al_complejo(new.empresa_id, 'solo_administrador', 'torneo',
      'Te piden una cancha para un torneo',
      '«' || t.nombre || '» quiere ' || coalesce(nombre_cancha, 'una cancha') ||
      coalesce(' los ' || dias_texto, ' todos los días') || ' · Bs. ' || plata(new.costo_total),
      '/admin/torneos');
    return new;
  end if;

  if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
    if new.estado = 'aprobada' then
      perform avisar(t.creador_id, 'torneo', 'Te aprobaron la cancha',
        '«' || t.nombre || '» ya tiene ' || coalesce(nombre_cancha, 'cancha') ||
        ' reservada. Ya puedes abrir las inscripciones.',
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
$function$;
