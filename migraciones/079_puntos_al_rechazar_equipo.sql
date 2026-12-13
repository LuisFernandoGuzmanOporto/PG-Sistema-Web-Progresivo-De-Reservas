-- ─────────────────────────────────────────────────────────────────────────────
-- 079 · Los 15 puntos de la inscripción solo para el que quedó adentro
--
-- Al inscribir un equipo, el capitán gana 15 puntos (puntos_por_equipo). Si
-- el organizador lo rechazaba, los conservaba: alguien podía inscribirse con
-- un comprobante falso, dejar que lo rechacen y volver a inscribirse, sumando
-- 15 cada vez (Fernando, 13/12/2026). Ahora:
--   · al rechazar un equipo se le quitan los 15 puntos;
--   · si el organizador se equivocó y después lo aprueba o lo deja pendiente,
--     se le devuelven.
-- También: si un apartado paga tarde y ya no hay lugar, queda vencido; los
-- puntos no se le habían quitado todavía (se quitan al vencer sin pago), así
-- que se le quitan ahí.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function puntos_al_resolver_equipo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.capitan_id is null or new.estado is not distinct from old.estado then
    return new;
  end if;

  if new.estado = 'rechazado' and old.estado in ('apartado', 'pendiente', 'aprobado') then
    perform sumar_puntos(new.capitan_id, 'Inscripción rechazada', -15, new.id);
  elsif old.estado = 'rechazado' and new.estado in ('pendiente', 'aprobado') then
    perform sumar_puntos(new.capitan_id, 'Inscripción aceptada', 15, new.id);
  elsif new.estado = 'vencido' and old.estado = 'apartado'
        and nullif(btrim(coalesce(new.comprobante_url, '')), '') is not null then
    -- Pagó tarde y no quedaba lugar (el vencimiento sin pago ya los quita
    -- en vencer_apartados_de_torneo)
    perform sumar_puntos(new.capitan_id, 'Inscripción sin cupo', -15, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_puntos_al_resolver on equipos;
create trigger trg_puntos_al_resolver
  after update of estado on equipos
  for each row execute function puntos_al_resolver_equipo();
