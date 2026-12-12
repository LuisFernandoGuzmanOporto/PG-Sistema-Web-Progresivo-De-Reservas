-- 069 · Los puntos de un partido llegan en el orden en que se anotaron
--
-- datos_iniciales() ordenaba los eventos solo por minuto. En vóley, pádel,
-- tenis, wally y básquet no hay reloj: todos los puntos tienen minuto 0 (o
-- vacío), así que al abrir la aplicación llegaban en cualquier orden. La mesa
-- cuenta los sets recorriendo los puntos en orden, y con el orden cambiado un
-- set podía quedar ganado por el equipo equivocado. Lo vio la revisión del
-- 12/12/2026 en la Copa Vóley Carnaval: la lista de puntos salía desordenada
-- después de recargar. Ahora, a igual minuto, manda la hora en que se guardó.
--
-- Solo cambia el orden de una lista: no toca datos ni permisos.

create or replace function public.datos_iniciales()
 returns json
 language sql
 stable
 set search_path to 'public'
as $function$
  select json_build_object(
    'perfiles',             (select coalesce(json_agg(x), '[]') from (select id, nombre, avatar_url from perfiles_publicos) x),
    'empresas',             (select coalesce(json_agg(x order by x.nombre), '[]') from empresas x),
    'empresa_deportes',     (select coalesce(json_agg(x), '[]') from empresa_deportes x),
    'canchas',              (select coalesce(json_agg(x order by x.nombre), '[]') from canchas x),
    'empleados',            (select coalesce(json_agg(x), '[]') from empleados x),
    'entrenadores',         (select coalesce(json_agg(x order by x.nombre), '[]') from entrenadores x),
    'entrenamientos',       (select coalesce(json_agg(x order by x.hora_inicio), '[]') from entrenamientos x),
    'recompensas',          (select coalesce(json_agg(x order by x.puntos), '[]') from recompensas x),
    'calificaciones',       (select coalesce(json_agg(x order by x.created_at desc), '[]') from calificaciones x),
    'reservas',             (select coalesce(json_agg(x order by x.hora_inicio), '[]') from reservas x),
    'canjes',               (select coalesce(json_agg(x order by x.created_at desc), '[]') from canjes x),
    'torneos',              (select coalesce(json_agg(x order by x.fecha_inicio), '[]') from torneos x),
    'solicitudes_cancha',   (select coalesce(json_agg(x), '[]') from solicitudes_cancha x),
    'equipos',              (select coalesce(json_agg(x), '[]') from equipos x),
    'equipo_jugadores',     (select coalesce(json_agg(x order by x.dorsal), '[]') from
                              (select id, equipo_id, jugador_id, nombre, dorsal, posicion, habilitado
                                 from equipo_jugadores) x),
    'partidos_torneo',      (select coalesce(json_agg(x order by x.fecha_hora), '[]') from partidos_torneo x),
    'eventos_partido',      (select coalesce(json_agg(x order by x.minuto, x.created_at), '[]') from eventos_partido x),
    'partidos_espontaneos', (select coalesce(json_agg(x), '[]') from partidos_espontaneos x),
    'partido_jugadores',    (select coalesce(json_agg(x), '[]') from partido_jugadores x),
    'bitacora',             (select coalesce(json_agg(x order by x.created_at desc), '[]') from bitacora x),
    'puntos_historial',     (select coalesce(json_agg(x order by x.created_at desc), '[]') from puntos_historial x),
    'profiles',             (select coalesce(json_agg(x order by x.created_at), '[]') from profiles x),
    'comentarios',          (select coalesce(json_agg(x order by x.created_at), '[]') from comentarios x),
    'horarios_ocupados',    (select coalesce(json_agg(x), '[]') from horarios_ocupados x)
  )
$function$;
