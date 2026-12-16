const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const inputPath = path.join(root, 'quest_templates.json');
const outputPath = path.join(__dirname, 'quest_templates.seed.sql');

const payload = JSON.parse(fs.readFileSync(inputPath, 'utf8'));

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

const lines = [];
lines.push('-- Generated from db/quest_templates.json');
lines.push('BEGIN;');

for (const t of payload.templates || []) {
  lines.push(
    `INSERT INTO quest_templates (` +
      'template_code, quest_type, display_name, description, min_level, max_level, tier, objectives, rewards, cooldown_seconds, repeat_window_hours, faction_lock' +
      `) VALUES (` +
      `${sqlString(t.templateCode)}, ` +
      `${sqlString(t.questType)}, ` +
      `${sqlString(t.displayName)}, ` +
      `${sqlString(t.description)}, ` +
      `${Number(t.minLevel)}, ` +
      `${Number(t.maxLevel)}, ` +
      `${Number(t.tier)}, ` +
      `${sqlString(JSON.stringify(t.objectives))}::jsonb, ` +
      `${sqlString(JSON.stringify(t.rewards))}::jsonb, ` +
      `${Number(t.cooldownSeconds || 0)}, ` +
      `${Number(t.repeatWindowHours || 24)}, ` +
      `${t.factionLock ? sqlString(t.factionLock) : 'NULL'}` +
      `) ON CONFLICT (template_code) DO UPDATE SET ` +
      `quest_type = EXCLUDED.quest_type, ` +
      `display_name = EXCLUDED.display_name, ` +
      `description = EXCLUDED.description, ` +
      `min_level = EXCLUDED.min_level, ` +
      `max_level = EXCLUDED.max_level, ` +
      `tier = EXCLUDED.tier, ` +
      `objectives = EXCLUDED.objectives, ` +
      `rewards = EXCLUDED.rewards, ` +
      `cooldown_seconds = EXCLUDED.cooldown_seconds, ` +
      `repeat_window_hours = EXCLUDED.repeat_window_hours, ` +
      `faction_lock = EXCLUDED.faction_lock;`
  );
}

lines.push('COMMIT;');
lines.push('');

fs.writeFileSync(outputPath, lines.join('\n'));
console.log(`Wrote ${outputPath}`);
