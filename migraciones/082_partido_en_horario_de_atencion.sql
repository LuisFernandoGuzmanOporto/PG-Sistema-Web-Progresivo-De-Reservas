-- ─────────────────────────────────────────────────────────────────────────────
-- 082 · El partido espontáneo se juega con el complejo abierto
--
-- Pedido de Fernando (15/12/2026): al crear un partido para otra fecha se podía
-- escribir cualquier hora. La pantalla ahora solo ofrece las horas en que
-- atiende el complejo; aquí la base aplica la misma regla, para que tampoco
-- entre por otro camino.
--
-- El horario es el del complejo y, si la cancha tiene uno propio más corto, ese
-- (igual que horarioDeJuego en src/lib/jornadas.js). Un cierre a las 00:00 es
-- medianoche. Un complejo sin horario cargado no se limita.
-- No borra ni cambia datos: solo se revisan los partidos nuevos y los que
-- cambien de hora.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.revisar_hora_partido()
returns trigger
language plpgsql security definer
set search_path to 'public'
as $function$
declare
  v_empresa empresas%rowtype;
  v_cancha  canchas%rowtype;
  v_hora    time := (new.fecha_hora at time zone 'America/La_Paz')::time;
  v_desde   time;
  v_hasta   time;
begin
  -- Como hasta ahora, que la hora no haya pasado se revisa solo al crearlo
  if tg_op = 'INSERT' and new.fecha_hora < now() - interval '15 minutes' then
    raise exception 'Esa hora ya pasó. Elige una hora que todavía no llegó.';
  end if;

  -- Los datos iniciales se cargan desde el editor SQL, sin sesión
  if auth.uid() is null then
    return new;
  end if;

  select * into v_empresa from empresas where id = new.empresa_id;
  v_desde := v_empresa.horario_inicio;
  v_hasta := case when v_empresa.horario_fin = '00:00' then time '24:00' else v_empresa.horario_fin end;

  select * into v_cancha from canchas where id = new.cancha_id;
  if v_cancha.apertura is not null and v_cancha.cierre is not null then
    v_desde := greatest(v_desde, v_cancha.apertura);
    v_hasta := least(v_hasta, case when v_cancha.cierre = '00:00' then time '24:00' else v_cancha.cierre end);
  end if;

  if v_desde is not null and v_hasta is not null and (v_hora < v_desde or v_hora >= v_hasta) then
    raise exception 'El complejo atiende de % a %', to_char(v_desde, 'HH24:MI'),
      case when v_hasta = time '24:00' then '00:00' else to_char(v_hasta, 'HH24:MI') end;
  end if;
  return new;
end;
$function$;

revoke execute on function public.revisar_hora_partido() from public, anon, authenticated;

drop trigger if exists trg_hora_partido on public.partidos_espontaneos;
create trigger trg_hora_partido before insert or update of fecha_hora on public.partidos_espontaneos
  for each row execute function public.revisar_hora_partido();
