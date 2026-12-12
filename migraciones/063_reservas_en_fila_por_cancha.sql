-- ─────────────────────────────────────────────────────────────────────────────
-- 063 · Las reservas de una misma cancha y día se atienden en fila
--
-- La regla «reservas_sin_superponer» (EXCLUDE) impide que dos reservas se
-- pisen. Pero cuando muchos piden la misma hora en el mismo instante (la
-- prueba PS-43: nueve clientes a la vez), cada inserción espera a que las
-- otras terminen para saber si choca, y entre ellas se forma un círculo:
-- A espera a B y B espera a A. Postgres lo corta («deadlock detected»), se
-- reintenta y vuelve a pasar: el 11/12 quedaron cinco pedidos dando vueltas
-- varios minutos.
--
-- La salida es que esperen en fila: antes de guardar, cada reserva toma un
-- candado de su cancha y su día (pg_advisory_xact_lock, se suelta solo al
-- terminar). El primero entra; los demás esperan su turno, ven la reserva ya
-- guardada y reciben al instante «Otra persona acaba de reservar ese
-- horario». Canchas o días distintos no se esperan entre sí.
--
-- El nombre empieza con «trg_0» para que corra antes que los demás disparadores.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.reserva_en_fila()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.estado in ('pendiente', 'confirmada', 'apartada') then
    perform pg_advisory_xact_lock(hashtext('reserva:' || new.cancha_id::text || ':' || new.fecha::text));
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_0_reserva_en_fila on public.reservas;
create trigger trg_0_reserva_en_fila
  before insert or update of cancha_id, fecha, hora_inicio, hora_fin, estado
  on public.reservas
  for each row execute function public.reserva_en_fila();
