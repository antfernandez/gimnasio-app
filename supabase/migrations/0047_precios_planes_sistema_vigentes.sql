-- Spec 87: alinea los planes del sistema con los de producción (precio neto, IVA aparte):
-- Inicial 49.990, Crecimiento 69.990, Escala 89.990 (en test puede llamarse 'Pro').
-- Actualiza solo la fila activa más reciente de cada plan; si un plan no existe lo omite.
-- En producción, donde ya están estos precios, no cambia nada.
do $$
declare
  v record;
  v_id uuid;
begin
  for v in
    select * from (values
      (array['Inicial'], 49990::numeric),
      (array['Crecimiento'], 69990::numeric),
      (array['Escala', 'Pro'], 89990::numeric)
    ) as t(nombres, nuevo)
  loop
    select id into v_id
    from planes_sistema
    where nombre = any (v.nombres) and activo
    order by vigente_desde desc, created_at desc
    limit 1;

    if v_id is not null then
      update planes_sistema set precio_mensual = v.nuevo
      where id = v_id and precio_mensual is distinct from v.nuevo;
    end if;
  end loop;
end $$;
