-- Spec 90: rutina y ejercicios por día de entrenamiento + asistencias por fecha.

-- ============================================================================
-- Rutina por día (Día 1..N, N = dias_por_semana del plan del alumno)
-- ============================================================================
create table rutina_dias (
  id uuid primary key default gen_random_uuid(),
  gimnasio_id uuid not null references gimnasios(id) on delete cascade,
  alumno_id uuid not null references alumnos(id) on delete cascade,
  numero_dia smallint not null check (numero_dia >= 1),
  plantilla_id uuid references rutina_plantillas(id) on delete set null,
  nombre text not null,
  contenido jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (alumno_id, numero_dia)
);
create index idx_rutina_dias_alumno on rutina_dias(alumno_id);

create trigger trg_rutina_dias_updated_at
  before update on rutina_dias
  for each row execute function set_updated_at();

alter table rutina_dias enable row level security;

create policy "rutina_dias: acceso por gimnasio"
  on rutina_dias for all
  using (gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid()))
  with check (gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid()));

create policy "rutina_dias: alumno ve los propios"
  on rutina_dias for select
  using (alumno_id in (select id from alumnos where user_id = auth.uid()));

-- La rutina vigente actual de cada alumno pasa a ser su Día 1 (el historial no se toca).
insert into rutina_dias (gimnasio_id, alumno_id, numero_dia, plantilla_id, nombre, contenido)
select r.gimnasio_id, r.alumno_id, 1, r.plantilla_id, r.nombre, r.contenido
from rutinas r
where r.activa = true
on conflict (alumno_id, numero_dia) do nothing;

-- ============================================================================
-- Día de entrenamiento en la bitácora
-- ============================================================================
alter table registros_rutina add column if not exists numero_dia smallint;

-- ============================================================================
-- Asistencias: una fila por alumno y fecha de clase
-- ============================================================================
create table asistencias (
  id uuid primary key default gen_random_uuid(),
  gimnasio_id uuid not null references gimnasios(id) on delete cascade,
  alumno_id uuid not null references alumnos(id) on delete cascade,
  fecha date not null,
  numero_dia smallint,
  origen text not null default 'bitacora' check (origen in ('bitacora', 'manual')),
  registrado_por uuid references perfiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (alumno_id, fecha)
);
create index idx_asistencias_alumno_fecha on asistencias(alumno_id, fecha);

alter table asistencias enable row level security;

create policy "asistencias: acceso por gimnasio"
  on asistencias for all
  using (gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid()))
  with check (gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid()));

create policy "asistencias: alumno ve las propias"
  on asistencias for select
  using (alumno_id in (select id from alumnos where user_id = auth.uid()));

-- Registrar un ejercicio en la bitácora marca la asistencia de esa fecha. Corre con
-- permisos elevados para cubrir también el registro propio del alumno.
create or replace function registros_rutina_marca_asistencia()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into asistencias (gimnasio_id, alumno_id, fecha, numero_dia, origen, registrado_por)
  values (new.gimnasio_id, new.alumno_id, new.fecha, new.numero_dia, 'bitacora', new.registrado_por)
  on conflict (alumno_id, fecha)
  do update set numero_dia = coalesce(asistencias.numero_dia, excluded.numero_dia);
  return new;
end;
$$;

drop trigger if exists trg_registros_rutina_asistencia on registros_rutina;
create trigger trg_registros_rutina_asistencia
  after insert on registros_rutina
  for each row execute function registros_rutina_marca_asistencia();

-- Asistencias de las fechas ya registradas en la bitácora.
insert into asistencias (gimnasio_id, alumno_id, fecha, origen)
select distinct gimnasio_id, alumno_id, fecha, 'bitacora'
from registros_rutina
on conflict (alumno_id, fecha) do nothing;
