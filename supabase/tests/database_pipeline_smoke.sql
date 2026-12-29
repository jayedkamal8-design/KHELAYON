-- Read-only integration smoke test for the automated database pipeline.
select public.khelayon_database_pipeline_probe() as probe;
