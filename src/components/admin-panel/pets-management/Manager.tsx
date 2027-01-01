'use client';

import { useEffect, useState } from 'react';
import { PetsToolbar } from './Toolbar';
import { PetsLayout } from './Layout';
import { PetModal } from './Modal';
import { PetEditModal } from './PetEditModal';
import { Pagination } from './Pagination';
import { Pet, PetsManagerProps } from '@/types/supabase.types';
import { getPets } from '@/actions/supabase/pets-schema/pets/getPets';
import {
  deletePet,
  deletePets,
} from '@/actions/supabase/pets-schema/pets/deletePets';
import type { PetFilter } from '@/lib/pet-filters';

export function PetsManager({ initialPets, path }: PetsManagerProps) {
  const [pets, setPets] = useState<Pet[]>(initialPets || []);
  const [selected, setSelected] = useState<number[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [viewing, setViewing] = useState<Pet | null>(null);
  const [editing, setEditing] = useState<Pet | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(false);

  const [filter, setFilter] = useState<PetFilter>('all');
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          const result = await getPets(currentPage, pageSize, search, filter);
          if (!active) return;
          if (!result.success) {
            if (result.outOfRange && currentPage > 1) {
              setCurrentPage(currentPage - 1);
              return;
            }
            throw new Error(result.error);
          }
          const last = result.totalPages || 1;
          if (currentPage > last) {
            setCurrentPage(last);
            return;
          }
          setPets(result.data || []);
          setTotalPages(last);
          setTotalItems(result.count || 0);
          setError('');
        } catch {
          if (active) setError('Unable to load pets. Please try again.');
        } finally {
          if (active) setLoading(false);
        }
      },
      search ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [currentPage, pageSize, search, filter, revision]);

  const refreshPets = () => {
    setLoading(true);
    setSelected([]);
    setRevision((value) => value + 1);
  };

  const handleDelete = async (petId: number) => {
    const result = await deletePet(petId, path);
    if (result.success) {
      refreshPets();
    }
  };

  const handleBulkDelete = async (petIds: number[]) => {
    const result = await deletePets(petIds, path);
    if (result.success) {
      refreshPets();
    }
  };

  const handleEdit = (pet: Pet) => {
    setEditing(pet);
  };

  const handleEditSuccess = () => {
    setEditing(null);
    refreshPets();
  };

  const handleView = (pet: Pet) => {
    setViewing(pet);
  };

  const handlePageChange = (page: number) => {
    if (page === currentPage) return;
    setLoading(true);
    setCurrentPage(page);
    setSelected([]); // Clear selection when changing pages
  };

  const handlePageSizeChange = (newSize: number) => {
    setLoading(true);
    setPageSize(newSize);
    setCurrentPage(1); // Reset to first page when changing page size
    setSelected([]);
  };

  const pagination = {
    currentPage,
    totalPages,
    pageSize,
    totalItems,
    onPageChange: handlePageChange,
    onPageSizeChange: handlePageSizeChange,
  };

  return (
    <>
      <PetsToolbar
        pets={pets}
        search={search}
        filter={filter}
        total={totalItems}
        loading={loading || !!error}
        onSearch={(term) => {
          setSearch(term);
          setCurrentPage(1);
          setSelected([]);
          setLoading(true);
        }}
        onFilter={(value) => {
          setFilter(value);
          setCurrentPage(1);
          setSelected([]);
          setLoading(true);
        }}
        selected={selected}
        setSelected={setSelected}
        viewMode={viewMode}
        setViewMode={setViewMode}
        onBulkDelete={handleBulkDelete}
      />
      {loading ? (
        <div className='flex justify-center items-center py-12'>
          <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-humanoid'></div>
        </div>
      ) : error ? (
        <p role='alert'>{error}</p>
      ) : (
        <>
          {totalPages > 1 && <Pagination {...pagination} />}
          <PetsLayout
            pets={pets}
            selected={selected}
            setSelected={setSelected}
            viewMode={viewMode}
            onView={handleView}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />

          {totalItems > 0 && <Pagination {...pagination} />}
        </>
      )}
      {viewing && (
        <PetModal
          pet={viewing}
          onClose={() => setViewing(null)}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      )}
      {editing && (
        <PetEditModal
          pet={editing}
          onClose={() => setEditing(null)}
          onSuccess={handleEditSuccess}
        />
      )}
    </>
  );
}
