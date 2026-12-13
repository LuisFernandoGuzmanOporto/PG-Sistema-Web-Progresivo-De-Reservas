-- ─────────────────────────────────────────────────────────────────────────────
-- 080 · Básquet: cada canasta con su valor, y las faltas
--
-- Fernando (13/12/2026): un triple aparecía en la mesa como tres renglones de
-- «PUNTO». Ahora cada evento guarda cuánto vale (1, 2 o 3) y una canasta es un
-- solo renglón: «Tiro libre», «Doble», «Triple». Los eventos de antes quedan
-- con valor 1, como eran.
--
-- Y en el básquet no hay tarjetas: hay faltas personales (FIBA: con 5 el
-- jugador sale del partido). Se agrega el tipo 'falta'.
-- ─────────────────────────────────────────────────────────────────────────────

alter table eventos_partido add column if not exists valor smallint not null default 1;
alter table eventos_partido drop constraint if exists eventos_partido_valor_check;
alter table eventos_partido add constraint eventos_partido_valor_check check (valor between 1 and 3);

comment on column eventos_partido.valor is
  'Cuántos puntos vale el evento: 1, 2 o 3 (básquet: tiro libre, doble, triple). En los demás deportes, 1.';

alter table eventos_partido drop constraint if exists eventos_partido_tipo_check;
alter table eventos_partido add constraint eventos_partido_tipo_check
  check (tipo = any (array['gol', 'amarilla', 'roja', 'falta']));
