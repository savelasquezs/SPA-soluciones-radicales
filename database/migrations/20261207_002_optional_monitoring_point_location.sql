alter table public.dispositivos
  drop constraint dispositivos_ubicacion_check;

alter table public.servicio_dispositivos
  drop constraint servicio_dispositivos_ubicacion_snapshot_check;

alter table public.revisiones_dispositivos
  drop constraint revisiones_dispositivos_ubicacion_snapshot_check;
