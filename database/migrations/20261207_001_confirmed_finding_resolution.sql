alter table public.hallazgos add column cierre_confirmado boolean not null default false;

alter table public.hallazgos drop constraint hallazgos_cierre_check;
alter table public.hallazgos add constraint hallazgos_cierre_check check (
  (estado = 'CERRADO' and servicio_cierre_id is not null and fecha_cierre is not null
    and evidencias_cierre_storage_paths is not null
    and (cierre_confirmado or jsonb_array_length(evidencias_cierre_storage_paths) > 0))
  or
  (estado <> 'CERRADO' and servicio_cierre_id is null and fecha_cierre is null
    and evidencias_cierre_storage_paths is null and not cierre_confirmado)
);
