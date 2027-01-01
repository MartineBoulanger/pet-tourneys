import { FaRocket, FaPaw, FaCat } from 'react-icons/fa';
import { FiExternalLink } from 'react-icons/fi';
import type { PetJournalFields } from '@/types/supabase.types';

export function PetLinks({ pet }: { pet: PetJournalFields }) {
  const npc = pet.npc_id;
  const url = pet.warcraftpets_url;

  const links = [
    {
      label: 'Wowhead',
      Icon: FaRocket,
      href: npc && 'https://www.wowhead.com/npc=' + npc,
    },
    {
      label: 'WarcraftPets',
      Icon: FaPaw,
      href:
        url &&
        /^https:\/\/(www\.)?warcraftpets\.com\/wow-pets\/\S+$/.test(url) &&
        url,
    },
    {
      label: "Xu-Fu's",
      Icon: FaCat,
      href: npc && 'https://www.wow-petguide.com/Pet/' + npc,
    },
  ];

  if (!links.some((link) => link.href)) return null;

  return (
    <nav aria-label='External pet resources' className='relative z-10'>
      <div className='rounded-full w-full max-w-[600px] h-[2px] my-5 bg-medium-grey' />

      <div className='flex flex-wrap gap-2.5'>
        {links.map(({ label, Icon, href }) =>
          href ? (
            <a
              key={label}
              href={href}
              target='_blank'
              rel='noopener noreferrer'
              className='btn-inverted inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm'
              aria-label={label + ' (opens in a new tab)'}
            >
              <Icon aria-hidden />
              {label}
              <FiExternalLink aria-hidden />
            </a>
          ) : null,
        )}
      </div>
    </nav>
  );
}
