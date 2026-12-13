-- ─────────────────────────────────────────────────────────────────────────────
-- 078 · La inscripción de un equipo funciona como una reserva: apartada 15
--       minutos mientras se paga
--
-- Pedido de Fernando (13/12/2026): al tocar «Inscribir» la pantalla decía
-- «¡Equipo inscrito!» antes de pagar, y el equipo ocupaba su cupo para
-- siempre aunque no pagara nunca: un torneo se podía llenar sin que nadie
-- pague. Ahora, en un torneo que cobra inscripción (del complejo o de un
-- cliente, da igual):
--   · al inscribirse sin comprobante, el equipo queda APARTADO 15 minutos;
--   · al subir el comprobante a tiempo pasa a PENDIENTE (el organizador lo
--     revisa) y el cupo queda suyo;
--   · si pasan los 15 minutos sin comprobante queda VENCIDO, el cupo se
--     libera, se le quitan los 15 puntos de la inscripción y se le avisa;
--   · si paga tarde y todavía hay lugar, entra igual (pendiente); si ya no
--     hay, queda vencido con su comprobante y se avisa al organizador que
--     tiene que devolverle la plata (como una reserva vencida).
-- Gratis, con código de canje o cargado por el organizador: entra directo.
-- Los apartados vencidos se vencen al momento en que alguien quiere el cupo
-- (como las reservas: no hace falta un proceso cada minuto).
-- Parte 1 (estados y columna) va aparte: un valor nuevo de un enum no se
-- puede usar en la misma transacción en que se crea.
-- ─────────────────────────────────────────────────────────────────────────────

-- Parte 1
-- alter type estado_inscripcion add value if not exists 'apartado';
-- alter type estado_inscripcion add value if not exists 'vencido';
-- alter table equipos add column if not exists aparta_hasta timestamptz;

-- ── 1. Vencer los apartados que ya se pasaron de tiempo ───────────────────
create or replace function vencer_apartados_de_torneo(p_torneo uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    update equipos set estado = 'vencido', aparta_hasta = null
     where torneo_id = p_torneo and estado = 'apartado' and aparta_hasta <= now()
    returning id, capitan_id, comprobante_url
  loop
    n := n + 1;
    -- Los 15 puntos de la inscripción no se ganan sin pagar
    if r.capitan_id is not null and r.comprobante_url is null then
      perform sumar_puntos(r.capitan_id, 'Venció la inscripción sin pagar', -15, r.id);
    end if;
  end loop;
  return n;
end;
$$;

revoke all on function vencer_apartados_de_torneo(uuid) from public, anon;
grant execute on function vencer_apartados_de_torneo(uuid) to authenticated;

-- ── 2. La inscripción nace apartada si hay que pagar ──────────────────────
create or replace function revisar_inscripcion_equipo()
returns trigger
language plpgsql
set search_path to 'public'
as $$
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
    -- 3. El que se inscribe no se aprueba solo; si hay que pagar y no trae
    --    comprobante ni código de canje, aparta su cupo 15 minutos
    if not organiza_torneo(new.torneo_id) and not es_superadmin() then
      if coalesce(v_torneo.precio_inscripcion, 0) > 0
         and nullif(btrim(coalesce(new.comprobante_url, '')), '') is null
         and nullif(btrim(coalesce(new.codigo_canje, '')), '') is null then
        new.estado       := 'apartado';
        new.aparta_hasta := now() + interval '15 minutes';
      else
        new.estado       := 'pendiente';
        new.aparta_hasta := null;
      end if;
      new.grupo := null;
    else
      new.aparta_hasta := null;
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

  -- 4c. El equipo que entra (apartado, pendiente o aprobado) ocupa un cupo.
  -- Cuentan los aprobados, los que esperan aprobación y los apartados que
  -- todavía están en su tiempo; los vencidos y rechazados no.
  if new.estado in ('apartado', 'pendiente', 'aprobado')
     and (tg_op = 'INSERT' or old.estado not in ('apartado', 'pendiente', 'aprobado')) then
    perform pg_advisory_xact_lock(hashtext(new.torneo_id::text));
    perform vencer_apartados_de_torneo(new.torneo_id);
    select count(*) into v_ocupados from equipos
     where torneo_id = new.torneo_id and id <> new.id
       and (estado in ('pendiente', 'aprobado') or (estado = 'apartado' and aparta_hasta > now()));
    if v_ocupados >= v_torneo.max_equipos then
      raise exception 'No quedan cupos: los % lugares del torneo ya están ocupados o esperando aprobación', v_torneo.max_equipos;
    end if;
  end if;

  -- 5. No mas equipos aprobados que el cupo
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
$$;

-- ── 3. Llega el comprobante ───────────────────────────────────────────────
-- Corre después de proteger_campos_equipo (orden alfabético: «y» > «p»), que
-- no deja al capitán cambiar el estado a mano: el estado lo pone esto.
create or replace function pago_de_inscripcion()
returns trigger
language plpgsql
security definer   -- devuelve puntos (sumar_puntos no lo llama un cliente)
set search_path to 'public'
as $$
declare
  v_torneo   torneos%rowtype;
  v_ocupados integer;
begin
  if old.estado not in ('apartado', 'vencido') then
    return new;
  end if;
  -- Solo cuando recién se sube el comprobante, y sin tocar lo que haga el
  -- organizador (si él cambia el estado, manda él)
  if nullif(btrim(coalesce(new.comprobante_url, '')), '') is null
     or nullif(btrim(coalesce(old.comprobante_url, '')), '') is not null
     or new.estado is distinct from old.estado then
    return new;
  end if;

  -- A tiempo: el cupo ya era suyo
  if old.estado = 'apartado' and old.aparta_hasta > now() then
    new.estado := 'pendiente';
    new.aparta_hasta := null;
    return new;
  end if;

  -- Tarde: entra si todavía hay lugar; si no, queda vencido con su
  -- comprobante y el organizador le devuelve la plata
  select * into v_torneo from torneos where id = new.torneo_id;
  perform pg_advisory_xact_lock(hashtext(new.torneo_id::text));
  select count(*) into v_ocupados from equipos
   where torneo_id = new.torneo_id and id <> new.id
     and (estado in ('pendiente', 'aprobado') or (estado = 'apartado' and aparta_hasta > now()));
  if v_torneo.estado = 'inscripciones' and v_ocupados < v_torneo.max_equipos then
    new.estado := 'pendiente';
    -- Se le habían quitado los puntos al vencer: se le devuelven
    if old.estado = 'vencido' and new.capitan_id is not null then
      perform sumar_puntos(new.capitan_id, 'Pagó la inscripción', 15, new.id);
    end if;
  else
    new.estado := 'vencido';
  end if;
  new.aparta_hasta := null;
  return new;
end;
$$;

drop trigger if exists trg_y_pago_inscripcion on equipos;
create trigger trg_y_pago_inscripcion
  before update on equipos
  for each row execute function pago_de_inscripcion();

-- ── 4. Un equipo vencido no impide inscribirse de nuevo ────────────────────
create or replace function un_equipo_por_capitan()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.capitan_id is null then
    return new;
  end if;

  -- Dos envíos a la vez no pasan los dos: el segundo espera a que termine el
  -- primero y ya lo encuentra
  perform pg_advisory_xact_lock(hashtext('inscripcion ' || new.torneo_id::text || ' ' || new.capitan_id::text));

  if exists (select 1 from equipos
              where torneo_id = new.torneo_id
                and capitan_id = new.capitan_id
                and estado not in ('rechazado', 'vencido')
                and id <> new.id) then
    raise exception 'Ya inscribiste un equipo en este torneo';
  end if;

  return new;
end;
$$;

-- ── 5. Los avisos ─────────────────────────────────────────────────────────
create or replace function notificar_equipo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t      record;
  falta  text;
begin
  select nombre, creador_id, coalesce(precio_inscripcion, 0) as precio
    into t from torneos where id = new.torneo_id;

  if tg_op = 'INSERT' then
    -- El apartado todavía no pagó: el organizador se entera cuando suba el comprobante
    if new.estado = 'apartado' then
      return new;
    end if;
    falta := case
      when t.precio <= 0 then 'El torneo es gratis: solo falta que lo apruebes.'
      when nullif(btrim(new.codigo_canje), '') is not null
        then 'Pagó con un canje de inscripción gratis: solo falta que lo apruebes.'
      else 'Revisa el comprobante para aprobarlo.'
    end;
    perform avisar(t.creador_id, 'equipo', 'Un equipo se inscribió',
      '«' || new.nombre || '» se anotó en ' || t.nombre || '. ' || falta,
      '/app/torneos/' || new.torneo_id);
    return new;
  end if;

  -- También si ya estaba vencido y recién llega su comprobante (pagó tarde y
  -- no quedaba lugar): el estado no cambia, pero hay que avisar
  if tg_op = 'UPDATE' and (new.estado is distinct from old.estado
      or (new.estado = 'vencido' and nullif(btrim(coalesce(old.comprobante_url, '')), '') is null
          and nullif(btrim(coalesce(new.comprobante_url, '')), '') is not null)) then
    if new.estado = 'pendiente' and old.estado in ('apartado', 'vencido') then
      perform avisar(t.creador_id, 'equipo', 'Un equipo se inscribió',
        '«' || new.nombre || '» pagó la inscripción de ' || t.nombre || '. Revisa el comprobante para aprobarlo.',
        '/app/torneos/' || new.torneo_id);
    elsif new.estado = 'vencido' then
      if nullif(btrim(coalesce(new.comprobante_url, '')), '') is not null then
        perform avisar(t.creador_id, 'equipo', 'Pagaron fuera de tiempo',
          '«' || new.nombre || '» pagó la inscripción de ' || t.nombre ||
          ' cuando ya no quedaba cupo. Devuélvele Bs. ' || plata(t.precio) || '.',
          '/app/torneos/' || new.torneo_id);
        perform avisar(new.capitan_id, 'equipo', 'Pagaste fuera de tiempo',
          'El cupo de «' || new.nombre || '» en ' || t.nombre ||
          ' ya lo tomó otro equipo. El organizador te devolverá la inscripción.',
          '/app/torneos/' || new.torneo_id);
      else
        perform avisar(new.capitan_id, 'equipo', 'Se venció el tiempo para pagar',
          '«' || new.nombre || '» no quedó inscrito en ' || t.nombre ||
          ': pasaron los 15 minutos sin el comprobante. Si quedan cupos, puedes inscribirte de nuevo.',
          '/app/torneos/' || new.torneo_id);
      end if;
    elsif new.estado = 'aprobado' then
      perform avisar(new.capitan_id, 'equipo', 'Tu equipo quedó adentro',
        '«' || new.nombre || '» fue aprobado en ' || t.nombre,
        '/app/torneos/' || new.torneo_id);
    elsif new.estado = 'rechazado' then
      perform avisar(new.capitan_id, 'equipo', 'Tu inscripción fue rechazada',
        '«' || new.nombre || '» no entró en ' || t.nombre ||
        '. Consulta con el organizador.',
        '/app/torneos/' || new.torneo_id);
    end if;
  end if;

  return new;
end;
$$;
