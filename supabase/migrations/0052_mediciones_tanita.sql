-- Spec 93: mediciones TANITA en `avances`. Solo valida formato (sin mínimos ni máximos).
-- El peso sigue en `avances.peso_kg`. No agrega políticas RLS: rigen las de `avances`.

create or replace function tanita_formato_valido(p jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case
    when jsonb_typeof(p) is distinct from 'object' then false
    else not exists (
      select 1
        from jsonb_each(p) as e(clave, valor)
       where not coalesce(
         case
           when e.clave = 'modelo' then jsonb_typeof(e.valor) = 'string'
           when e.clave = 'hora' then
             jsonb_typeof(e.valor) = 'string' and (e.valor #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
           when e.clave in ('grasa_pct', 'agua_pct', 'masa_muscular_kg', 'masa_osea_kg', 'grasa_visceral') then
             jsonb_typeof(e.valor) = 'number' and (e.valor #>> '{}') ~ '^[0-9]+(\.[0-9]+)?$'
           when e.clave in ('valoracion_fisica', 'dci_bmr_kcal', 'edad_metabolica') then
             jsonb_typeof(e.valor) = 'number' and (e.valor #>> '{}') ~ '^[0-9]+$'
           else false
         end,
         false)
    )
  end;
$$;

alter table avances add column if not exists tanita jsonb not null default '{}'::jsonb;

alter table avances drop constraint if exists avances_tanita_formato;
alter table avances add constraint avances_tanita_formato check (tanita_formato_valido(tanita));
