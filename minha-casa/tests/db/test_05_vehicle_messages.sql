-- Mensagens do odômetro em pt-BR (migração 0009).
\set ON_ERROR_STOP 1
\set QUIET 1
reset role;
do $$
begin
  perform t.eq(public.fmt_km(9000), '9.000 km', 'milhar com ponto');
  perform t.eq(public.fmt_km(123456.5), '123.456,5 km', 'decimal com vírgula');
  perform t.eq(public.fmt_km(0), '0 km', 'zero');
end $$;
select set_config('t.f4', (select id from public.families where name = 'Casa da Dora')::text, false) \g /dev/null
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d4', false) \g /dev/null
set role authenticated;
do $$
declare f uuid := current_setting('t.f4')::uuid; v uuid;
begin
  insert into public.vehicles (family_id, nickname, acquisition_odometer) values (f, 'Carro D', 10000) returning id into v;
  insert into public.odometer_readings (family_id, vehicle_id, read_at, odometer) values (f, v, '2026-05-01 10:00-03', 12000);
  perform t.fails(format($q$insert into public.odometer_readings (family_id, vehicle_id, read_at, odometer) values (%L, %L, '2026-05-02 10:00-03', 11500)$q$, f, v),
                  'menor que um registro anterior (12.000 km)', 'mensagem formatada');
  perform t.fails(format($q$insert into public.odometer_readings (family_id, vehicle_id, read_at, odometer) values (%L, %L, '2026-04-02 10:00-03', 9000)$q$, f, v),
                  '(9.000 km) menor que a quilometragem na aquisição (10.000 km)', 'mensagem de aquisição formatada');
end $$;
reset role;
\echo '  ok: mensagens do odômetro em pt-BR'
