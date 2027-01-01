import { Constants } from '../../types/pets.types';

// PetMatch/Core/Constants.lua, keyed by game ID (not Supabase enum order).
const breeds = [
  'B/B',
  'P/P',
  'S/S',
  'H/H',
  'H/P',
  'P/S',
  'H/S',
  'P/B',
  'S/B',
  'H/B',
] as const;

const families = [
  'Humanoid',
  'Dragonkin',
  'Flying',
  'Undead',
  'Critter',
  'Magic',
  'Elemental',
  'Beast',
  'Aquatic',
  'Mechanical',
] as const;

const expansions = Constants.pets.Enums.expansions;

function optionalStat(raw: string) {
  if (!raw) return undefined;

  if (!/^-?\d+(\.\d+)?$/.test(raw) || !Number.isFinite(Number(raw)))
    throw new Error('Invalid export value: ' + raw);

  return Number(raw);
}

function optionalId(raw: string) {
  if (!raw) return undefined;
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)))
    throw new Error('Invalid export ID: ' + raw);
  return Number(raw);
}

function flag(raw: string) {
  if (!raw) return undefined;

  if (raw !== '0' && raw !== '1') throw new Error('Invalid pet flag');

  return raw === '1';
}

// Parse only the numeric records, never execute SavedVariables as Lua.
export function parseExport(lua: string) {
  const count = Number(lua.match(/\["count"\]\s*=\s*(\d+)/)?.[1]);
  const seen = new Set<number>();

  const pets = Array.from(lua.matchAll(/"PML1\|([^"]*)"/g), ([, row]) => {
    const fields = row.split('|');

    if (fields.length !== 13 && fields.length !== 14)
      throw new Error('Invalid PML record');

    const [
      species,
      npc,
      family,
      exp,
      battle,
      cage,
      unique,
      obtainable,
      h,
      p,
      s,
      ids,
      skills,
      limit = '',
    ] = fields;

    const id = optionalId(species);
    const npc_id = optionalId(npc);

    if (!id || !npc_id || seen.has(id))
      throw new Error('Invalid or duplicate species ' + species);

    seen.add(id);

    const possible = ids
      ? ids.split(',').map((value) => {
          const breed = breeds[Number(value) - 3];
          if (!breed) throw new Error('Unknown breed ID ' + value);
          return breed;
        })
      : undefined;

    const canBattle = flag(battle);
    const isUnique = flag(unique);
    const maxOwned = optionalId(limit);
    if (maxOwned != null && (maxOwned < 1 || maxOwned > 32767))
      throw new Error('Invalid collection limit for species ' + species);

    return {
      id,
      npc_id,
      type: families[Number(family) - 1],
      expansion: exp ? expansions[Number(exp)] : undefined,
      is_vanity: canBattle === undefined ? undefined : !canBattle,
      is_tradable: flag(cage),
      is_obtainable: flag(obtainable),
      max_owned: maxOwned ?? (isUnique ? 1 : undefined),
      ...(canBattle && {
        base_health: optionalStat(h),
        base_power: optionalStat(p),
        base_speed: optionalStat(s),
        breeds: possible,
        ability_ids: skills.split(',').map(optionalId),
      }),
    };
  });

  if (!pets.length || count !== pets.length)
    throw new Error('Missing or incomplete PML export');

  return pets;
}
