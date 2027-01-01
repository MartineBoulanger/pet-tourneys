import { readFile } from 'node:fs/promises';
import { getBlizzardPet, getPetData, getPetIndex, mapPet } from './index';

async function main() {
  const [arg, file] = process.argv.slice(2);

  if (!arg || arg === '--help') {
    console.log([
      'pnpm pets:preview index       Blizzard pet index',
      'pnpm pets:preview 1152        Blizzard + Xu-Fu (live)',
      'pnpm pets:preview 1152 src/lib/pet-sync/chrominius.json   Blizzard + local Xu-Fu data',
      'pnpm pets:test                Offline tests',
    ].join('\n'));
    return;
  }

  if (arg === 'index') {
    const pets = await getPetIndex();
    return console.log({ count: pets.length, sample: pets.slice(0, 3) });
  }

  const species = Number(arg);

  const result = file
    ? mapPet(
        await getBlizzardPet(species),
        JSON.parse(await readFile(file, 'utf8')),
      )
    : await getPetData(species);

  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
