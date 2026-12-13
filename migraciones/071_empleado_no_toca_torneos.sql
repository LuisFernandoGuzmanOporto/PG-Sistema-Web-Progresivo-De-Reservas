-- 071 · El empleado no crea, cambia ni borra torneos
--
-- Las políticas de torneos dejan escribir a quien «trabaja en el complejo»
-- (trabaja_en_empresa), y eso incluye a los empleados. La pantalla no les da
-- esas opciones, pero llamando directo a la API un empleado podía crear un
-- torneo, cambiarle la cuota o los cupos, o borrarlo. Lo encontró la revisión
-- del rol Empleado del 13/12/2026. La regla de la aplicación dice que ningún
-- empleado puede «crear o cancelar torneos» (RESTRICCIONES_EMPLEADO).
--
-- Lo único que la Mesa Técnica de un empleado hace sobre el torneo es darlo
-- por terminado al finalizar la final (o el último partido de la liga). Eso
-- sigue permitido, y solo cuando ya no queda ningún partido por jugar.
--
-- No toca datos: solo agrega la regla.

create or replace function public.empleado_no_toca_torneos()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_empresa uuid := coalesce(new.empresa_id, old.empresa_id);
begin
  if current_user <> 'authenticated' or es_superadmin()
     or administra_empresa(v_empresa)
     or not exists (select 1 from empleados where id = auth.uid()) then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Un empleado no puede crear torneos: los crea el administrador del complejo';
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Un empleado no puede eliminar torneos';
  end if;

  -- UPDATE: solo cerrar el torneo cuando la mesa terminó el último partido
  if old.estado = 'en_curso' and new.estado = 'finalizado'
     and (to_jsonb(new) - array['estado', 'fecha_fin', 'updated_at'])
       = (to_jsonb(old) - array['estado', 'fecha_fin', 'updated_at'])
     and not exists (select 1 from partidos_torneo
                      where torneo_id = new.id and estado in ('programado', 'en_vivo')) then
    return new;
  end if;
  raise exception 'Un empleado no puede modificar los datos del torneo';
end;
$function$;

-- «trg_a_…»: los disparadores BEFORE corren en orden alfabético, y este
-- tiene que mirar los partidos antes de que trg_al_terminar_torneo marque
-- los pendientes como «no jugados»
drop trigger if exists trg_a_empleado_no_toca_torneos on public.torneos;
create trigger trg_a_empleado_no_toca_torneos
  before insert or update or delete on public.torneos
  for each row execute function public.empleado_no_toca_torneos();
