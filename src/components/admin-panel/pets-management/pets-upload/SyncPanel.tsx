'use client';

import { useRef, useState } from 'react';
import type { Change, Proposal } from '@/lib/pet-sync/plan';
import {
  analyzePets,
  applyPets,
  previewIcons,
} from '@/actions/supabase/pets-schema/syncPets';
import {
  Input,
  Form,
  Select,
  Option,
  Checkbox,
  Textarea,
  Heading,
  Paragraph,
  Button,
} from '@/components/ui';
import { FaFileUpload } from 'react-icons/fa';

const button =
  'btn-submit rounded-lg px-4 py-2 disabled:opacity-40 disabled:cursor-not-allowed';
const outline =
  'rounded-lg border border-foreground/30 px-3 py-2 hover:bg-foreground/10 disabled:opacity-40';

const tabs = [
  'All changes',
  'New pets',
  'Overwrites',
  'Skipped',
  'Selected',
] as const;

const pageSize = 25;

const empty = (v: Change['before']) =>
  v == null || v === '' || (Array.isArray(v) && !v.length);

const show = (v: Change['before']) =>
  empty(v) ? 'Empty' : Array.isArray(v) ? v.join(', ') : String(v);

const key = (row: Proposal, c: Change) =>
  row.id + ':' + (row.kind === 'new' ? 'new' : c.field);

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'Unexpected error';

export function SyncPanel() {
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<Proposal[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(new Set<string>());
  const [tab, setTab] = useState<(typeof tabs)[number]>('All changes');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const stop = useRef(false);
  const source = useRef('');

  function reset() {
    setRows([]);
    setSelected(new Set());
    setTotal(0);
    setPage(0);
    setTab('All changes');
    setSearch('');
    setErrors([]);
    setNotice('');
  }

  async function analyze() {
    if (!file) return;
    reset();
    setBusy('Reading the export and checking Blizzard and PML…');
    try {
      if (!file.name.toLowerCase().endsWith('.lua') || file.size > 2000000)
        throw new Error('Choose a .lua file up to 2 MB.');
      source.current = await file.text();
      const result = await analyzePets(source.current);
      if (!result.rows) throw new Error(result.error);
      setTotal(result.total);
      setRows(result.rows);
    } catch (e) {
      setErrors([errorText(e)]);
    } finally {
      setBusy('');
    }
  }

  async function icons() {
    const queue = rows.filter(
      (r) =>
        r.kind === 'update' && !r.changes.some((c) => c.field === 'icon_url'),
    );
    stop.current = false;
    setErrors([]);
    setNotice('');
    const failures: string[] = [];
    try {
      for (let i = 0; i < queue.length && !stop.current; i += 12) {
        setBusy('Checking icons · ' + i + ' / ' + queue.length);
        const batch = queue.slice(i, i + 12);
        const data = await previewIcons(batch.map((r) => r.id));
        const changed = new Map<number, Proposal>();
        for (const item of data) {
          const row = batch.find((r) => r.id === item.id)!;
          if (!item.url || row.npc !== item.npc)
            failures.push(row.name + ': icon unavailable or NPC mismatch');
          else if (item.url !== row.icon)
            changed.set(row.id, {
              ...row,
              changes: [
                ...row.changes,
                {
                  field: 'icon_url',
                  before: row.icon ?? null,
                  after: item.url,
                },
              ],
            });
        }
        setRows((old) => old.map((r) => changed.get(r.id) ?? r));
      }
      setNotice(
        stop.current
          ? 'Icon check stopped. Completed results are available.'
          : 'Icon check complete. Review the proposed URLs below.',
      );
    } catch (e) {
      failures.push(errorText(e));
    } finally {
      setBusy('');
      setErrors(failures);
    }
  }

  const choices = rows
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      changes: r.changes.filter((c) => selected.has(key(r, c))),
    }))
    .filter((c) => c.changes.length);
  const newCount = choices.filter((r) => r.kind === 'new').length;
  async function apply() {
    if (
      !choices.length ||
      !window.confirm(
        'Create ' +
          newCount +
          ' pets and update ' +
          (choices.length - newCount) +
          ' existing pets? Only selected fields will be saved.',
      )
    )
      return;
    stop.current = false;
    const failures: string[] = [];
    let saved = 0;
    setNotice('');
    setErrors([]);
    try {
      for (let i = 0; i < choices.length && !stop.current; i += 24) {
        setBusy('Saving reviewed pets · ' + i + ' / ' + choices.length);
        const batch = choices.slice(i, i + 24);
        const result = await applyPets(source.current, batch);
        const done = new Map<number, Change[]>();
        for (const item of result) {
          if (item.error) failures.push('#' + item.id + ': ' + item.error);
          else done.set(item.id, batch.find((r) => r.id === item.id)!.changes);
        }
        saved += done.size;
        setRows((old) =>
          old.map((row) => {
            const applied = done.get(row.id);
            if (!applied) return row;
            const icon = applied.find((c) => c.field === 'icon_url')?.after;
            return {
              ...row,
              kind: 'update',
              icon: typeof icon === 'string' ? icon : row.icon,
              changes: row.changes.filter(
                (c) => !applied.some((a) => a.field === c.field),
              ),
            };
          }),
        );
        setSelected(
          (old) =>
            new Set([...old].filter((k) => !done.has(Number(k.split(':')[0])))),
        );
      }
    } catch (e) {
      failures.push(errorText(e) + ' Analyze again to verify the last batch.');
    } finally {
      setBusy('');
      setErrors(failures);
      setPage(0);
      setNotice('Confirmed saves: ' + saved + ' of ' + choices.length + '.');
    }
  }

  const groups = [
    rows.filter((r) => r.changes.length),
    rows.filter((r) => r.kind === 'new'),
    rows.filter((r) => r.changes.some((c) => !empty(c.before))),
    rows.filter((r) => r.kind === 'skip'),
    rows.filter((r) => r.changes.some((c) => selected.has(key(r, c)))),
  ];
  const filtered = groups[tabs.indexOf(tab)].filter((r) =>
    (r.name + ' ' + r.id).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const last = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const current = Math.min(page, last);
  function toggle(k: string) {
    const next = new Set(selected);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setSelected(next);
  }
  function selectEmpty() {
    const next = new Set(selected);
    for (const row of filtered)
      if (row.kind === 'update')
        for (const c of row.changes)
          if (empty(c.before) && c.field !== 'name') next.add(key(row, c));
    setSelected(next);
  }

  return (
    <div className='bg-background rounded-lg flex flex-col w-full p-2.5 lg:p-5'>
      <div className='space-y-5'>
        <Paragraph className='text-sm text-foreground/80'>
          Nothing is saved during analysis. Photos, manual links and pets
          missing from the export are preserved.
        </Paragraph>

        <div className='rounded-full w-full h-[1px] my-5 mx-auto bg-blue-grey' />

        <div className='flex flex-col lg:flex-row items-start lg:items-center gap-2.5 lg:gap-5'>
          <label className='cursor-pointer'>
            <input
              type='file'
              accept='.lua'
              aria-label='Pet export'
              disabled={!!busy}
              className='hidden'
              onChange={(e) => {
                reset();
                setFile(e.target.files?.[0]);
              }}
            />
            <div className='btn-inverted flex items-center gap-2 px-4 py-2 border-2 border-dashed rounded-lg hover:border-foreground transition-colors'>
              <FaFileUpload />
              <span>{'Choose Lua File'}</span>
            </div>
          </label>

          {file && (
            <Paragraph className='text-sm text-foreground/80'>
              {`Selected: ${file.name}`}
            </Paragraph>
          )}
        </div>
      </div>

      <div className='rounded-full w-full h-[1px] my-5 mx-auto bg-blue-grey' />

      <Button
        onClick={analyze}
        disabled={!file || !!busy}
        className='self-start'
      >
        Analyze &amp; preview
      </Button>

      <div className='rounded-full w-full h-[1px] my-5 mx-auto bg-blue-grey' />

      <div role='status'>{busy || notice}</div>

      {busy && !busy.startsWith('Reading') && (
        <Button
          variant='inverted'
          onClick={() => {
            stop.current = true;
          }}
        >
          Stop after this batch
        </Button>
      )}

      {errors.length > 0 && (
        <div role='alert' className='max-h-40 overflow-auto text-red'>
          {errors.map((e, i) => (
            <Paragraph key={i}>{e}</Paragraph>
          ))}
        </div>
      )}

      {total > 0 && (
        <fieldset disabled={!!busy} className='space-y-5 min-w-0'>
          <Paragraph>
            <span className='font-bold text-humanoid'>{total}</span>
            {' exported · '}
            <span className='font-bold text-humanoid'>{rows.length}</span>
            {'  in the Blizzard index · '}
            <span className='font-bold text-humanoid'>
              {total - rows.length}
            </span>
            {' outside the index and excluded'}
          </Paragraph>

          <Paragraph className='text-sm text-foreground/80'>
            New pets include Blizzard icons. You can also check existing icons
            in batches. Keep this page open while processing.
          </Paragraph>

          <button className={outline} onClick={icons}>
            Check existing Blizzard icons
          </button>
          <div className='flex flex-wrap gap-2'>
            {tabs.map((t, i) => (
              <button
                key={t}
                aria-pressed={t === tab}
                className={t === tab ? button : outline}
                onClick={() => {
                  setTab(t);
                  setPage(0);
                }}
              >
                {t} ({groups[i].length})
              </button>
            ))}
          </div>

          <div className='rounded-full w-full h-[1px] my-5 mx-auto bg-blue-grey' />

          <input
            type='search'
            aria-label='Search by name or species ID'
            placeholder='Search by name or species ID'
            className='w-full rounded-lg border border-foreground/30 bg-background p-3'
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
          <div className='flex flex-wrap items-center gap-2'>
            <button className={outline} onClick={selectEmpty}>
              Select empty fields across filtered results
            </button>
            <button className={outline} onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
          <div className='sticky top-0 z-10 rounded-lg bg-background p-3 border border-foreground/30 flex flex-wrap items-center justify-between gap-2'>
            <span>
              {newCount} new · {choices.length - newCount} updates across all
              pages
            </span>
            <button
              className={button}
              disabled={!choices.length}
              onClick={apply}
            >
              Apply selected changes
            </button>
          </div>

          <div className='rounded-full w-full h-[1px] my-5 mx-auto bg-blue-grey' />

          {!filtered.length && (
            <Paragraph className='text-muted-foreground text-center bg-light-grey rounded-lg py-5'>
              {'No matching pets'}
            </Paragraph>
          )}

          {filtered
            .slice(current * pageSize, (current + 1) * pageSize)
            .map((row) => (
              <article
                className='rounded-lg bg-light-grey border border-foreground/30 p-2.5 lg:p-5 space-y-2.5'
                key={row.id}
              >
                <Heading as='h3' className='font-medium'>
                  {row.name}{' '}
                  <span className='text-xs text-foreground/80'>#{row.id}</span>
                </Heading>

                {row.reason && (
                  <Paragraph className='text-foreground/80'>
                    {row.reason}
                  </Paragraph>
                )}

                {row.missing.length > 0 && (
                  <Paragraph className='text-yellow-400'>
                    Missing in export or ability catalog:{' '}
                    {row.missing.join(', ')}
                  </Paragraph>
                )}

                {row.kind === 'new' && (
                  <Checkbox
                    label='Create this pet'
                    id='create-this-pet'
                    name='create-this-pet'
                    checked={selected.has(row.id + ':new')}
                    onChange={() => toggle(row.id + ':new')}
                  />
                )}

                {row.changes.map((c) => (
                  <label
                    key={c.field}
                    className='grid gap-2.5 border-t border-background/60 py-2.5 sm:grid-cols-[10rem_1fr_1fr]'
                  >
                    <span className='flex gap-2.5'>
                      {row.kind === 'update' && (
                        <Checkbox
                          id={'update-' + c.field.replaceAll('_', ' ')}
                          name={'update-' + c.field.replaceAll('_', ' ')}
                          checked={selected.has(key(row, c))}
                          onChange={() => toggle(key(row, c))}
                        />
                      )}

                      {c.field.replaceAll('_', ' ')}
                    </span>

                    <span className='text-foreground/80'>
                      {row.kind === 'new' ? '' : show(c.before)}
                    </span>

                    <span className='break-all'>
                      {c.field === 'icon_url' ? (
                        <a
                          href={String(c.after)}
                          target='_blank'
                          rel='noreferrer'
                          className='underline'
                        >
                          {show(c.after)}
                        </a>
                      ) : (
                        '→ ' + show(c.after)
                      )}
                    </span>
                  </label>
                ))}
              </article>
            ))}
            
          {last > 0 && (
            <div className='flex justify-between items-center'>
              <button
                className={outline}
                disabled={!current}
                onClick={() => setPage(current - 1)}
              >
                Previous
              </button>
              {current + 1} / {last + 1}
              <button
                className={outline}
                disabled={current === last}
                onClick={() => setPage(current + 1)}
              >
                Next
              </button>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}
