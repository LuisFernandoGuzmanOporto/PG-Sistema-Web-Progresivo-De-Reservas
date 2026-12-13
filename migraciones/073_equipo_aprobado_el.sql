-- ─────────────────────────────────────────────────────────────────────────────
-- 073 · Cuándo se aprobó cada equipo
--
-- El dashboard del complejo muestra ahora «Cobrado este mes»: la plata que el
-- complejo aprobó en el mes, sea para el día que sea. La inscripción de un
-- equipo en un torneo del propio complejo se cobra al aprobarlo, y hasta ahora
-- no quedaba la fecha: solo la de inscripción (created_at).
--
-- La pone la base, no la pantalla: al pasar a 'aprobado' se anota la hora;
-- si deja de estar aprobado se borra; si no cambia el estado se conserva
-- (nadie la puede mover a mano). El trigger lleva «zz» para correr después
-- de los demás BEFORE, que van en orden alfabético.
-- Los aprobados de antes quedan sin fecha: la pantalla usa la de inscripción.
-- (Pedido de Fernando, 13/12/2026.)
-- ─────────────────────────────────────────────────────────────────────────────

alter table equipos add column if not exists aprobado_at timestamptz;

comment on column equipos.aprobado_at is
  'Cuándo se aprobó el equipo (lo pone trg_zz_equipo_aprobado_at). Null en los aprobados antes de la migración 073.';

create or replace function anotar_aprobacion_equipo()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.estado = 'aprobado' then
    if tg_op = 'INSERT' or old.estado is distinct from 'aprobado' then
      new.aprobado_at := now();
    else
      new.aprobado_at := old.aprobado_at;
    end if;
  else
    new.aprobado_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_zz_equipo_aprobado_at on equipos;
create trigger trg_zz_equipo_aprobado_at
  before insert or update on equipos
  for each row execute function anotar_aprobacion_equipo();
