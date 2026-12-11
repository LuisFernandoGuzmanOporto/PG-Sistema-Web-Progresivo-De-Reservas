-- ─────────────────────────────────────────────────────────────────────────────
-- 061 · Anula 3 canjes repetidos de la prueba del 11/12  (BORRA DATOS)
--
-- Aprobado por Fernando el 11/12/2026. En la prueba como cliente se canjeó el
-- «Descuento del 1%» de Vértice cuatro veces seguidas; con la regla de la 060
-- (una por persona) sobran los 3 últimos, que nunca se usaron:
-- SPK-66638A, SPK-F49030 y SPK-CD60E4.
--
-- Por cada uno se devuelven los puntos que costó (queda en su historial como
-- «Devolución») y se borra el canje. Al borrarse, la recompensa recupera la
-- unidad: el stock se cuenta con los canjes que existen y contar_canjes()
-- baja el contador «canjeados».
--
-- Solo toca canjes todavía disponibles: si alguno ya se hubiera usado, se deja.
-- ─────────────────────────────────────────────────────────────────────────────

do $$
declare
  c record;
begin
  for c in
    select id, cliente_id, codigo, puntos_gastados from canjes
     where codigo in ('SPK-66638A', 'SPK-F49030', 'SPK-CD60E4')
       and estado = 'disponible'
  loop
    perform sumar_puntos(c.cliente_id, 'Devolución: canje anulado ' || c.codigo,
                         c.puntos_gastados, null);
    delete from canjes where id = c.id;
  end loop;
end;
$$;
