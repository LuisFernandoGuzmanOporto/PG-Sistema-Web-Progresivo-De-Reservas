-- ─────────────────────────────────────────────────────────────────────────────
-- 068 · El partido por el tercer puesto es opcional
--
-- Hasta ahora toda eliminatoria con semifinales jugaba el partido por el
-- tercer puesto (los dos que pierden las semifinales). Pedido de Fernando
-- (revisión del 12/12/2026): que el organizador elija si se juega. Si no se
-- juega, el calendario no reserva esa hora, el cuadro no lo muestra y la mesa
-- técnica no lo abre; el tercer lugar lo comparten los dos semifinalistas.
-- Los torneos que ya existen siguen jugándolo (valor por defecto: sí).
-- No borra ni cambia datos.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.torneos add column if not exists tercer_puesto boolean not null default true;
