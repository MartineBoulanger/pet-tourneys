import { readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { getPetIndex } from './index';
import { comparePets } from './compare';

function summary({ rows, differences }: ReturnType<typeof comparePets>) {
  const candidates = rows.filter((r) => r.blizzard && !r.database && !r.reviewReason);
  const pending = rows.filter(r => r.reviewReason && (r.blizzard || r.database));
  const targets = rows.filter(r => r.targetIds.length);
  const existing = rows.filter((r) => r.database);
  const review = existing.filter((r) => r.changes.length);
  const lines = [
    '# PML – vergelijking van petgegevens',
    '',
    'Gekoppeld op Species ID met de teams uit PetMatch. Er is niets opgeslagen in Supabase.',
    '',
    '## Targetteams en uitzonderingen',
    '',
    targets.length + ' soorten in PetMatch-teams, waarvan ' +
      targets.filter(r => r.blizzard).length + ' ook in de Blizzard-index.',
    'Zonder koppeling in PetMatch blijven drie abilities of een DNT-naam een aanwijzing. Ontbrekende breeds bewijzen geen releasedatum.',
    '',
    ...pending.map(r => '- ' + r.id + ' ' + r.name + ' — ' + r.reviewReason),
    '',
    '## Kandidaten uit de Blizzard-index (' + candidates.length + ')',
    '',
    'Een lege lijst met ontbrekende velden zegt niets over de verkrijgbaarheid. Controleer ook de bron en het icoon vóór import.',
    '',
    '| ID | Naam | Type | Ontbreekt in export of abilitytabel |',
    '|---:|---|---|---|',
    ...candidates.map((r) =>
      [
        r.id,
        r.name,
        r.vanity ? 'Vanity' : 'Battle',
        r.addon ? r.missing.join(', ') || '—' : 'Hele pet',
      ].join(' | '),
    ),
    '',
    '## In PML buiten de Blizzard-index',
    ...existing
      .filter((r) => !r.blizzard)
      .map((r) => '- ' + r.id + ' ' + r.name),
    '',
    '## Bestaande waarden die afwijken (' + review.length + ' pets)',
    '',
    'Namen volgen de schrijfwijze van de battle logs. Lege databasevelden zijn apart geteld in pet-comparison.json.',
    '',
    '| ID | Naam | Veld | PML | Externe waarde |',
    '|---:|---|---|---|---|',
    ...differences
      .filter((d) => rows.find((r) => r.id === d.id)?.changes.includes(d.field))
      .map((d) => [d.id, d.name, d.field, d.current, d.incoming].join(' | ')),
    '',
    '## Ontbrekende gegevens voor bestaande PML-pets',
    ...existing
      .filter((r) => r.missing.length)
      .map((r) => '- ' + r.id + ' ' + r.name + ' — ' + r.missing.join(', ')),
  ];
  return lines.join('\n') + '\n';
}

async function main() {
  const input = process.argv[2] ?? 'src/lib/pet-sync/pets.json';
  const pets = JSON.parse(await readFile(input, 'utf8'));
  const db = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
  ).schema('pets');
  async function load(table: 'pets' | 'abilities') {
    const columns =
      table === 'abilities'
        ? 'id,name'
        : 'id,name,npc_id,type,expansion,is_vanity,is_tradable,is_obtainable,max_owned,base_health,base_power,base_speed,breeds,ability_1,ability_2,ability_3,ability_4,ability_5,ability_6';
    const rows: { id: number; name: string }[] = [];
    for (;;) {
      const { data, error, count } = await db
        .from(table)
        .select(columns, { count: 'exact' })
        .order('id')
        .range(rows.length, rows.length + 499)
        .overrideTypes<typeof rows, { merge: false }>();
      if (error) throw new Error(error.message);
      if (!data?.length || !count) throw new Error('Incomplete ' + table);
      rows.push(...data);
      if (rows.length === count) return rows;
      if (rows.length > count)
        throw new Error('Row count changed during comparison');
    }
  }
  const [index, stored, abilities] = await Promise.all([
    getPetIndex(),
    load('pets'),
    load('abilities'),
  ]);
  const report = comparePets(pets, index, stored, abilities);
  const output = 'pet-comparison.json';
  await writeFile('pet-comparison.md', summary(report));
  await writeFile(
    output,
    JSON.stringify({ generatedAt: new Date(), ...report }, null, 2),
  );
  console.log({
    groups: report.groups,
    fills: report.fills,
    conflicts: report.conflicts,
    output,
  });
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
