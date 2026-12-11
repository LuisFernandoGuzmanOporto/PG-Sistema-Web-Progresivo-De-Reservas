-- 059 · Borra los avisos de complejos de prueba que ya no existen
--
-- Las pruebas de seguridad crearon y borraron varias veces complejos de
-- prueba («Complejo pendiente de prueba», «Complejo de prueba de seguridad»,
-- «Auditoria SA»). Cada alta le dejó al Super Admin un aviso «Nueva solicitud
-- de complejo» que lleva a una solicitud que ya no está. Eran 23 de sus 25
-- avisos.
--
-- BORRA DATOS: se aplicó con la confirmación de Fernando (11/12/2026).
-- Solo toca esos avisos; los de complejos reales quedan.

delete from public.notificaciones n
 using public.profiles p
 where p.id = n.usuario_id
   and p.rol = 'superadmin'
   and n.tipo = 'empresa'
   and n.titulo = 'Nueva solicitud de complejo'
   and n.detalle ~ '«(Complejo pendiente de prueba|Complejo de prueba de seguridad|Auditoria SA)»'
   and not exists (
     select 1 from public.empresas e
      where n.detalle like '«' || e.nombre || '»%'
   );
