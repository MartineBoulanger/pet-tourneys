// The standalone Node CLI cannot resolve Next.js path aliases.
import { Constants } from '../../types/pets.types';
import { battleLogName } from './names';
import { blizzardFetch } from '../blizzard/client';

const enums = Constants.pets.Enums;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a pet data object');
  }

  return value as Record<string, unknown>;
}

function id(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0)
    throw new Error('Invalid pet or ability ID');

  return value;
}

function label(value: unknown, field: string) {
  if (typeof value !== 'string' || !value.trim())
    throw new Error('Invalid ' + field);

  return value.trim();
}

function flag(value: unknown, field: string) {
  if (value === 1 || value === true) return true;

  if (value === 0 || value === false) return false;

  throw new Error('Invalid flag: ' + field);
}

function stat(value: unknown, field: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
    throw new Error('Invalid ' + field);

  return value;
}

function choice<T extends string>(
  values: readonly T[],
  raw: unknown,
  field: string,
): T {
  const normalize = (s: string) => s.toLowerCase().replace(/[-_ ]/g, '');
  const key = normalize(label(raw, field));
  const result = values.find((v) => normalize(v) === key);

  if (!result) throw new Error('Unknown ' + field + ': ' + raw);

  return result;
}

async function blizzard(path: string) {
  return blizzardFetch(path, {
    namespace: 'static-eu',
    locale: 'en_US',
    signal: AbortSignal.timeout(20000),
  });
}

export async function getPetIndex() {
  const { pets } = record(await blizzard('/data/wow/pet/index'));

  if (!Array.isArray(pets) || !pets.length)
    throw new Error('Empty Blizzard index');

  return pets.map((entry) => {
    const pet = record(entry);
    return { id: id(pet.id), name: label(pet.name, 'name') };
  });
}

export async function getBlizzardPet(speciesId: number) {
  const pet = record(await blizzard('/data/wow/pet/' + id(speciesId)));

  if (pet.id !== speciesId) throw new Error('Blizzard species mismatch');

  const icon = new URL(label(pet.icon, 'icon'));

  if (icon.origin !== 'https://render.worldofwarcraft.com')
    throw new Error('Unexpected Blizzard icon host');

  const source = pet.source && record(pet.source).name;
  return {
    ...(typeof pet.description === 'string' && pet.description.trim()
      ? { description: pet.description.trim() } : {}),
    ...(enums.sources.find(value => value === source)
      ? { source: String(source) } : {}),
    id: speciesId,
    npc_id: id(record(pet.creature).id),
    name: battleLogName(label(pet.name, 'name')),
    icon_url: icon.href,
    is_vanity: !flag(pet.is_battlepet, 'is_battlepet'),
    is_alliance: flag(pet.is_alliance_only, 'is_alliance_only'),
    is_horde: flag(pet.is_horde_only, 'is_horde_only'),
    is_capturable: flag(pet.is_capturable, 'is_capturable'),
    abilities: pet.abilities,
  };
}

export async function getXuFuPet(npcId: number): Promise<unknown> {
  const res = await fetch(
    'https://www.wow-petguide.com/API/pet_data.php?id=' + id(npcId),
    {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
      cache: 'no-store',
    },
  );

  const body = await res.text();

  if (/cf-chl|cf_chl|<title>Just a moment/i.test(body))
    throw new Error('Xu-Fu Cloudflare challenge (HTTP ' + res.status + ')');

  if (!res.ok) throw new Error('Xu-Fu HTTP ' + res.status);

  try {
    return JSON.parse(body);
  } catch {
    throw new Error('Xu-Fu returned invalid JSON');
  }
}

export function mapPet(
  pet: Awaited<ReturnType<typeof getBlizzardPet>>,
  response: unknown,
) {
  if (!Array.isArray(response) || response.length !== 1)
    throw new Error('Expected exactly one Xu-Fu pet');

  const x = record(response[0]);

  if (x.PetID !== pet.npc_id || x.RematchID !== pet.id)
    throw new Error('Xu-Fu NPC or species mismatch');

  const { abilities, ...base } = pet;

  const keys = [
    'ability_1',
    'ability_2',
    'ability_3',
    'ability_4',
    'ability_5',
    'ability_6',
  ] as const;

  const slots: Partial<Record<(typeof keys)[number], string>> = {};

  if (!pet.is_vanity) {
    if (!Array.isArray(abilities) || abilities.length !== 6)
      throw new Error('Incomplete Blizzard abilities');

    for (const raw of abilities) {
      const entry = record(raw);
      const ability = record(entry.ability);
      const i = [1, 2, 4, 10, 15, 20].indexOf(id(entry.required_level));

      if (
        i < 0 ||
        entry.slot !== i % 3 ||
        slots[keys[i]] ||
        id(ability.id) !== x['Skill' + (i + 1)]
      )
        throw new Error('Ability mismatch at level ' + entry.required_level);

      slots[keys[i]] = label(ability.name, 'ability name');
    }
  }

  const breeds = pet.is_vanity
    ? []
    : enums.breeds.filter((breed) => {
        const key = breed.replace('/', '');
        return flag(x[key], key);
      });

  if (!pet.is_vanity && !breeds.length) throw new Error('Missing breeds');

  // Omit unavailable fields and all manual media from the proposed changes.
  return {
    ...base,
    ...slots,
    type: choice(enums.types, x.Family, 'family'),
    expansion: choice(enums.expansions, x.Expansion, 'expansion'),
    ...(x.Source_Type
      ? { source: choice(enums.sources, x.Source_Type, 'source') }
      : {}),
    ...(typeof x.Description_en_US === 'string' && x.Description_en_US.trim()
      ? { description: x.Description_en_US.trim() }
      : {}),
    is_tradable: flag(x.Cageable, 'Cageable'),
    is_obtainable: flag(x.Obtainable, 'Obtainable'),
    max_owned: id(x.Unique),
    ...(!pet.is_vanity && {
      breeds,
      base_health: stat(x.Health, 'Health'),
      base_power: stat(x.Power, 'Power'),
      base_speed: stat(x.Speed, 'Speed'),
    }),
  };
}

export async function getPetData(speciesId: number) {
  const pet = await getBlizzardPet(speciesId);
  return mapPet(pet, await getXuFuPet(pet.npc_id));
}
