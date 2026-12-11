-- ─────────────────────────────────────────────────────────────────────────────
-- 062 · El aviso «Un equipo se inscribió» dice lo que de verdad hay que hacer
--
-- Siempre decía «Revisa el comprobante para aprobarlo», aunque el torneo
-- fuera gratis o el equipo hubiera pagado con un canje de inscripción gratis:
-- en esos casos no hay comprobante y el organizador lo buscaba sin encontrarlo
-- (se vio el 11/12 con la Copa Vértice de Prueba, que es gratis).
--
-- Se decide por el torneo y el canje, no por si ya hay comprobante: el
-- comprobante se sube después de crear el equipo, porque su ruta lleva el id.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.notificar_equipo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  t      record;
  falta  text;
begin
  select nombre, creador_id, coalesce(precio_inscripcion, 0) as precio
    into t from torneos where id = new.torneo_id;

  if tg_op = 'INSERT' then
    falta := case
      when t.precio <= 0 then 'El torneo es gratis: solo falta que lo apruebes.'
      when nullif(btrim(new.codigo_canje), '') is not null
        then 'Pagó con un canje de inscripción gratis: solo falta que lo apruebes.'
      else 'Revisa el comprobante para aprobarlo.'
    end;
    perform avisar(t.creador_id, 'equipo', 'Un equipo se inscribió',
      '«' || new.nombre || '» se anotó en ' || t.nombre || '. ' || falta,
      '/app/torneos/' || new.torneo_id);
    return new;
  end if;

  if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
    if new.estado = 'aprobado' then
      perform avisar(new.capitan_id, 'equipo', 'Tu equipo quedó adentro',
        '«' || new.nombre || '» fue aprobado en ' || t.nombre,
        '/app/torneos/' || new.torneo_id);
    elsif new.estado = 'rechazado' then
      perform avisar(new.capitan_id, 'equipo', 'Tu inscripción fue rechazada',
        '«' || new.nombre || '» no entró en ' || t.nombre ||
        '. Consulta con el organizador.',
        '/app/torneos/' || new.torneo_id);
    end if;
  end if;

  return new;
end;
$function$;
