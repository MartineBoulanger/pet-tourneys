import { test } from 'node:test';
import assert from 'node:assert/strict';
import fixture from './chrominius.json';
import { getXuFuPet, mapPet } from './index';

const pet = {
  id: 1152,
  npc_id: 68662,
  name: 'Chrominius',
  is_vanity: false,
  icon_url: 'https://render.worldofwarcraft.com/eu/icons/56/377270.jpg',
  is_alliance: false,
  is_horde: false,
  is_capturable: false,
  abilities: [110, 362, 802, 299, 611, 593]
    .map((id, i) => ({
      ability: { id, name: 'Ability ' + id },
      slot: i % 3,
      required_level: [1, 2, 4, 10, 15, 20][i],
    }))
    .reverse(),
};

test('maps shuffled slots, breeds and cageability without touching manual fields', () => {
  const result = mapPet(pet, fixture);
  assert.equal(result.ability_4, 'Ability 299');
  assert.equal(result.is_tradable, true);
  assert.equal(result.source, 'Drop');
  assert.deepEqual(result.breeds, ['H/H']);
  assert.equal(result.max_owned, 3);
  assert.equal(result.base_health, 7.5);
  for (const key of [
    'icon',
    'image',
    'warcraftpets_url',
    'wowhead_url',
    'xufu_url',
  ])
    assert.ok(!(key in result));
});

test('rejects ambiguous, mismatched and incomplete responses', () => {
  for (const data of [[], [...fixture, ...fixture], null])
    assert.throws(() => mapPet(pet, data));
  for (const patch of [
    { PetID: 1 },
    { RematchID: 1 },
    { Skill3: 1 },
    { PP: null },
    { Expansion: 'Unknown' },
    { Health: null },
    { Unique: 0 },
  ])
    assert.throws(() => mapPet(pet, [{ ...fixture[0], ...patch }]));
});

test('vanity pets do not invent stats or abilities', () => {
  const result = mapPet({ ...pet, is_vanity: true, abilities: undefined }, [
    { ...fixture[0], Cageable: 0, Obtainable: 0 },
  ]);
  assert.equal(result.is_tradable, false);
  assert.equal(result.is_obtainable, false);
  assert.ok(!('ability_1' in result || 'breeds' in result));
});

test('Xu-Fu requests the NPC ID and reports blocked or malformed responses', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json(fixture),
  );
  assert.deepEqual(await getXuFuPet(68662), fixture);
  assert.equal(
    mock.mock.calls[0].arguments[0],
    'https://www.wow-petguide.com/API/pet_data.php?id=68662',
  );
  mock.mock.mockImplementation(
    async () =>
      new Response('<title>Just a moment...</title>', { status: 403 }),
  );
  await assert.rejects(getXuFuPet(68662), /Cloudflare/);
  mock.mock.mockImplementation(async () => new Response('invalid'));
  await assert.rejects(getXuFuPet(68662), /invalid JSON/);
});

import { parseExport } from './addon';

test('reads only PML rows and preserves zero expansion and unknown limits', () => {
  const lua =
    'PMLPetExportDB = { ["count"] = 1, ["rows"] = { "PML1|1152|68662|2|0|1|1|0|1|7.5|8.5|8|3,6|110,362,802,299,611,593", }, }';
  const [pet] = parseExport(lua);
  assert.deepEqual(pet.breeds, ['B/B', 'H/H']);
  assert.equal(pet.expansion, 'Classic');
  assert.equal(pet.max_owned, undefined);
  assert.throws(() => parseExport(lua.replace('= 1,', '= 2,')));
});

test('preserves negative base speed while rejecting signed IDs', () => {
  const lua =
    'PMLPetExportDB = { ["count"] = 1, ["rows"] = { "PML1|1903|107206|5|6|1|0|1|1|9.5|8.5|-1.375|6|778,369,631,449,310,1360", }, }';
  assert.equal(parseExport(lua)[0].base_speed, -1.375);
  assert.throws(() => parseExport(lua.replace('1903', '-1903')));
  assert.throws(() => parseExport(lua.replace('778', '-778')));
});

import { comparePets } from './compare';

test('comparison separates missing values, conflicts and unlisted pets', () => {
  const lua =
    'PMLPetExportDB = { ["count"] = 1, ["rows"] = { "PML1|1152|68662|2|4|1|1|0|1|7.5|8.5|8|3,6|110,362,802,299,611,593", }, }';
  const stored = {
    id: 1152,
    name: 'Chrominius',
    breeds: ['H/H', 'B/B'],
    base_speed: 7,
  };
  const report = comparePets(
    parseExport(lua),
    [stored, { id: 39, name: 'Test' }],
    [stored, { id: 4634, name: 'Grinner' }],
    [{ id: 110, name: 'Bite' }],
  );
  assert.equal(report.groups.blizzard, 1);
  assert.equal(report.groups.database, 1);
  assert.equal(report.fills.ability_1, 1);
  assert.deepEqual(report.conflicts, { base_speed: 1 });
  assert.equal(report.fills.max_owned, undefined);
});

test('keeps parser aliases and distinguishes assigned teams from possible NPCs', () => {
  const lua =
    'PMLPetExportDB = { ["count"] = 1, ["rows"] = { "PML1|1400|79180|6|5|1|0|0|0|6.5|9|8.5|3|472,471,650,,,", }, }';
  const [pet] = parseExport(lua);
  const { rows, conflicts } = comparePets(
    [pet, { ...pet, id: 2076 }],
    [
      { id: 2076, name: 'SpeedyNumberIII' },
      { id: 731, name: 'Xu-Fu, Cub of Xuen' },
    ],
    [{ id: 731, name: 'Xu-Fu - Cub of Xuen' }],
    [{ id: 472, name: 'Test' }],
  );
  assert.equal(conflicts.name, undefined);
  assert.deepEqual(rows.find((r) => r.id === 1400)?.targetIds, [79179]);
  assert.ok(rows.find((r) => r.id === 2076)?.reviewReason);
});

import { approvedChanges, prepare, readUpload, withDetails } from './plan';

const exportText =
  'PMLPetExportDB = { ["count"] = 1, ["rows"] = { "PML1|1152|68662|2|4|1|1|0|1|7.5|8.5|8|6|110,362,802,299,611,593", }, }';
const journal = readUpload(exportText);
test('reads the journal limit while keeping older exports compatible', () => {
  const withLimit = (limit: string) =>
    readUpload(exportText.replace('611,593"', '611,593|' + limit + '"'))[0];
  assert.equal(journal[0].max_owned, undefined);
  assert.equal(withLimit('3').max_owned, 3);
  assert.equal(withLimit('1').max_owned, 1);
  assert.equal(withLimit('').max_owned, undefined);
  assert.throws(() => withLimit('-1'));
});
const skillRows = pet.abilities.map((a) => a.ability);

test('new records require the entire reviewed proposal and confirmed identity', () => {
  const [row] = prepare(journal, [pet], [], skillRows).proposals;
  assert.equal(row.kind, 'new');
  const full = withDetails(row, journal[0], pet);
  const fields = approvedChanges(full, full).map((c) => c.field);
  assert.ok(fields.includes('icon_url') && fields.includes('ability_6'));
  assert.ok(!fields.includes('image') && !fields.includes('id'));
  assert.throws(() =>
    approvedChanges(full, { ...full, changes: full.changes.slice(1) }),
  );
  assert.throws(() => withDetails(row, journal[0], { ...pet, npc_id: 1 }));
});

test('rejects stale approvals, foreign fields and changes to fields outside the selection', () => {
  const stored = {
    id: pet.id,
    name: pet.name,
    base_speed: 4,
    image: 'keep',
    icon_url: null,
  };
  const [row] = prepare(journal, [pet], [stored], skillRows).proposals;
  const selected = {
    ...row,
    changes: row.changes.filter((c) => c.field === 'base_speed'),
  };
  assert.deepEqual(approvedChanges(row, selected), [
    { field: 'base_speed', before: 4, after: 8 },
  ]);
  const [stale] = prepare(
    journal,
    [pet],
    [{ ...stored, base_speed: 5 }],
    skillRows,
  ).proposals;
  assert.throws(() => approvedChanges(stale, selected));
  assert.throws(() =>
    approvedChanges(row, {
      ...selected,
      changes: [{ field: 'image', before: 'keep', after: null }],
    }),
  );
  assert.throws(() =>
    approvedChanges(row, {
      ...selected,
      changes: [{ field: 'base_speed', before: 4, after: 9 }],
    }),
  );
});

test('skips DNT and incomplete battle pets, ignores unindexed records and accepts vanity pets', () => {
  const rows = prepare(
    journal,
    [{ ...pet, name: '[DNT] Test' }],
    [],
    skillRows,
  ).proposals;
  assert.equal(rows[0].kind, 'skip');
  assert.equal(
    prepare([{ ...journal[0], ability_ids: [1, 2, 3] }], [pet], [], skillRows)
      .proposals[0].kind,
    'skip',
  );
  assert.equal(
    prepare(journal, [{ ...pet, id: 1 }], [], skillRows).proposals.length,
    0,
  );
  const vanity = { ...journal[0], is_vanity: true, ability_ids: undefined };
  assert.equal(
    prepare([vanity], [pet], [], skillRows).proposals[0].kind,
    'new',
  );
  assert.throws(() => readUpload('not a SavedVariables file'));
});
