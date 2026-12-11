-- ════════════════════════════════════════════════════════════════════════════
-- 055 · Tiempo extra en los partidos del torneo
--
-- Cuando un partido de la llave termina empatado en fútbol, el organizador
-- puede elegir penales directo o tiempo extra; en básquet un empate siempre
-- se define con prórrogas de 5 minutos. Antes del tiempo extra hay un
-- descanso corto para hidratarse.
--
-- Se guarda en la fila del partido para que no se pierda si la Mesa Técnica
-- recarga la página, y para que el que mira «Resultados» vea «Descanso» o
-- «Tiempo extra» al lado del marcador:
--   · tiempo_extra:   0 = no hubo; 1, 2… = qué tiempo extra o prórroga va.
--   · descanso_hasta: hasta cuándo dura el descanso antes de empezarlo.
--
-- Solo agrega columnas. No borra datos.
-- ════════════════════════════════════════════════════════════════════════════

alter table partidos_torneo
  add column if not exists tiempo_extra   smallint not null default 0
    check (tiempo_extra between 0 and 20),
  add column if not exists descanso_hasta timestamptz;
