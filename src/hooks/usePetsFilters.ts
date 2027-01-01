'use client';

import { useMemo, useSyncExternalStore } from 'react';
import {
  AffixConfig,
  Pet,
  PetFilters,
  UniqueStats,
} from '@/types/supabase.types';

const PETS_PER_PAGE = 30;

const defaultFilters: PetFilters = {
  type: '',
  expansion: '',
  source: '',
  breed: '',
  tradable: false,
  capturable: false,
  unobtainable: false,
  isUnique: false,
  isAllianceOnly: false,
  isHordeOnly: false,
  isVanity: false,
  battleOnly: false,
  pmlAffix: '',
};

// affixes set hardcoded here -- change or add when needed
const PML_AFFIXES: Record<string, AffixConfig> = {
  s4affix1: {
    types: ['Aquatic', 'Undead', 'Dragonkin', 'Mechanical', 'Magic'],
    expansions: [],
  },
  s4affix2: {
    types: [],
    expansions: [
      'The Burning Crusade',
      'Battle for Azeroth',
      'Shadowlands',
      'Cataclysm',
      'Warlords of Draenor',
      'Midnight',
    ],
  },
  s4affix3: {
    types: ['Beast', 'Critter', 'Elemental', 'Flying', 'Humanoid'],
    expansions: [],
  },
  s4affix4: {
    types: [],
    expansions: [
      'Classic',
      'Wrath of the Lich King',
      'Legion',
      'Mists of Pandaria',
      'Dragonflight',
      'Midnight',
    ],
  },
};

const storageKey = 'pml:pets:overview:v1';
const defaults = {
  searchTerm: '',
  filters: defaultFilters,
  page: 1,
  filtersOpen: false,
};
let memoryOnly: string | null | undefined;

function snapshot() {
  if (memoryOnly !== undefined) return memoryOnly;

  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function subscribe(refresh: () => void) {
  window.addEventListener(storageKey, refresh);
  window.addEventListener('storage', refresh);

  return () => {
    window.removeEventListener(storageKey, refresh);
    window.removeEventListener('storage', refresh);
  };
}

function save(state: typeof defaults | null) {
  const value = state && JSON.stringify(state);

  try {
    if (value === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, value);

    memoryOnly = undefined;
  } catch {
    memoryOnly = value;
  }

  window.dispatchEvent(new Event(storageKey));
}

function restore(raw: string | null): typeof defaults {
  if (!raw) return defaults;

  try {
    const state = JSON.parse(raw);
    const filters = { ...defaultFilters };

    for (const [key, initial] of Object.entries(defaultFilters)) {
      const value = state.filters?.[key];
      if (typeof value === typeof initial)
        Object.assign(filters, { [key]: value });
    }

    if (!Object.hasOwn(PML_AFFIXES, filters.pmlAffix)) filters.pmlAffix = '';

    return {
      filters,
      searchTerm: typeof state.searchTerm === 'string' ? state.searchTerm : '',
      page: Number.isSafeInteger(state.page) && state.page > 0 ? state.page : 1,
      filtersOpen: state.filtersOpen === true,
    };
  } catch {
    return defaults;
  }
}

export const usePetsFilters = (pets: Pet[]) => {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const state = useMemo(() => restore(raw), [raw]);
  const { searchTerm, filters, filtersOpen } = state;

  const uniqueStats = useMemo<UniqueStats>(() => {
    const types = new Set<string>();
    const expansions = new Set<string>();
    const sources = new Set<string>();
    const breeds = new Set<string>();

    pets.forEach((pet) => {
      if (pet.type) types.add(pet.type);
      if (pet.expansion) expansions.add(pet.expansion);
      if (pet.source) sources.add(pet.source);
      if (pet.breeds) pet.breeds.forEach((b) => breeds.add(b.trim()));
    });

    return {
      types: Array.from(types).sort(),
      expansions: Array.from(expansions).sort(),
      sources: Array.from(sources).sort(),
      breeds: Array.from(breeds).sort(),
    };
  }, [pets]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.type) count++;
    if (filters.expansion) count++;
    if (filters.source) count++;
    if (filters.breed) count++;
    if (filters.tradable) count++;
    if (filters.capturable) count++;
    if (filters.unobtainable) count++;
    if (filters.isUnique) count++;
    if (filters.isAllianceOnly) count++;
    if (filters.isHordeOnly) count++;
    if (filters.isVanity) count++;
    if (filters.battleOnly) count++;
    if (filters.pmlAffix) count++;
    return count;
  }, [filters]);

  const filteredPets = useMemo(() => {
    const lower = searchTerm.toLowerCase();

    return pets.filter((pet) => {
      if (searchTerm) {
        const matchesName = pet.name.toLowerCase().includes(lower);
        const matchesId = pet.id === Number(searchTerm);
        const matchesNpcId = pet.npc_id === Number(searchTerm);
        const matchesExpansion = pet.expansion?.toLowerCase().includes(lower);
        const matchesAbility = [
          pet.ability_1,
          pet.ability_2,
          pet.ability_3,
          pet.ability_4,
          pet.ability_5,
          pet.ability_6,
        ].some((a) => a?.toLowerCase().includes(lower));

        if (
          !matchesName &&
          !matchesId &&
          !matchesNpcId &&
          !matchesExpansion &&
          !matchesAbility
        ) {
          return false;
        }
      }

      if (filters.type && pet.type !== filters.type) return false;
      if (filters.expansion && pet.expansion !== filters.expansion)
        return false;
      if (filters.source && pet.source !== filters.source) return false;
      if (
        filters.breed &&
        !(pet.breeds && pet.breeds.map((b) => b.trim()).includes(filters.breed))
      )
        return false;
      if (filters.tradable && !pet.is_tradable) return false;
      if (filters.capturable && !pet.is_capturable) return false;
      if (filters.unobtainable && pet.is_obtainable) return false;
      if (filters.isUnique && (!pet.max_owned || pet.max_owned !== 1))
        return false;
      if (filters.isAllianceOnly && !pet.is_alliance) return false;
      if (filters.isHordeOnly && !pet.is_horde) return false;
      if (filters.isVanity && !pet.is_vanity) return false;
      if (filters.battleOnly && pet.is_vanity) return false;
      if (filters.pmlAffix && pet.is_vanity) return false;

      // affixes filters, add here more when needed
      if (filters.pmlAffix) {
        const affix = PML_AFFIXES[filters.pmlAffix];
        if (affix.types.length > 0 && !affix.types.includes(pet.type))
          return false;
        if (
          affix.expansions.length > 0 &&
          !affix.expansions.includes(pet.expansion)
        )
          return false;
      }

      return true;
    });
  }, [pets, searchTerm, filters]);

  const totalPages = Math.ceil(filteredPets.length / PETS_PER_PAGE);
  const currentPage = Math.min(state.page, totalPages || 1);

  const paginatedPets = filteredPets.slice(
    (currentPage - 1) * PETS_PER_PAGE,
    currentPage * PETS_PER_PAGE,
  );

  const handleFilterChange = (key: string, value: string | boolean) => {
    save({ ...state, filters: { ...filters, [key]: value }, page: 1 });
  };

  const handleSearch = (value: string) => {
    save({ ...state, searchTerm: value, page: 1 });
  };

  const handleResetFilters = () => {
    save(null);
  };

  const handlePageChange = (page: number) => {
    save({ ...state, page });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return {
    filtersOpen,
    toggleFilters: () => save({ ...state, filtersOpen: !filtersOpen }),
    uniqueStats,
    activeFilterCount,
    totalPages,
    currentPage,
    paginatedPets,
    searchTerm,
    filters,
    filteredPets,
    handleFilterChange,
    handleSearch,
    handleResetFilters,
    handlePageChange,
  };
};
