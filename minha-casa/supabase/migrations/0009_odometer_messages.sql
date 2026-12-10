-- =============================================================================
-- 0009 – Mensagens do odômetro no formato brasileiro (9.000 km em vez de 9000.0 km).
-- =============================================================================
create or replace function public.fmt_km(p numeric)
returns text language sql immutable as $$
  select regexp_replace(translate(to_char(p, 'FM999,999,990.0'), ',.', '.,'), ',0$', '') || ' km'
$$;

create or replace function public.validate_odometer(p_vehicle uuid, p_id uuid, p_at timestamptz, p_odometer numeric)
returns void language plpgsql as $$
declare
  v_prev numeric;
  v_next numeric;
  v_acq numeric;
begin
  if p_odometer is null then return; end if;
  select acquisition_odometer into v_acq from public.vehicles where id = p_vehicle;
  if p_odometer < coalesce(v_acq, 0) then
    raise exception 'Odômetro (%) menor que a quilometragem na aquisição (%).', public.fmt_km(p_odometer), public.fmt_km(v_acq) using errcode = 'P0002';
  end if;
  select max(odometer) into v_prev from public.v_odometer_events
   where vehicle_id = p_vehicle and id <> p_id and at < p_at;
  select min(odometer) into v_next from public.v_odometer_events
   where vehicle_id = p_vehicle and id <> p_id and at > p_at;
  if v_prev is not null and p_odometer < v_prev then
    raise exception 'Odômetro (%) menor que um registro anterior (%).', public.fmt_km(p_odometer), public.fmt_km(v_prev) using errcode = 'P0002';
  end if;
  if v_next is not null and p_odometer > v_next then
    raise exception 'Odômetro (%) maior que um registro posterior (%).', public.fmt_km(p_odometer), public.fmt_km(v_next) using errcode = 'P0002';
  end if;
end $$;
