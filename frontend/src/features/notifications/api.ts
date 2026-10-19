/**
 * Notifications API: plain request functions + TanStack Query hooks.
 * Pattern (see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts):
 *
 *   export async function getThing(id: UUID) {
 *     const { data } = await apiClient.get<Thing>(`/things/${id}`);
 *     return data;
 *   }
 *   export function useThingQuery(id: UUID) {
 *     return useQuery({ queryKey: qk.notifications.detail(id), queryFn: () => getThing(id) });
 *   }
 */
export {};
