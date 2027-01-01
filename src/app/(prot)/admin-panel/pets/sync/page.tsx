import { redirect } from 'next/navigation';
import { getUserSession } from '@/actions/supabase/api-schema/auth/getUserSession';
import { SyncPanel } from '@/components/admin-panel/pets-management/pets-upload/SyncPanel';
import { Container, Heading, Paragraph } from '@/components/ui';

export default async function SyncPage() {
  const session = await getUserSession();

  if (session?.user?.role !== 'admin') redirect('/');

  return (
    <Container className='px-0 lg:px-0 my-0'>
      <Heading as='h2' className='mb-5 font-brutals-normal mx-auto'>
        {'Sync Pets'}
      </Heading>
      <Paragraph className='text-foreground/50 text-center mb-2.5'>
        Run <code>/pmlexport</code> in WoW, wait for completion and use{' '}
        <code>/reload</code>. Choose PMLPetExport.lua from your account’s
        SavedVariables folder.
      </Paragraph>
      <div className='rounded-full w-20 h-1 my-5 mx-auto bg-humanoid' />
      <SyncPanel />
    </Container>
  );
}
