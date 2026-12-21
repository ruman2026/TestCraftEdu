-- Run on a NEW cluster before pg_restore of a logical dump (DEPLOYMENT §9). A dump carries ownership
-- and grants but not the roles themselves or their settings. Mirrors 0007_roles. Set passwords after.
CREATE ROLE app_web LOGIN;
CREATE ROLE app_worker LOGIN;
CREATE ROLE backup LOGIN;
ALTER ROLE app_web SET statement_timeout = '10s';
ALTER ROLE app_worker SET statement_timeout = '120s';
GRANT pg_monitor TO app_worker;
GRANT pg_read_all_data TO backup;
