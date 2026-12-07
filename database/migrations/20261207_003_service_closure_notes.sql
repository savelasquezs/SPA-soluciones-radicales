alter table public.servicios
  add column observaciones_cierre text[] not null default '{}'
  check (cardinality(observaciones_cierre) <= 20 and array_position(observaciones_cierre, null) is null);
