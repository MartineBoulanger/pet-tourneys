import { parseExport } from './addon';
import { byId, comparePets } from './compare';
import type { getBlizzardPet } from './index';

type Pet = ReturnType<typeof parseExport>[number];
type Detail = Awaited<ReturnType<typeof getBlizzardPet>>;
type Catalog = Parameters<typeof comparePets>;
type Value = string | number | boolean | string[] | null;
export type Change = { field: string; before: Value; after: Value };
export type Proposal = {
  id: number;
  name: string;
  kind: 'new' | 'update' | 'skip';
  reason?: string;
  missing: string[];
  changes: Change[];
  icon?: string | null;
  npc?: number;
};
export type Approval = Pick<Proposal, 'id' | 'kind' | 'changes'>;

export function readUpload(text: string) {
  if (
    text.length > 2000000 ||
    !/^\s*PMLPetExportDB\s*=\s*\{/.test(text.replace(/^\uFEFF/, ''))
  )
    throw new Error(
      'Choose a PMLPetExport.lua SavedVariables file (up to 2 MB).',
    );
  return parseExport(text);
}

export function prepare(
  pets: Pet[],
  index: Catalog[1],
  stored: Catalog[2],
  abilities: Catalog[3],
) {
  const report = comparePets(pets, index, stored, abilities);
  const db = byId(stored, true);
  const exported = byId(pets);
  const proposals: Proposal[] = [];
  const changes = new Map<number, Change[]>();
  for (const diff of report.differences) {
    const list = changes.get(diff.id) ?? [];
    list.push({
      field: diff.field,
      before: diff.current as Value,
      after: diff.incoming as Value,
    });
    changes.set(diff.id, list);
  }
  for (const row of report.rows) {
    if (!row.addon || !row.blizzard) continue;
    const pet = exported.get(row.id)!;
    const current = db.get(row.id);
    const reason = /\bDNT\b/i.test(row.name)
      ? 'Internal or test name'
      : !pet.type || pet.is_vanity == null || pet.is_tradable == null
        ? 'Missing journal flags or family'
        : !pet.is_vanity && row.abilityCount !== 6
          ? 'Expected six battle abilities'
          : !current && !pet.expansion
            ? 'Unknown expansion'
            : current?.npc_id != null && current.npc_id !== pet.npc_id
              ? 'NPC ID mismatch'
              : undefined;
    proposals.push({
      id: row.id,
      name: row.name,
      missing: row.missing,
      icon: current?.icon_url as string | null,
      npc: pet.npc_id,
      kind: reason ? 'skip' : current ? 'update' : 'new',
      reason,
      changes: reason ? [] : (changes.get(row.id) ?? []),
    });
  }
  return { proposals, exported, db };
}

export function withDetails(
  row: Proposal,
  pet: Pet,
  detail: Detail,
  current?: Catalog[2][number],
): Proposal {
  if (
    detail.id !== pet.id ||
    detail.npc_id !== pet.npc_id ||
    detail.name !== row.name
  )
    throw new Error('Blizzard identity mismatch');
  if (current) {
    if (current.icon_url === detail.icon_url) return row;
    return {
      ...row,
      changes: [
        ...row.changes,
        {
          field: 'icon_url',
          before: (current.icon_url ?? null) as string | null,
          after: detail.icon_url,
        },
      ],
    };
  }
  if (pet.is_vanity !== detail.is_vanity)
    throw new Error('Battle status mismatch');
  const { ability_ids, ...data } = pet;
  const { id, abilities, ...extra } = detail;
  const values: Record<string, Value | undefined> = { ...extra, ...data };
  delete values.id;
  if (!pet.is_vanity) {
    if (!Array.isArray(abilities) || abilities.length !== 6)
      throw new Error('Incomplete ability list');
    for (const entry of abilities) {
      const i = [1, 2, 4, 10, 15, 20].indexOf(entry.required_level);
      const key = 'ability_' + (i + 1);
      if (
        i < 0 ||
        entry.slot !== i % 3 ||
        values[key] ||
        !entry.ability?.name ||
        entry.ability.id !== ability_ids?.[i]
      )
        throw new Error('Ability mismatch');
      values[key] = entry.ability.name;
    }
  }
  const changes: Change[] = [];
  for (const [field, after] of Object.entries(values))
    if (after != null) changes.push({ field, before: null, after });
  return { ...row, id, changes };
}

// Rebuild the patch from server-side proposals. Never spread submitted values into a write.
export function approvedChanges(row: Proposal, choice: Approval) {
  if (
    row.id !== choice.id ||
    row.kind !== choice.kind ||
    row.kind === 'skip' ||
    !choice.changes.length ||
    (row.kind === 'new' && choice.changes.length !== row.changes.length)
  )
    throw new Error('Invalid or stale selection');
  const fields = new Set(choice.changes.map((c) => c.field));
  const result = row.changes.filter((c) => fields.has(c.field));
  if (
    result.length !== choice.changes.length ||
    result.some((c) => {
      const submitted = choice.changes.find((item) => item.field === c.field);
      return (
        JSON.stringify([c.before, c.after]) !==
        JSON.stringify([submitted?.before, submitted?.after])
      );
    })
  )
    throw new Error('Data changed. Analyze the file again.');
  return result;
}
