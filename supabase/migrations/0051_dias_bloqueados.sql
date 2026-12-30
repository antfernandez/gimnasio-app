-- Spec 92: el dueño bloquea días completos del calendario (feriados, vacaciones, etc.).
-- Un rango se guarda como una fila por día.

create table dias_bloqueados (
  id uuid primary key default gen_random_uuid(),
  gimnasio_id uuid not null references gimnasios(id) on delete cascade,
  fecha date not null,
  motivo text check (char_length(motivo) <= 120),
  created_at timestamptz not null default now(),
  unique (gimnasio_id, fecha)
);

alter table dias_bloqueados enable row level security;

create policy "dias bloqueados: acceso por gimnasio"
  on dias_bloqueados for all
  using (gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid()))
  with check (gimnasio_id in (select gimnasio_id from perfiles where id = auth.uid()));

create policy "dias bloqueados: alumno ve el propio gimnasio"
  on dias_bloqueados for select
  using (gimnasio_id in (select gimnasio_id from alumnos where user_id = auth.uid()));

-- Reservas que se cancelarían al bloquear el rango: vigentes, sin asistencia y que
-- todavía no empiezan. La usan el aviso previo y `bloquear_dias`.
create or replace function reservas_afectadas_bloqueo(p_desde date, p_hasta date)
returns setof reservas
language sql
security invoker
set search_path = public
stable
as $$
  select r.*
  from reservas r
  where r.gimnasio_id = (select gimnasio_id from perfiles where id = auth.uid())
    and r.fecha between p_desde and p_hasta
    and r.estado = 'reservada'
    and r.asistencia is null
    and (r.fecha + r.hora_inicio) at time zone 'America/Santiago' > now()
  order by r.fecha, r.hora_inicio;
$$;

-- Bloquea el rango y cancela las reservas afectadas en una sola transacción. Devuelve
-- cuántas canceló. Como cancela el dueño, `reservas_before_update` (0020) las deja
-- 'cancelada': sin penalidad ni consumo de clases.
create or replace function bloquear_dias(p_desde date, p_hasta date, p_motivo text default null)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_gimnasio uuid;
  v_fecha date;
  v_motivo text := nullif(btrim(p_motivo), '');
  v_canceladas integer;
begin
  select gimnasio_id into v_gimnasio from perfiles where id = auth.uid();
  if v_gimnasio is null then
    raise exception 'No autorizado';
  end if;
  if p_desde is null or p_hasta is null
    or p_desde < (now() at time zone 'America/Santiago')::date
    or p_hasta < p_desde
    or p_hasta - p_desde >= 60
  then
    raise exception 'rango_invalido';
  end if;

  -- Mismo candado que `reservas_check_cupo`: no entra una reserva mientras se bloquea.
  for v_fecha in select d::date from generate_series(p_desde, p_hasta, interval '1 day') d loop
    perform pg_advisory_xact_lock(hashtextextended(v_gimnasio::text || v_fecha::text, 0));
    insert into dias_bloqueados (gimnasio_id, fecha, motivo)
    values (v_gimnasio, v_fecha, v_motivo)
    on conflict (gimnasio_id, fecha) do update set motivo = excluded.motivo;
  end loop;

  update reservas set estado = 'cancelada'
  where id in (select id from reservas_afectadas_bloqueo(p_desde, p_hasta));
  get diagnostics v_canceladas = row_count;

  return v_canceladas;
end;
$$;

revoke execute on function reservas_afectadas_bloqueo(date, date) from public, anon;
revoke execute on function bloquear_dias(date, date, text) from public, anon;
grant execute on function reservas_afectadas_bloqueo(date, date) to authenticated;
grant execute on function bloquear_dias(date, date, text) to authenticated;

-- Redefine 0018: rechaza días bloqueados antes de mirar cupos o sobrecupo.
create or replace function reservas_check_cupo()
returns trigger
language plpgsql
as $$
declare
  v_dia_semana smallint;
  v_cupos smallint;
  v_ocupados smallint;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.gimnasio_id::text || new.fecha::text, 0));
  if exists(
    select 1 from dias_bloqueados
    where gimnasio_id = new.gimnasio_id and fecha = new.fecha
  ) then
    raise exception 'dia_bloqueado';
  end if;

  v_dia_semana := extract(dow from new.fecha);

  select cupos into v_cupos
  from horarios_disponibles
  where gimnasio_id = new.gimnasio_id
    and dia_semana = v_dia_semana
    and hora_inicio = new.hora_inicio
    and activo = true;

  if v_cupos is null then
    raise exception 'Ese horario no está disponible para reservar';
  end if;

  select count(*) into v_ocupados
  from reservas
  where gimnasio_id = new.gimnasio_id
    and fecha = new.fecha
    and hora_inicio = new.hora_inicio
    and estado in ('reservada', 'realizada');

  if v_ocupados >= v_cupos then
    if new.sobrecupo and exists(select 1 from perfiles where id = auth.uid()) then
      return new;
    end if;
    raise exception 'No quedan cupos disponibles para ese turno';
  end if;

  -- Una reserva normal nunca queda marcada como sobrecupo.
  new.sobrecupo := false;
  return new;
end;
$$;

-- El dueño puede editar filas de `reservas` directamente: tampoco así se mueve o
-- revive una reserva en un día bloqueado.
create or replace function reservas_check_dia_bloqueado_update()
returns trigger
language plpgsql
as $$
begin
  if new.estado <> 'cancelada'
    and (new.fecha is distinct from old.fecha or old.estado = 'cancelada')
    and exists(
      select 1 from dias_bloqueados
      where gimnasio_id = new.gimnasio_id and fecha = new.fecha
    )
  then
    raise exception 'dia_bloqueado';
  end if;
  return new;
end;
$$;

create trigger trg_reservas_dia_bloqueado_update
  before update on reservas
  for each row execute function reservas_check_dia_bloqueado_update();

-- Redefine 0006: los días bloqueados no ofrecen disponibilidad.
create or replace function turnos_disponibilidad(
  p_gimnasio_id uuid,
  p_desde date,
  p_hasta date
)
returns table (
  fecha date,
  hora_inicio time,
  duracion_min smallint,
  cupos smallint,
  cupos_ocupados bigint
)
language sql
security definer
set search_path = public
stable
as $$
  select
    d.fecha,
    h.hora_inicio,
    h.duracion_min,
    h.cupos,
    count(r.id) filter (where r.estado in ('reservada', 'realizada')) as cupos_ocupados
  from generate_series(p_desde, p_hasta, interval '1 day') as d(fecha)
  join horarios_disponibles h
    on h.gimnasio_id = p_gimnasio_id
   and h.activo = true
   and h.dia_semana = extract(dow from d.fecha)
  left join reservas r
    on r.gimnasio_id = p_gimnasio_id
   and r.fecha = d.fecha::date
   and r.hora_inicio = h.hora_inicio
  where p_gimnasio_id in (
    select gimnasio_id from perfiles where id = auth.uid()
    union
    select gimnasio_id from alumnos where user_id = auth.uid()
  )
  and not exists (
    select 1 from dias_bloqueados b
    where b.gimnasio_id = p_gimnasio_id and b.fecha = d.fecha::date
  )
  group by d.fecha, h.hora_inicio, h.duracion_min, h.cupos
  order by d.fecha, h.hora_inicio;
$$;

-- Corrige 0006: el `case` devolvía texto y `creado_por` es `origen_cambio`, así que
-- reprogramar fallaba siempre.
create or replace function reprogramar_reserva(
  p_reserva_id uuid,
  p_nueva_fecha date,
  p_nueva_hora time
)
returns reservas
language plpgsql
as $$
declare
  v_original reservas;
  v_nueva reservas;
begin
  select * into v_original from reservas where id = p_reserva_id;
  if not found then
    raise exception 'La reserva no existe o no tienes acceso a ella';
  end if;

  update reservas set estado = 'cancelada' where id = p_reserva_id;

  insert into reservas (
    gimnasio_id, alumno_id, fecha, hora_inicio, duracion_min, creado_por, reserva_previa_id
  )
  values (
    v_original.gimnasio_id,
    v_original.alumno_id,
    p_nueva_fecha,
    p_nueva_hora,
    v_original.duracion_min,
    case when exists(select 1 from perfiles where id = auth.uid())
      then 'dueño' else 'alumno' end::origen_cambio,
    v_original.id
  )
  returning * into v_nueva;

  return v_nueva;
end;
$$;
