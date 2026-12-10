-- ════════════════════════════════════════════════════════════════════════════
-- 052 · Los avisos de una reserva abren «Mis Reservas»
--
-- Al tocar «Tu reserva quedó confirmada» (en la campana o en el aviso del
-- teléfono) se abría Mi Perfil en la pestaña Perfil, y el cliente tenía que
-- buscar la reserva. Ahora el enlace lleva a /app/perfil?tab=reservas y la
-- pantalla abre esa pestaña (src/pages/user/MiPerfil.jsx).
--
-- Las funciones que escriben estos avisos son varias (022, 038, 043); en vez de
-- reescribirlas todas, un disparador ajusta el enlace antes de guardarlo. Va
-- ANTES de insertar, así el aviso al teléfono (trg_mandar_push, 051) ya sale
-- con el enlace nuevo. No borra nada.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function enlace_de_reserva()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.tipo = 'reserva' and new.enlace = '/app/perfil' then
    new.enlace := '/app/perfil?tab=reservas';
  end if;
  return new;
end;
$$;

revoke execute on function enlace_de_reserva() from public, anon, authenticated;

drop trigger if exists trg_enlace_de_reserva on notificaciones;
create trigger trg_enlace_de_reserva
  before insert on notificaciones
  for each row execute function enlace_de_reserva();

-- Los avisos que ya están en la campana también llevan ahí
update notificaciones
   set enlace = '/app/perfil?tab=reservas'
 where tipo = 'reserva' and enlace = '/app/perfil';
