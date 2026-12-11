-- ─────────────────────────────────────────────────────────────────────────────
-- 060 · Cada cliente canjea cada recompensa una sola vez
--
-- El stock de una recompensa es lo que el complejo ofrece EN TOTAL. Hasta ahora
-- un mismo cliente podía canjearla varias veces seguidas y llevarse todas las
-- unidades: con «6 disponibles», uno solo se quedaba con las 6 y los demás
-- clientes ya no alcanzaban. Ahora, si el cliente ya tiene un canje de esa
-- recompensa (disponible, entregado o utilizado), la base lo rechaza.
--
-- No hace falta un índice único: la fila de la recompensa ya se bloquea con
-- FOR UPDATE antes de contar, así que dos clics rápidos o dos celulares a la
-- vez esperan uno al otro y el segundo encuentra el canje del primero.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.canjear_recompensa(p_recompensa uuid)
returns canjes
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_cliente    uuid := auth.uid();
  v_saldo      integer;
  v_recompensa recompensas%rowtype;
  v_canjeados  integer;
  v_canje      canjes%rowtype;
  v_codigo     text;
begin
  if v_cliente is null then
    raise exception 'Tienes que iniciar sesión para canjear';
  end if;

  -- El bloqueo evita que dos clientes se lleven la última al mismo tiempo
  select * into v_recompensa from recompensas where id = p_recompensa for update;
  if not found then
    raise exception 'Esa recompensa ya no existe';
  end if;
  if not v_recompensa.activa then
    raise exception 'Esa recompensa ya no está disponible';
  end if;

  -- Una por persona: el stock se reparte entre los clientes
  if exists (select 1 from canjes
              where recompensa_id = p_recompensa and cliente_id = v_cliente) then
    raise exception 'Ya canjeaste esta recompensa';
  end if;

  -- El stock es lo que el complejo ofreció en total; cada canje se lleva una
  select count(*) into v_canjeados from canjes where recompensa_id = p_recompensa;
  if v_canjeados >= v_recompensa.stock then
    raise exception 'Esa recompensa se agotó';
  end if;

  -- El bloqueo evita que dos pestañas canjeen el mismo saldo a la vez
  select puntos into v_saldo from profiles where id = v_cliente for update;

  if v_saldo < v_recompensa.puntos then
    raise exception 'No te alcanzan los puntos: tienes % y necesitas %',
      v_saldo, v_recompensa.puntos;
  end if;

  v_codigo := 'SPK-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));

  insert into canjes (cliente_id, recompensa_id, empresa_id, puntos_gastados, codigo, estado)
  values (v_cliente, p_recompensa, v_recompensa.empresa_id, v_recompensa.puntos, v_codigo, 'disponible')
  returning * into v_canje;

  perform sumar_puntos(v_cliente, 'Canje: ' || v_recompensa.nombre,
                       -v_recompensa.puntos, v_canje.id);

  return v_canje;
end;
$function$;
