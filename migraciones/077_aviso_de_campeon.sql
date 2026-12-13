-- ─────────────────────────────────────────────────────────────────────────────
-- 077 · Aviso de campeón al terminar un torneo
--
-- Cuando la mesa cierra la final (o el último partido de una liga), el torneo
-- termina y la mesa sabe quién ganó. Hasta ahora nadie se enteraba si no
-- entraba a mirar (prueba del torneo de cliente, 13/12/2026). Con esto, a cada
-- capitán y a cada jugador con cuenta de los equipos aprobados le llega:
--   · al campeón: «🏆 ¡Tu equipo es campeón!»;
--   · a los demás: «🏆 Terminó <torneo>» con el nombre del campeón.
-- También al organizador, si es un cliente. Si el torneo se cerró a mano sin
-- campeón, el aviso solo dice que terminó.
--
-- La llama la mesa después de cerrar el torneo. La base revisa que el torneo
-- esté finalizado y que quien llama lo lleve (organizador, administrador o
-- empleado del complejo, o el Super Admin), y que no se haya avisado ya.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function avisar_fin_de_torneo(p_torneo uuid, p_campeon text default null)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t record;
  v_enlace text;
  v_campeon uuid;
  v_n integer := 0;
  r record;
begin
  select * into t from torneos where id = p_torneo;
  if t.id is null or t.estado <> 'finalizado' then
    return 0;
  end if;
  if not (organiza_torneo(p_torneo) or administra_empresa(t.empresa_id) or es_superadmin()
          or exists (select 1 from empleados e where e.id = auth.uid() and e.empresa_id = t.empresa_id and e.activo)) then
    raise exception 'Solo quien lleva el torneo puede avisar que terminó';
  end if;

  v_enlace := '/app/torneos/' || p_torneo || '/en-vivo';
  -- Una sola vez por torneo
  if exists (select 1 from notificaciones where enlace = v_enlace and titulo like '🏆%') then
    return 0;
  end if;

  select id into v_campeon from equipos
   where torneo_id = p_torneo and estado = 'aprobado' and nombre = p_campeon
   limit 1;

  for r in
    select u.uid, bool_or(u.equipo is not distinct from v_campeon and v_campeon is not null) as es_campeon
      from (
        select q.capitan_id as uid, q.id as equipo
          from equipos q where q.torneo_id = p_torneo and q.estado = 'aprobado' and q.capitan_id is not null
        union all
        select j.jugador_id, q.id
          from equipo_jugadores j join equipos q on q.id = j.equipo_id
         where q.torneo_id = p_torneo and q.estado = 'aprobado' and j.jugador_id is not null
        union all
        select t.creador_id, null::uuid where t.creador_tipo = 'cliente' and t.creador_id is not null
      ) u
     group by u.uid
  loop
    perform avisar(r.uid, 'torneo',
      case when r.es_campeon then '🏆 ¡Tu equipo es campeón!' else '🏆 Terminó ' || t.nombre end,
      case when v_campeon is null then '«' || t.nombre || '» terminó. Mira cómo quedó.'
           when r.es_campeon then '«' || p_campeon || '» ganó «' || t.nombre || '». ¡Felicidades!'
           else 'Campeón de «' || t.nombre || '»: ' || p_campeon || '.' end,
      v_enlace);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke all on function avisar_fin_de_torneo(uuid, text) from public, anon;
grant execute on function avisar_fin_de_torneo(uuid, text) to authenticated;
