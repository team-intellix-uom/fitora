import type { PageParams, UUID } from '@/lib/api/types';

/**
 * Query key factories — one per backend module.
 * Always build keys through `qk` so invalidation is predictable:
 *   queryClient.invalidateQueries({ queryKey: qk.members.all })
 *
 * Add a module by calling `createModuleKeys('<module>')`; extend with custom
 * keys by spreading: `{ ...createModuleKeys('x'), stats: () => [...] as const }`.
 */
export type ListParams = PageParams & Record<string, unknown>;

function createModuleKeys<const M extends string>(module: M) {
  return {
    all: [module] as const,
    lists: () => [module, 'list'] as const,
    list: (params: ListParams = {}) => [module, 'list', params] as const,
    details: () => [module, 'detail'] as const,
    detail: (id: UUID) => [module, 'detail', id] as const,
  };
}

export const qk = {
  health: ['health'] as const,
  auth: {
    me: ['auth', 'me'] as const,
  },
  platform: createModuleKeys('platform'),
  tenant: {
    ...createModuleKeys('tenant'),
    branches: () => ['tenant', 'branches'] as const,
  },
  crm: createModuleKeys('crm'),
  members: createModuleKeys('members'),
  memberships: createModuleKeys('memberships'),
  training: createModuleKeys('training'),
  billing: createModuleKeys('billing'),
  classes: createModuleKeys('classes'),
  attendance: createModuleKeys('attendance'),
  portal: createModuleKeys('portal'),
  notifications: createModuleKeys('notifications'),
  reporting: createModuleKeys('reporting'),
} as const;
