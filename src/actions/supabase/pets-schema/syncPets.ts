'use server';

import { revalidatePath } from 'next/cache';
import { getUserSession } from '@/actions/supabase/api-schema/auth/getUserSession';
import { sbServer } from '@/lib/supabase/server';
import { getPetIndex, getBlizzardPet } from '@/lib/pet-sync';
import {
  prepare,
  readUpload,
  withDetails,
  approvedChanges,
  type Approval,
  type Proposal,
} from '@/lib/pet-sync/plan';

async function authorize() {
  const session = await getUserSession();
  if (session?.user?.role !== 'admin')
    throw new Error('Administrator access required.');
}

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Unexpected synchronization error';
}

async function catalog(text: string, ids?: number[]) {
  const pets = readUpload(text);
  const db = (await sbServer()).schema('pets');
  async function load(table: 'pets' | 'abilities') {
    const columns =
      table === 'abilities'
        ? 'id,name'
        : 'id,name,npc_id,icon_url,type,expansion,is_vanity,is_tradable,is_obtainable,max_owned,base_health,base_power,base_speed,breeds,ability_1,ability_2,ability_3,ability_4,ability_5,ability_6';
    const rows: { id: number; name: string }[] = [];
    do {
      const query = db.from(table).select(columns, { count: 'exact' });
      if (ids && table === 'pets') query.in('id', ids);
      const { data, error, count } = await query
        .order('id')
        .range(rows.length, rows.length + 499)
        .overrideTypes<typeof rows, { merge: false }>();
      if (error) throw new Error(error.message);
      rows.push(...data);
      if (count === rows.length) return rows;
      if (!data.length || count == null || rows.length > count)
        throw new Error('Incomplete ' + table);
    } while (true);
  }
  const [index, stored, abilities] = await Promise.all([
    getPetIndex(),
    load('pets'),
    load('abilities'),
  ]);
  if (!ids && !stored.length)
    throw new Error('Cannot read the existing pet catalog.');
  const selected = ids ? pets.filter((p) => ids.includes(p.id)) : pets;
  const plan = prepare(selected, index, stored, abilities);
  return { ...plan, dbClient: db, count: pets.length };
}

async function enrich(
  plan: Awaited<ReturnType<typeof catalog>>,
  row: Proposal,
) {
  return withDetails(
    row,
    plan.exported.get(row.id)!,
    await getBlizzardPet(row.id),
    plan.db.get(row.id),
  );
}

export async function analyzePets(text: string) {
  await authorize();
  try {
    const plan = await catalog(text);
    const fresh = plan.proposals.filter((p) => p.kind === 'new');
    for (let i = 0; i < fresh.length; i += 4) {
      await Promise.all(
        fresh.slice(i, i + 4).map(async (row) => {
          try {
            Object.assign(row, await enrich(plan, row));
          } catch (error) {
            row.kind = 'skip';
            row.reason = message(error);
          }
        }),
      );
    }
    return { rows: plan.proposals, total: plan.count };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function previewIcons(ids: number[]) {
  await authorize();
  if (ids.length > 12) throw new Error('Too many icons');
  const results = [];
  for (let i = 0; i < ids.length; i += 4) {
    results.push(
      ...(await Promise.all(
        ids.slice(i, i + 4).map(async (id) => {
          try {
            const pet = await getBlizzardPet(id);
            return { id, npc: pet.npc_id, url: pet.icon_url };
          } catch {
            return { id, npc: null, url: null };
          }
        }),
      )),
    );
  }
  return results;
}

export async function applyPets(text: string, choices: Approval[]) {
  await authorize();
  if (
    !choices.length ||
    choices.length > 24 ||
    new Set(choices.map((c) => c.id)).size !== choices.length
  )
    throw new Error('Invalid batch');
  const plan = await catalog(
    text,
    choices.map((c) => c.id),
  );
  const results = [];
  for (let i = 0; i < choices.length; i += 4) {
    results.push(
      ...(await Promise.all(
        choices.slice(i, i + 4).map(async (choice) => {
          const id = choice.id;
          try {
            let row = plan.proposals.find((p) => p.id === id);
            if (!row || row.kind !== choice.kind || row.kind === 'skip')
              throw new Error('Review again');
            if (
              row.kind === 'new' ||
              choice.changes.some((c) => c.field === 'icon_url')
            )
              row = await enrich(plan, row);
            const changes = approvedChanges(row, choice);
            const patch = Object.fromEntries(
              changes.map((c) => [c.field, c.after]),
            );
            const table = plan.dbClient.from('pets');
            const query =
              row.kind === 'new'
                ? table.insert({ id, ...patch })
                : table.update(patch).eq('id', id);
            if (row.kind === 'update') {
              for (const { field, before } of changes) {
                if (before == null) query.is(field, null);
                else
                  query.eq(
                    field,
                    Array.isArray(before)
                      ? '{' + before.join(',') + '}'
                      : before,
                  );
              }
            }
            const { data, error } = await query.select('id').single();
            if (error || !data)
              throw new Error(
                error?.message ?? 'Record changed. Review again.',
              );
            return { id, error: null };
          } catch (error) {
            return { id, error: message(error) };
          }
        }),
      )),
    );
  }
  revalidatePath('/admin-panel/pets');
  revalidatePath('/pets', 'layout');
  return results;
}
