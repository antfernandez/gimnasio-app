-- Spec 95: evaluaciones de salud, cardiovascular y priorización del alumno.
-- La biompedancia sigue en `avances.tanita` (0052). El alumno no tiene acceso.

create table evaluaciones_alumno (
  id uuid primary key default gen_random_uuid(),
  gimnasio_id uuid not null references gimnasios(id) on delete cascade,
  alumno_id uuid not null references alumnos(id) on delete cascade,
  tipo text not null check (tipo in ('salud', 'cardio', 'priorizacion')),
  fecha date not null,
  datos jsonb not null default '{}'::jsonb check (jsonb_typeof(datos) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (alumno_id, tipo, fecha)
);

create trigger trg_evaluaciones_alumno_updated_at
  before update on evaluaciones_alumno
  for each row execute function set_updated_at();

alter table evaluaciones_alumno enable row level security;

-- `with check`: además, el alumno debe ser del mismo gimnasio que el registro.
create policy "evaluaciones_alumno: acceso por gimnasio"
  on evaluaciones_alumno for all
  using (gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid()))
  with check (
    gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid())
    and exists (
      select 1 from alumnos a
      where a.id = evaluaciones_alumno.alumno_id
        and a.gimnasio_id = evaluaciones_alumno.gimnasio_id
    )
  );
