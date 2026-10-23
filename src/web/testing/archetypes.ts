import type { ArchetypeKey } from '../index/archetype';

const EVERY_ARCHETYPE: Record<ArchetypeKey, null> = {
  guardian: null,
  mentor: null,
  engine: null,
  pioneer: null,
  refactorer: null,
  artisan: null,
};

export const ARCHETYPE_KEYS = Object.keys(EVERY_ARCHETYPE) as ArchetypeKey[];
