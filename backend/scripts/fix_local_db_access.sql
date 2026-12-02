-- Keep "postgres" as the permanent owner of the database and its objects, and
-- grant the application role the access it needs to read, write and run the
-- Django app. Schema changes (migrations) must be run as "postgres".
--
-- Run as the PostgreSQL superuser (postgres). No table data is deleted.

\set ON_ERROR_STOP on

-- Restore postgres ownership if a previous repair attempt changed it.
ALTER DATABASE "254_revamp" OWNER TO postgres;

\connect "254_revamp"

ALTER SCHEMA public OWNER TO postgres;

GRANT CONNECT ON DATABASE "254_revamp" TO active_love;
GRANT USAGE, CREATE ON SCHEMA public TO active_love;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO active_love;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO active_love;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO active_love;

-- Objects created later by postgres (for example during a migration) are
-- automatically usable by the application role.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO active_love;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL PRIVILEGES ON SEQUENCES TO active_love;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL PRIVILEGES ON FUNCTIONS TO active_love;

\echo 'postgres remains the owner; active_love has been granted access.'
