-- 081 · El logo del torneo
--
-- Pedido de Fernando (13/12/2026): al crear un torneo se puede poner un logo
-- para que se vea mejor. Hasta ahora el torneo solo mostraba el emoji de su
-- deporte (🏀, ⚽...). El logo va en el depósito público, en la misma carpeta
-- del torneo que su QR (torneos/<id>/...), así que puede subirlo quien ya
-- puede subir el QR: el administrador del complejo o el cliente que organiza.
-- Sin logo, se sigue mostrando el emoji.

alter table public.torneos add column if not exists logo_url text;

comment on column public.torneos.logo_url is
  'Ruta del logo del torneo en el depósito público (torneos/<id>/...). Vacío: se muestra el emoji del deporte.';
