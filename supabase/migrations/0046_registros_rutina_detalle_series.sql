-- Spec 86: detalle por serie en la bitácora. Arreglo de {serie, reps, peso}; nulo en
-- registros anteriores. Las columnas *_realizadas / peso_kg se siguen llenando como resumen.
alter table registros_rutina add column if not exists detalle_series jsonb;
