import { apiClient } from '@/lib/api/client';
import type { UUID } from '@/lib/api/types';

import type { Role } from './roles';

// CONTRACT: all shapes/paths in this file must be aligned with docs/contracts.md
// once the backend auth module exists.

export interface AuthUser {
  id: UUID;
  name: string;
  email: string;
  role: Role;
  /** null for SUPER_ADMIN (platform level) */
  tenantId: UUID | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export async function loginRequest(body: LoginRequest): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/login', body);
  return data;
}

export async function logoutRequest(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUser>('/auth/me');
  return data;
}
