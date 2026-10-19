import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { refreshAccessToken, setAuthFailureHandler } from '@/lib/api/client';

import {
  fetchCurrentUser,
  loginRequest,
  logoutRequest,
  type AuthUser,
  type LoginRequest,
} from './authApi';
import {
  MOCK_ACCESS_TOKEN,
  MOCK_AUTH_ENABLED,
  createMockUser,
  readMockRole,
  writeMockRole,
} from './mockAuth';
import type { Role } from './roles';
import { tokenStore } from './tokenStore';

export type LoginInput = LoginRequest | { mockRole: Role };

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  /** true while the initial session restore is in flight */
  isLoading: boolean;
  isMockAuth: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  /** hasRole('OWNER', 'FINANCE') — true if the user has ANY of the given roles */
  hasRole: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  /**
   * Skip the session restore and start with this user. Intended for tests
   * (see src/test/render.tsx). `undefined` = restore normally.
   */
  initialUser?: AuthUser | null;
}

async function restoreSession(): Promise<AuthUser | null> {
  if (MOCK_AUTH_ENABLED) {
    const role = readMockRole();
    if (!role) return null;
    tokenStore.set(MOCK_ACCESS_TOKEN);
    return createMockUser(role);
  }
  try {
    // TODO(backend): works once /auth/refresh + /auth/me exist; until then it fails fast → logged out.
    await refreshAccessToken();
    return await fetchCurrentUser();
  } catch {
    tokenStore.clear();
    return null;
  }
}

export function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(initialUser ?? null);
  const [isLoading, setIsLoading] = useState(initialUser === undefined);

  useEffect(() => {
    if (initialUser !== undefined) return;
    let cancelled = false;
    void restoreSession().then((restored) => {
      if (cancelled) return;
      setUser(restored);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [initialUser]);

  const clearSession = useCallback(() => {
    tokenStore.clear();
    writeMockRole(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  // A failed token refresh inside the axios interceptor ends the session.
  useEffect(() => {
    setAuthFailureHandler(clearSession);
    return () => setAuthFailureHandler(null);
  }, [clearSession]);

  const login = useCallback(async (input: LoginInput): Promise<AuthUser> => {
    if ('mockRole' in input) {
      if (!MOCK_AUTH_ENABLED) throw new Error('Mock login is disabled');
      const mockUser = createMockUser(input.mockRole);
      tokenStore.set(MOCK_ACCESS_TOKEN);
      writeMockRole(input.mockRole);
      setUser(mockUser);
      return mockUser;
    }
    const { accessToken, user: loggedIn } = await loginRequest(input);
    tokenStore.set(accessToken);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const logout = useCallback(async () => {
    if (!MOCK_AUTH_ENABLED) {
      try {
        await logoutRequest();
      } catch {
        // best effort — local session is cleared regardless
      }
    }
    clearSession();
  }, [clearSession]);

  const hasRole = useCallback(
    (...roles: Role[]) => (user ? roles.includes(user.role) : false),
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      isMockAuth: MOCK_AUTH_ENABLED,
      login,
      logout,
      hasRole,
    }),
    [user, isLoading, login, logout, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
