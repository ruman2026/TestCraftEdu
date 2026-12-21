-- One line per table of the public schema: name, row count, order-independent content checksum.
-- Run by dump.sh inside the dump's snapshot and by restore-check.sh on the restored database, so
-- both sides are computed the same way. The settings fix how values print as text.
SET TimeZone = 'UTC';
SET DateStyle = 'ISO, MDY';
SET IntervalStyle = 'postgres';
SET extra_float_digits = 1;
SET bytea_output = 'hex';
SELECT format(
  'SELECT %L || E''\t'' || count(*) || E''\t'' || coalesce(sum((''x'' || substr(md5(t::text), 1, 15))::bit(60)::bigint), 0) FROM public.%I t',
  tablename, tablename)
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename COLLATE "C"
\gexec
