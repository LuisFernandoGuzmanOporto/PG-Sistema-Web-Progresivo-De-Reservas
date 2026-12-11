-- 058 · El motivo por el que el Super Admin rechaza un complejo
--
-- La ventana «Rechazar solicitud» pedía un motivo «para notificar al
-- solicitante», pero el motivo no se guardaba en ningún lado y al rechazar no
-- se avisaba a nadie. Ahora:
--   · el motivo queda en empresas.motivo_rechazo (el dueño lo lee al intentar
--     iniciar sesión, que es donde se entera del rechazo);
--   · al rechazar, se le deja también una notificación;
--   · al reactivar un complejo suspendido el aviso dice «reactivado», no
--     «aprobado» como si fuera la primera vez.
-- No borra nada: agrega una columna y reemplaza la función del disparador.

alter table public.empresas add column if not exists motivo_rechazo text;

create or replace function public.notificar_empresa()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' and new.estado = 'pendiente' then
    insert into notificaciones (usuario_id, tipo, titulo, detalle, enlace)
    select id, 'empresa', 'Nueva solicitud de complejo',
           '«' || new.nombre || '» pide entrar a Sportika. Revisa sus datos.',
           '/superadmin/empresas'
      from profiles where rol = 'superadmin';
    return new;
  end if;

  if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
    if new.estado = 'activo' and old.estado = 'suspendido' then
      perform avisar(new.admin_id, 'empresa', 'Tu complejo fue reactivado',
        '«' || new.nombre || '» vuelve a verse para los clientes.', '/admin/dashboard');
    elsif new.estado = 'activo' then
      perform avisar(new.admin_id, 'empresa', 'Tu complejo fue aprobado',
        '«' || new.nombre || '» ya aparece para los clientes. ' ||
        'Carga tu QR de pago y publica tus canchas.', '/mi-cuenta');
    elsif new.estado = 'suspendido' then
      perform avisar(new.admin_id, 'empresa', 'Tu complejo fue suspendido',
        '«' || new.nombre || '» dejó de verse para los clientes. ' ||
        'Comunícate con Sportika.', '/admin/dashboard');
    elsif new.estado = 'rechazado' then
      perform avisar(new.admin_id, 'empresa', 'Tu solicitud no fue aprobada',
        '«' || new.nombre || '» no fue aprobado' ||
        coalesce('. Motivo: ' || nullif(btrim(new.motivo_rechazo), ''), '') || '.', null);
    end if;
  end if;

  return new;
end;
$function$;
