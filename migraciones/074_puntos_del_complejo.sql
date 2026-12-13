-- ─────────────────────────────────────────────────────────────────────────────
-- 074 · Los puntos que se ganaron y se gastaron en un complejo, para su reporte
--
-- El historial de puntos (puntos_historial) solo lo lee su dueño (RLS). El
-- reporte por complejo del Super Admin quiere saber cuántos puntos dio el
-- complejo en un período y a quién. En vez de abrirle el historial entero,
-- esta función devuelve solo la suma por cliente y por concepto, y solo al
-- Super Admin.
--
-- A qué complejo pertenece cada movimiento lo dice su «referencia»: una
-- reserva, un partido abierto, un equipo (por su torneo), un canje o una
-- calificación. Lo que apunta a algo que ya no existe no se puede ubicar y
-- no se cuenta.
-- (Pedido de Fernando, 13/12/2026.)
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function puntos_del_complejo(p_empresa uuid, p_desde date, p_hasta date)
returns table (cliente text, concepto text, puntos bigint, veces bigint)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not es_superadmin() then
    raise exception 'Solo el Super Administrador ve los puntos de un complejo';
  end if;

  return query
  with movimientos as (
    select h.cliente_id, h.concepto, h.puntos,
           coalesce(
             (select r.empresa_id from reservas r where r.id = h.referencia),
             (select p.empresa_id from partidos_espontaneos p where p.id = h.referencia),
             (select t.empresa_id from equipos q join torneos t on t.id = q.torneo_id where q.id = h.referencia),
             (select c.empresa_id from canjes c where c.id = h.referencia),
             (select k.empresa_id from calificaciones k where k.id = h.referencia)
           ) as empresa_id
      from puntos_historial h
     where (h.created_at at time zone 'America/La_Paz')::date between p_desde and p_hasta
  )
  select coalesce(pr.nombre, 'Cliente'), m.concepto, sum(m.puntos)::bigint, count(*)::bigint
    from movimientos m
    left join profiles pr on pr.id = m.cliente_id
   where m.empresa_id = p_empresa
   group by 1, 2
   order by 1, 2;
end;
$$;

revoke all on function puntos_del_complejo(uuid, date, date) from public, anon;
grant execute on function puntos_del_complejo(uuid, date, date) to authenticated;
