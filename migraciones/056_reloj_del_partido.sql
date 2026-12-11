-- ════════════════════════════════════════════════════════════════════════════
-- 056 · El reloj del partido corre solo
--
-- En fútbol el minuto no avanzaba: quedaba en 0 y todo gol cargado en la Mesa
-- Técnica salía en el minuto 0. Ahora el reloj corre desde que empieza el
-- partido, se pausa en el medio tiempo y se puede ajustar al del árbitro.
--
-- No se guarda el minuto cada sesenta segundos. Se guarda desde cuándo corre:
--   minuto en juego = minuto + minutos pasados desde reloj_desde
-- Así no depende de que la Mesa siga abierta, y el que mira «Resultados» ve
-- el mismo minuto. Con el reloj pausado reloj_desde queda vacío y vale el
-- minuto guardado. Si reloj_desde está en el futuro (el descanso antes del
-- tiempo extra), el reloj arranca solo cuando ese descanso termina.
--
-- Solo agrega una columna. No borra datos.
-- ════════════════════════════════════════════════════════════════════════════

alter table partidos_torneo
  add column if not exists reloj_desde timestamptz;
