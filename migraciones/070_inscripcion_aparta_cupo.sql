-- 070 · La inscripción aparta el cupo, como la reserva aparta la hora
--
-- Antes solo los equipos APROBADOS ocupaban cupo: en un torneo de 8 podían
-- mandar su inscripción 12 equipos, los 12 pagaban la cuota con el QR, y a
-- los 4 que el organizador no alcanzaba a aprobar había que devolverles el
-- dinero a mano. Fernando lo pidió el 12/12/2026: que funcione como las
-- reservas, el primero que se inscribe se queda con el lugar.
--
-- Ahora un equipo PENDIENTE también ocupa su cupo mientras el organizador
-- revisa el comprobante. Si lo rechaza, el lugar se libera y otro equipo
-- puede inscribirse. Nunca hay más equipos pagando que lugares.
--
-- Solo cambia la regla de la base para inscripciones nuevas: no toca ni
-- borra ningún equipo ya inscrito.

create or replace function public.revisar_inscripcion_equipo()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_torneo    torneos%rowtype;
  v_aprobados integer;
  v_ocupados  integer;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  select * into v_torneo from torneos where id = new.torneo_id;

  if tg_op = 'INSERT' then
    -- 3. El que se inscribe no se aprueba solo
    if not organiza_torneo(new.torneo_id) and not es_superadmin() then
      new.estado := 'pendiente';
      new.grupo  := null;
    end if;

    -- 4. Solo con inscripciones abiertas y la cancha aprobada
    if v_torneo.estado <> 'inscripciones' then
      raise exception 'Este torneo ya no recibe inscripciones';
    end if;
    if not cancha_aprobada(new.torneo_id) then
      raise exception 'Este torneo todavía no recibe inscripciones: el complejo no aprobó la cancha';
    end if;

    -- 4b. Ni pasada la fecha límite que puso el organizador
    if v_torneo.inscripcion_hasta is not null
       and v_torneo.inscripcion_hasta < (now() at time zone 'America/La_Paz')::date
       and not organiza_torneo(new.torneo_id) and not es_superadmin() then
      raise exception 'Este torneo ya no recibe inscripciones: cerraron el %',
        to_char(v_torneo.inscripcion_hasta, 'DD/MM/YYYY');
    end if;
  end if;

  -- 4c. El equipo que entra (pendiente o aprobado) aparta un cupo. Cuentan
  -- los aprobados y los que esperan aprobación; los rechazados no.
  if new.estado in ('pendiente', 'aprobado')
     and (tg_op = 'INSERT' or old.estado not in ('pendiente', 'aprobado')) then
    -- Dos inscripciones a la vez por el último lugar: la segunda espera a la
    -- primera y ya la cuenta
    perform pg_advisory_xact_lock(hashtext(new.torneo_id::text));
    select count(*) into v_ocupados from equipos
     where torneo_id = new.torneo_id and estado in ('pendiente', 'aprobado') and id <> new.id;
    if v_ocupados >= v_torneo.max_equipos then
      raise exception 'No quedan cupos: los % lugares del torneo ya están ocupados o esperando aprobación', v_torneo.max_equipos;
    end if;
  end if;

  -- 5. No mas equipos aprobados que el cupo. Solo cuando el equipo PASA a
  -- aprobado: sortear los grupos tambien modifica equipos ya aprobados.
  if new.estado = 'aprobado' then
    if tg_op = 'UPDATE' then
      if old.estado = 'aprobado' then
        return new;
      end if;
    end if;
    perform pg_advisory_xact_lock(hashtext(new.torneo_id::text));
    select count(*) into v_aprobados from equipos
     where torneo_id = new.torneo_id and estado = 'aprobado' and id <> new.id;
    if v_aprobados >= v_torneo.max_equipos then
      raise exception 'El torneo ya tiene sus % equipos aprobados', v_torneo.max_equipos;
    end if;
  end if;

  return new;
end;
$function$;
