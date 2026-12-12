-- ─────────────────────────────────────────────────────────────────────────────
-- 066 · Mantenimiento de una cancha por fechas
--
-- Antes «Sacar de servicio» sacaba la cancha desde ese momento y sin fecha de
-- vuelta: alguien tenía que acordarse de habilitarla. Pedido de Fernando en la
-- revisión del 11/12/2026: elegir qué días, ver antes si esos días hay
-- reservas y que quede anotado quién lo hizo.
--
--   · mantenimientos_cancha: cancha, desde, hasta (días enteros), motivo y
--     quién lo programó. No se borra: si se suspende antes, queda la fecha de
--     cancelación (así la bitácora y el historial siguen teniendo sentido).
--   · No se puede programar sobre días que ya tienen reservas o jornadas de
--     torneo por jugarse: la base dice cuántas hay y cuál es la primera.
--   · Mientras dura, nadie puede reservar esa cancha esos días (ni clientes,
--     ni el mostrador, ni un torneo). Al terminar la cancha vuelve sola.
--   · El administrador recibe un aviso cuando un empleado lo programa o lo
--     suspende.
-- No borra ni cambia ningún dato existente.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.mantenimientos_cancha (
  id                uuid primary key default gen_random_uuid(),
  cancha_id         uuid not null references public.canchas(id) on delete cascade,
  empresa_id        uuid not null references public.empresas(id) on delete cascade,
  desde             date not null,
  hasta             date not null,
  motivo            text not null,
  creado_por        uuid default auth.uid(),
  creado_por_nombre text,
  cancelado_el      timestamptz,
  cancelado_por     uuid,
  created_at        timestamptz not null default now(),
  constraint mantenimiento_fechas_en_orden check (hasta >= desde),
  constraint mantenimiento_motivo_largo check (char_length(btrim(motivo)) between 3 and 120)
);

create index if not exists mantenimientos_cancha_por_cancha
  on public.mantenimientos_cancha (cancha_id, desde, hasta) where cancelado_el is null;

alter table public.mantenimientos_cancha enable row level security;

-- Lo ve todo el mundo: el cliente tiene que saber por qué no puede reservar
drop policy if exists mantenimiento_lectura on public.mantenimientos_cancha;
create policy mantenimiento_lectura on public.mantenimientos_cancha
  for select to anon, authenticated using (true);

-- Lo programa y lo suspende el personal del complejo (administrador o empleado)
drop policy if exists mantenimiento_alta on public.mantenimientos_cancha;
create policy mantenimiento_alta on public.mantenimientos_cancha
  for insert to authenticated with check (trabaja_en_empresa(empresa_id));

drop policy if exists mantenimiento_cambio on public.mantenimientos_cancha;
create policy mantenimiento_cambio on public.mantenimientos_cancha
  for update to authenticated using (trabaja_en_empresa(empresa_id))
  with check (trabaja_en_empresa(empresa_id));

-- ── Al programarlo ──────────────────────────────────────────────────────────
create or replace function public.validar_mantenimiento()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_hoy      date := (now() at time zone 'America/La_Paz')::date;
  v_ahora    timestamp := now() at time zone 'America/La_Paz';
  v_dia      date;
  v_otro     record;
  v_clientes integer;
  v_torneo   integer;
  v_proxima  record;
  v_total    integer;
begin
  new.motivo := btrim(new.motivo);

  if not exists (select 1 from canchas where id = new.cancha_id and empresa_id = new.empresa_id) then
    raise exception 'Esa cancha no pertenece a este complejo';
  end if;
  if new.desde < v_hoy then
    raise exception 'El mantenimiento no puede empezar en un día que ya pasó.';
  end if;
  if new.hasta - new.desde > 89 then
    raise exception 'Un mantenimiento dura como máximo 90 días. Si hace falta más, programa otro al terminar.';
  end if;

  -- En fila con las reservas de esa cancha esos días (el mismo candado que
  -- usa reserva_en_fila): nadie puede reservar mientras se revisa.
  v_dia := new.desde;
  while v_dia <= new.hasta loop
    perform pg_advisory_xact_lock(hashtext('reserva:' || new.cancha_id::text || ':' || v_dia::text));
    v_dia := v_dia + 1;
  end loop;

  select desde, hasta into v_otro from mantenimientos_cancha
   where cancha_id = new.cancha_id and cancelado_el is null
     and desde <= new.hasta and hasta >= new.desde
   limit 1;
  if found then
    raise exception 'Esa cancha ya tiene un mantenimiento del % al %. Suspéndelo o elige otros días.',
      to_char(v_otro.desde, 'DD/MM'), to_char(v_otro.hasta, 'DD/MM');
  end if;

  select count(*) filter (where origen <> 'torneo'), count(*) filter (where origen = 'torneo')
    into v_clientes, v_torneo
    from reservas
   where cancha_id = new.cancha_id
     and fecha between new.desde and new.hasta
     and fin_de_reserva(fecha, hora_inicio, hora_fin) > v_ahora
     and (estado in ('pendiente', 'confirmada') or (estado = 'apartada' and aparta_hasta > now()));
  v_total := v_clientes + v_torneo;

  if v_total > 0 then
    select r.nro, r.fecha, r.hora_inicio, r.origen, t.nombre as torneo into v_proxima
      from reservas r left join torneos t on t.id = r.torneo_id
     where r.cancha_id = new.cancha_id
       and r.fecha between new.desde and new.hasta
       and fin_de_reserva(r.fecha, r.hora_inicio, r.hora_fin) > v_ahora
       and (r.estado in ('pendiente', 'confirmada') or (r.estado = 'apartada' and r.aparta_hasta > now()))
     order by r.fecha, r.hora_inicio limit 1;
    raise exception 'Esos días la cancha tiene % por jugarse. La primera es % el % a las %. Resuélvela% antes de programar el mantenimiento.',
      concat_ws(' y ',
        case when v_clientes = 1 then '1 reserva de un cliente'
             when v_clientes > 1 then v_clientes || ' reservas de clientes' end,
        case when v_torneo = 1 then '1 jornada de torneo'
             when v_torneo > 1 then v_torneo || ' jornadas de torneo' end),
      case when v_proxima.origen = 'torneo' then 'una jornada de ' || coalesce(v_proxima.torneo, 'un torneo')
           else 'la reserva ' || coalesce(v_proxima.nro, '') end,
      to_char(v_proxima.fecha, 'DD/MM'), to_char(v_proxima.hora_inicio, 'HH24:MI'),
      case when v_total > 1 then 's' else '' end;
  end if;

  new.creado_por := coalesce(auth.uid(), new.creado_por);
  select nombre into new.creado_por_nombre from profiles where id = new.creado_por;
  new.cancelado_el := null;
  new.cancelado_por := null;
  return new;
end;
$function$;

drop trigger if exists trg_validar_mantenimiento on public.mantenimientos_cancha;
create trigger trg_validar_mantenimiento before insert on public.mantenimientos_cancha
  for each row execute function public.validar_mantenimiento();

-- ── Al suspenderlo: es lo único que se puede cambiar ────────────────────────
create or replace function public.suspender_mantenimiento()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_hoy date := (now() at time zone 'America/La_Paz')::date;
begin
  if old.cancelado_el is not null then
    raise exception 'Ese mantenimiento ya estaba suspendido.';
  end if;
  if old.hasta < v_hoy then
    raise exception 'Ese mantenimiento ya terminó.';
  end if;
  if new.cancelado_el is null then
    raise exception 'Un mantenimiento no se edita: suspéndelo y programa otro con las fechas nuevas.';
  end if;
  -- Todo lo demás queda como estaba; la hora y quién la ponen la base
  new := old;
  new.cancelado_el  := now();
  new.cancelado_por := auth.uid();
  return new;
end;
$function$;

drop trigger if exists trg_suspender_mantenimiento on public.mantenimientos_cancha;
create trigger trg_suspender_mantenimiento before update on public.mantenimientos_cancha
  for each row execute function public.suspender_mantenimiento();

-- ── Aviso al administrador ──────────────────────────────────────────────────
create or replace function public.avisar_mantenimiento()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_cancha text;
  v_admin  uuid;
  v_quien  text;
begin
  select c.nombre, e.admin_id into v_cancha, v_admin
    from canchas c join empresas e on e.id = c.empresa_id where c.id = new.cancha_id;
  -- Si lo hizo el propio administrador, no hace falta avisarle
  if v_admin is null or v_admin = auth.uid() then
    return new;
  end if;
  select nombre into v_quien from profiles where id = auth.uid();

  if tg_op = 'INSERT' then
    perform avisar(v_admin, 'cancha', 'Cancha en mantenimiento',
      coalesce(v_cancha, 'Una cancha') || ' · del ' || to_char(new.desde, 'DD/MM') || ' al ' ||
      to_char(new.hasta, 'DD/MM') || ' · ' || new.motivo || ' · lo programó ' || coalesce(v_quien, 'un empleado'),
      '/admin/canchas');
  elsif new.cancelado_el is not null and old.cancelado_el is null then
    perform avisar(v_admin, 'cancha', 'Mantenimiento suspendido',
      coalesce(v_cancha, 'Una cancha') || ' vuelve a estar disponible · lo suspendió ' || coalesce(v_quien, 'un empleado'),
      '/admin/canchas');
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_avisar_mantenimiento on public.mantenimientos_cancha;
create trigger trg_avisar_mantenimiento after insert or update on public.mantenimientos_cancha
  for each row execute function public.avisar_mantenimiento();

-- ── Las reservas no pisan un mantenimiento ──────────────────────────────────
create or replace function public.reserva_no_pisa_mantenimiento()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_m record;
begin
  if new.estado not in ('pendiente', 'confirmada', 'apartada') then
    return new;
  end if;
  -- Al actualizar, solo importa si cambió la cancha, el día, o si pasa a ocupar
  if tg_op = 'UPDATE'
     and new.cancha_id = old.cancha_id and new.fecha = old.fecha
     and old.estado in ('pendiente', 'confirmada', 'apartada') then
    return new;
  end if;

  select desde, hasta, motivo into v_m from mantenimientos_cancha
   where cancha_id = new.cancha_id and cancelado_el is null
     and new.fecha between desde and hasta
   limit 1;
  if found then
    raise exception 'Esa cancha está en mantenimiento del % al % (%). Elige otra cancha u otro día.',
      to_char(v_m.desde, 'DD/MM'), to_char(v_m.hasta, 'DD/MM'), v_m.motivo;
  end if;
  return new;
end;
$function$;

-- Corre después de trg_0_reserva_en_fila (mismo candado por cancha y día)
drop trigger if exists trg_e_no_pisa_mantenimiento on public.reservas;
create trigger trg_e_no_pisa_mantenimiento
  before insert or update of cancha_id, fecha, estado on public.reservas
  for each row execute function public.reserva_no_pisa_mantenimiento();
