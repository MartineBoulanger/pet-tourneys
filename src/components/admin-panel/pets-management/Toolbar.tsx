'use client';

import { petFilters, type PetFilter } from '@/lib/pet-filters';
import { FaSearch } from 'react-icons/fa';
import { IoGrid, IoList } from 'react-icons/io5';
import { PetsToolbarProps } from '@/types/supabase.types';
import { Button, Input, Select, Option } from '@/components/ui';

export function PetsToolbar({
  pets,
  search,
  filter,
  onSearch,
  onFilter,
  total,
  loading,
  selected,
  setSelected,
  viewMode,
  setViewMode,
  onBulkDelete,
}: PetsToolbarProps) {
  const handleBulkDelete = async () => {
    if (selected.length > 0 && confirm(`Delete ${selected.length} pet(s)?`)) {
      onBulkDelete(selected);
      setSelected([]);
    }
  };

  const selectAllPets = () => {
    setSelected(pets.map((pet) => pet.id));
  };

  const clearSelection = () => {
    setSelected([]);
  };

  return (
    <div className='bg-background rounded-lg shadow-md p-2.5 lg:p-5 mb-2.5 lg:mb-5'>
      <div className='flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-5'>
        <div className='flex flex-col sm:flex-row gap-2.5 lg:gap-5 flex-1'>
          <div className='relative'>
            <FaSearch className='absolute left-3 top-2/3 transform -translate-y-1/2 text-humanoid w-4 h-4' />
            <Input
              label='Name, species or NPC ID'
              name='search'
              id='search'
              type='search'
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              className='pl-10'
            />
          </div>
          <Select
            label='Filter'
            id='pet-filter'
            name='pet-filter'
            value={filter}
            onChange={(e) => onFilter(e.target.value as PetFilter)}
          >
            {Object.entries(petFilters).map(([value, label]) => (
              <Option key={value} value={value} label={label} />
            ))}
          </Select>
        </div>

        <div className='flex flex-wrap items-center gap-2.5'>
          {selected.length > 0 ? (
            <>
              <span className='text-sm text-foreground/50'>
                {selected.length} pet(s) selected
              </span>
              <Button
                onClick={handleBulkDelete}
                variant='secondary'
                className='px-3 py-2.5'
              >
                {'Delete Selected'}
              </Button>
              <Button
                onClick={clearSelection}
                variant='inverted'
                className='px-3 py-2.5'
              >
                {'Clear Selection'}
              </Button>
            </>
          ) : null}

          <Button
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
            className='p-2.5'
            title='Toggle View Mode'
          >
            {viewMode === 'grid' ? (
              <IoList className='w-5 h-5' />
            ) : (
              <IoGrid className='w-5 h-5' />
            )}
          </Button>
        </div>
      </div>

      {!loading && pets.length > 0 && (
        <div className='mt-2.5 lg:mt-5 flex items-center gap-4'>
          <span className='text-sm text-foreground/70'>
            {`Showing ${pets.length} of ${total} pets`}
          </span>
          {selected.length === 0 && (
            <Button
              onClick={selectAllPets}
              variant='inverted'
              className='text-sm'
            >
              {'Select page'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
