import type { parseExport } from './addon';
import teams from './target-teams.json';
import { battleLogName } from './names';

const targets = new Map<number, number[]>();
for (const team of teams) {
  for (const id of new Set(team.ids)) {
    if (id) targets.set(id, [...(targets.get(id) ?? []), team.npc]);
  }
}

type Pet = ReturnType<typeof parseExport>[number];
type Row = { id: number; name: string };
type Stored = Row & Record<string, unknown>;
const fields = [
  'npc_id',
  'type',
  'expansion',
  'is_vanity',
  'is_tradable',
  'is_obtainable',
  'max_owned',
  'base_health',
  'base_power',
  'base_speed',
  'breeds',
] as const;

export function byId<T extends { id: number }>(rows: T[], allowEmpty = false) {
  const map = new Map<number, T>();
  for (const row of rows) {
    if (!Number.isSafeInteger(row.id) || row.id <= 0 || map.has(row.id))
      throw new Error('Invalid or duplicate ID: ' + row.id);
    map.set(row.id, row);
  }
  if (!allowEmpty && !map.size) throw new Error('Empty data source');
  return map;
}

export function comparePets(
  pets: Pet[],
  index: Row[],
  stored: Stored[],
  abilities: Row[],
) {
  const addon = byId(pets);
  const blizzard = byId(index);
  const db = byId(stored, true);
  const skills = byId(abilities);
  const differences: {
    id: number;
    name: string;
    field: string;
    current: unknown;
    incoming: unknown;
  }[] = [];
  const fills: Record<string, number> = {};
  const conflicts: Record<string, number> = {};
  const rows = [...new Set([...addon.keys(), ...blizzard.keys(), ...db.keys()])]
    .sort((a, b) => a - b)
    .map((id) => {
      const pet = addon.get(id);
      const ref = blizzard.get(id);
      const saved = db.get(id);
      const name = battleLogName(ref?.name ?? saved?.name ?? '');
      const targetIds = targets.get(id) ?? [];
      const abilityCount = pet?.ability_ids?.filter(Boolean).length ?? 0;
      const reviewReason = /\bDNT\b/i.test(name) ? 'DNT' :
        abilityCount === 3 && !targetIds.length ? '3 abilities, geen bevestigde target' :
        pet?.is_vanity === false && !abilityCount ? 'Battle-pet zonder abilities' : null;
      const missing: string[] = [];
      const changes: string[] = [];
      const additions: string[] = [];
      function compare(field: string, incoming: unknown) {
        if (!saved || incoming == null) return;
        const current = saved[field];
        const normalize = (v: unknown) =>
          Array.isArray(v) ? [...v].sort() : v;
        if (
          JSON.stringify(normalize(current)) ===
          JSON.stringify(normalize(incoming))
        )
          return;
        const empty =
          current == null ||
          current === '' ||
          (Array.isArray(current) && !current.length);
        const counts = empty ? fills : conflicts;
        counts[field] = (counts[field] ?? 0) + 1;
        (empty ? additions : changes).push(field);
        differences.push({ id, name, field, current, incoming });
      }
      if (ref) compare('name', name);
      if (pet && (ref || saved)) {
        for (const field of fields) compare(field, pet[field]);
        if (!pet.expansion) missing.push('expansion');
        if (!pet.is_vanity && abilityCount > 0) {
          if (!pet.breeds?.length) missing.push('breeds');
          if (
            [pet.base_health, pet.base_speed, pet.base_power].some(
              (n) => n == null,
            )
          )
            missing.push('stats');
          for (let i = 0; i < 6; i++) {
            const skill = pet.ability_ids?.[i];
            const ability = skill && skills.get(skill);
            if (ability) compare('ability_' + (i + 1), ability.name);
            else missing.push('ability_' + (i + 1) + ':' + (skill ?? '?'));
          }
        }
      }
      return {
        id,
        name,
        targetIds,
        abilityCount,
        reviewReason,
        addon: !!pet,
        blizzard: !!ref,
        database: !!saved,
        obtainable: pet?.is_obtainable,
        vanity: pet?.is_vanity,
        missing,
        changes,
        additions,
      };
    });
  const groups: Record<string, number> = {};
  for (const r of rows) {
    const key = [
      r.addon && 'addon',
      r.blizzard && 'blizzard',
      r.database && 'database',
    ]
      .filter(Boolean)
      .join('+');
    groups[key] = (groups[key] ?? 0) + 1;
  }
  return { groups, fills, conflicts, rows, differences };
}
