import { readFile, writeFile } from 'node:fs/promises';
import { parseExport } from './addon';

async function main() {
  const [, , path, output] = process.argv;

  if (!path)
    throw new Error('Usage: pnpm pets:export <PMLPetExport.lua> [output.json]');

  const pets = parseExport(await readFile(path, 'utf8'));

  console.log({
    species: pets.length,
    missingExpansion: pets.filter((p) => !p.expansion).length,
    missingBreeds: pets.filter((p) => p.is_vanity === false && !p.breeds)
      .length,
    missingStats: pets.filter(
      (p) =>
        p.is_vanity === false &&
        [p.base_health, p.base_power, p.base_speed].includes(undefined),
    ).length,
    sample: pets.find((p) => p.id === 1152) ?? pets[0],
  });

  if (output)
    await writeFile(output, JSON.stringify(pets, null, 2), { flag: 'wx' });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
