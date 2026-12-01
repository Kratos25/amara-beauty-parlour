-- Rollback for Phase 1b (catalogue).
-- Removes the catalogue and its triggers. Catalogue history in
-- audit_logs is kept.
-- Do NOT run once Counter billing (Phase 1c) is live: bills will
-- reference catalogue items.
begin;

drop table if exists public.catalog_items;
drop function if exists public.catalog_items_before_write();
drop function if exists public.catalog_items_audit();

commit;
