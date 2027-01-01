import { Heading, Input, Select, Option, Paragraph } from '@/components/ui';
import { PetLinks } from '@/components/pets/PetLinks';
import type { PetJournalFields } from '@/types/supabase.types';

type Props = {
  value: PetJournalFields;
  onChange: (patch: PetJournalFields) => void;
};

export function JournalFields({ value, onChange }: Props) {
  return (
    <div className='grid gap-4 md:grid-cols-3'>
      <Input
        label='NPC ID'
        id='npc-id'
        name='npc_id'
        type='number'
        min={1}
        max={2147483647}
        value={value.npc_id ?? ''}
        onChange={(e) =>
          onChange({ npc_id: e.target.value ? e.target.valueAsNumber : null })
        }
      />

      <Input
        label='Collection limit'
        id='max-owned'
        name='max_owned'
        type='number'
        min={1}
        max={32767}
        placeholder='Unknown'
        value={value.max_owned ?? ''}
        onChange={(e) =>
          onChange({
            max_owned: e.target.value ? e.target.valueAsNumber : null,
          })
        }
      />

      <Select
        label='Obtainable'
        id='obtainable'
        name='is_obtainable'
        value={String(value.is_obtainable ?? '')}
        onChange={(e) =>
          onChange({
            is_obtainable:
              e.target.value === '' ? null : e.target.value === 'true',
          })
        }
      >
        <Option value='' label='Unknown' />
        <Option value='true' label='Yes' />
        <Option value='false' label='No' />
      </Select>
    </div>
  );
}

export function IconField({ value, onChange }: Props) {
  return (
    <div>
      <Input
        label='Blizzard icon URL'
        type='url'
        id='icon-url'
        name='icon_url'
        pattern='https://render\.worldofwarcraft\.com/.+'
        title='Use an HTTPS link from render.worldofwarcraft.com'
        placeholder='https://render.worldofwarcraft.com/…'
        value={value.icon_url ?? ''}
        onChange={(e) => onChange({ icon_url: e.target.value.trim() || null })}
      />

      <Paragraph className='mt-1 text-sm text-foreground/70'>
        Leave blank to use the Cloudinary icon.
      </Paragraph>
    </div>
  );
}

export function SourceFields({ value, onChange }: Props) {
  return (
    <div className='space-y-4'>
      <Heading as='h3' className='text-lg font-semibold text-humanoid'>
        External links
      </Heading>

      <PetLinks pet={value} />

      <Paragraph className='text-sm text-foreground/70'>
        The NPC ID provides the Wowhead and Xu-Fu’s links.
      </Paragraph>

      <Input
        label='WarcraftPets URL'
        type='url'
        id='warcraftpets-url'
        name='warcraftpets_url'
        pattern='https://(www\.)?warcraftpets\.com/wow-pets/\S+'
        title='Use the full https://www.warcraftpets.com/wow-pets/ link'
        placeholder='https://www.warcraftpets.com/wow-pets/…'
        value={value.warcraftpets_url ?? ''}
        onChange={(e) =>
          onChange({ warcraftpets_url: e.target.value.trim() || null })
        }
      />

      <div className='rounded-full w-full h-[1px] my-5 mx-auto bg-blue-grey' />
    </div>
  );
}
