# Reference only

These are the pre-migration schema and sample quest seed, **not** an install path. They have different tables, column types and constraints. Do not apply them to a realm. To recreate the historical seed file only, run `node db/legacy/generate_quest_seed_sql.js`.

Current deployments apply [ordered migrations](../migrations/) and read the [quest catalog](../quest_templates.json) directly.
