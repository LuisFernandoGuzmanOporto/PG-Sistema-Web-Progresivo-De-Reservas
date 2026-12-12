-- ─────────────────────────────────────────────────────────────────────────────
-- 064 · El empleado puede leer SUS propias líneas de la bitácora
--
-- «Mi turno» arranca con lo que el empleado ya registró hoy, leído de la
-- bitácora. Pero la bitácora solo la podía leer el administrador: al recargar
-- la página, «Mi turno» decía «Todavía no registraste nada en este turno»
-- aunque ya había registrado una reserva, una asistencia y una entrega
-- (revisión del 11/12/2026 con Nicole Patiño, Vértice).
--
-- Solo sus líneas (actor_id = él mismo) y solo en un complejo donde trabaja:
-- no ve lo que hicieron sus compañeros ni el administrador.
-- No borra ni cambia ningún dato.
-- ─────────────────────────────────────────────────────────────────────────────

drop policy if exists bitacora_empleado_lee_lo_suyo on public.bitacora;
create policy bitacora_empleado_lee_lo_suyo on public.bitacora
  for select to authenticated
  using (actor_id = (select auth.uid()) and trabaja_en_empresa(empresa_id));
