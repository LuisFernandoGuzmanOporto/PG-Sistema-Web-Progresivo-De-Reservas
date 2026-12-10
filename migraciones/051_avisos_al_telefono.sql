-- 051 · Avisos al teléfono (notificaciones push)
--
-- La campana (migración 021) solo avisa cuando la persona abre la aplicación.
-- Ahora cada notificación de la campana también llega al teléfono o a la
-- computadora como aviso del sistema, aunque SPORTIKA esté cerrada.
--
-- Cómo funciona:
--   1. Cuando la persona toca «Activar avisos en este dispositivo», el
--      navegador le da a SPORTIKA una «suscripción»: la dirección del servicio
--      de avisos de ese teléfono (Google, Apple o Microsoft) y dos claves para
--      cifrar el mensaje. Se guarda en suscripciones_push.
--   2. Cada vez que nace una fila en notificaciones, el disparador de abajo
--      llama a la función enviar-push (supabase/functions/enviar-push), que
--      firma el aviso con la clave VAPID del proyecto y lo manda a cada
--      dispositivo de esa persona.
--
-- En iPhone los avisos solo llegan si SPORTIKA está agregada a la pantalla de
-- inicio (iOS 16.4 o más nuevo). En Android y en computadora llegan también
-- desde el navegador.
--
-- No borra nada. Se puede ejecutar más de una vez.


-- ── 1. Llamadas a internet desde la base ─────────────────────────────────────
-- pg_net deja que un disparador haga un pedido HTTP sin esperar la respuesta:
-- la reserva se aprueba igual de rápido aunque el aviso tarde.
create extension if not exists pg_net with schema extensions;


-- ── 2. Dónde recibe avisos cada persona ──────────────────────────────────────
create table if not exists suscripciones_push (
  id          uuid primary key default uuid_generate_v4(),
  usuario_id  uuid not null references profiles(id) on delete cascade,
  endpoint    text not null unique,   -- la dirección del servicio de avisos
  p256dh      text not null,          -- clave pública del dispositivo
  auth        text not null,          -- secreto del dispositivo
  dispositivo text,                   -- «iPhone», «Android», «Windows»… solo para mostrar
  created_at  timestamptz not null default now()
);

create index if not exists idx_push_usuario on suscripciones_push (usuario_id);

alter table suscripciones_push enable row level security;

-- Cada uno ve y borra solo las suyas. No hay política de INSERT ni de UPDATE:
-- se guardan con guardar_suscripcion_push(), que pone el dueño solo.
drop policy if exists "push_propias" on suscripciones_push;
create policy "push_propias" on suscripciones_push
  for select using (usuario_id = auth.uid());

drop policy if exists "push_borrar" on suscripciones_push;
create policy "push_borrar" on suscripciones_push
  for delete using (usuario_id = auth.uid());


-- Un mismo navegador puede pasar de una cuenta a otra (un teléfono que se
-- presta, una computadora del complejo). La dirección es la misma, así que si
-- ya existía cambia de dueño: los avisos los recibe quien inició sesión ahora.
create or replace function guardar_suscripcion_push(
  p_endpoint text, p_p256dh text, p_auth text, p_dispositivo text default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión para activar los avisos';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' then
    raise exception 'Suscripción no válida';
  end if;

  insert into suscripciones_push (usuario_id, endpoint, p256dh, auth, dispositivo)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_dispositivo, 40))
  on conflict (endpoint) do update
    set usuario_id  = auth.uid(),
        p256dh      = excluded.p256dh,
        auth        = excluded.auth,
        dispositivo = excluded.dispositivo,
        created_at  = now();
end;
$$;

grant execute on function guardar_suscripcion_push(text, text, text, text) to authenticated;


-- ── 3. Cada aviso sale una sola vez ──────────────────────────────────────────
-- La función enviar-push marca la notificación antes de mandarla. Si alguien
-- la llamara de nuevo con el mismo número, no se repite.
alter table notificaciones add column if not exists push_enviada boolean not null default false;


-- ── 4. El disparador ─────────────────────────────────────────────────────────
-- Solo llama a la función si la persona activó los avisos en algún
-- dispositivo: la mayoría de las notificaciones no necesitan salir.
create or replace function mandar_push()
returns trigger
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if exists (select 1 from suscripciones_push where usuario_id = new.usuario_id) then
    perform net.http_post(
      url     := 'https://ajstaszeqwpdwuzbpbdk.supabase.co/functions/v1/enviar-push',
      body    := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
  return new;
exception when others then
  -- Si el servicio de avisos falla, la notificación de la campana se guarda
  -- igual: el aviso al teléfono es un extra, nunca debe frenar una reserva.
  return new;
end;
$$;

drop trigger if exists trg_mandar_push on notificaciones;
create trigger trg_mandar_push
  after insert on notificaciones
  for each row execute function mandar_push();

-- Solo la usa el disparador: nadie la llama por la API
revoke execute on function mandar_push() from public, anon, authenticated;
