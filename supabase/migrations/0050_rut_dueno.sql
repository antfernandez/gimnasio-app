-- Spec 91: RUT del dueño/a, base de la clave que resulta al resetearla.
alter table perfiles add column if not exists rut integer;
alter table perfiles add column if not exists dig_ver text;

-- El propio usuario no puede cambiar su RUT; solo service_role (superadmin).
create or replace function perfiles_proteger_columnas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.id is distinct from old.id
    or new.gimnasio_id is distinct from old.gimnasio_id
    or new.rol is distinct from old.rol
  then
    raise exception 'No se puede cambiar el rol ni el gimnasio de un perfil';
  end if;
  if new.rut is distinct from old.rut or new.dig_ver is distinct from old.dig_ver then
    raise exception 'No se puede cambiar el RUT de un perfil';
  end if;
  return new;
end;
$$;
