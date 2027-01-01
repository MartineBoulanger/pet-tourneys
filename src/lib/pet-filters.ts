export const petFilters = {
  all: 'All pets',
  image: 'Missing image',
  icon: 'Missing icon',
  breeds: 'Missing breeds',
  stats: 'Missing base stats',
  warcraftpets: 'Missing WarcraftPets URL',
  unobtainable: 'Unobtainable',
  vanity: 'Non-combat pets',
  incomplete: 'Incomplete data',
} as const;

export type PetFilter = keyof typeof petFilters;

// Fixed PostgREST expressions. Never interpolate user input into the filter grammar.
const stats = 'or(base_health.is.null,base_power.is.null,base_speed.is.null)';
const breeds = 'or(breeds.is.null,breeds.eq.{})';
const battle = 'is_vanity.not.is.true';
const icon = 'and(icon.is.null,or(icon_url.is.null,icon_url.eq.""))';
const warcraftpets = 'or(warcraftpets_url.is.null,warcraftpets_url.eq."")';
const abilities = Array.from(
  { length: 6 },
  (_, index) => 'ability_' + (index + 1) + '.is.null',
).join(',');

export const petConditions: Record<Exclude<PetFilter, 'all'>, string> = {
  image: 'image.is.null',
  icon,
  breeds: 'and(' + battle + ',' + breeds + ')',
  stats: 'and(' + battle + ',' + stats + ')',
  warcraftpets,
  unobtainable: 'is_obtainable.is.false',
  vanity: 'is_vanity.is.true',
  incomplete: [
    'image.is.null',
    icon,
    'npc_id.is.null',
    'is_obtainable.is.null',
    'source.is.null',
    'description.is.null',
    'and(' + battle + ',or(' + [stats, breeds, abilities].join(',') + '))',
  ].join(','),
};
