import type { SupabaseClient } from '@supabase/supabase-js';
import { getServerSupabaseClient } from './storageTicketService';

export type AuthErrorCode =
  | 'UNAUTHORIZED'
  | 'MISSING_TOKEN'
  | 'INVALID_TOKEN'
  | 'TOKEN_EXPIRED'
  | 'MEMBERSHIP_RESOLUTION_FAILED'
  | 'FORBIDDEN';

export class AuthenticationError extends Error {
  public readonly code: AuthErrorCode;

  constructor(message = 'Authentication required', code: AuthErrorCode = 'UNAUTHORIZED') {
    super(message);
    this.name = 'AuthenticationError';
    this.code = code;
  }
}

export class AuthorizationError extends Error {
  public readonly code: AuthErrorCode;

  constructor(
    message = 'Access denied: You are not authorized to view or modify this record.',
    code: AuthErrorCode = 'FORBIDDEN'
  ) {
    super(message);
    this.name = 'AuthorizationError';
    this.code = code;
  }
}

export interface FamilyMembership {
  familyId: string;
  role: 'owner' | 'caregiver' | 'member' | 'viewer';
  status: 'active' | 'invited' | 'revoked';
}

export interface SessionUser {
  id: string;
  email?: string;
  familyMemberships: FamilyMembership[];
}

export interface AuthDependencies {
  verifyUser?: (token: string) => Promise<{
    user: { id: string; email?: string } | null;
    error: { message: string; status?: number; name?: string } | null;
  }>;
  queryMemberships?: (token: string, userId: string) => Promise<{
    memberships: Array<{ family_id: string; role: string; status: string }> | null;
    error: { message: string } | null;
  }>;
}

/**
 * Extracts a Bearer token from an Authorization header value.
 * Strict fail-closed: Throws AuthenticationError if the header is missing, malformed, or empty.
 */
export function extractBearerToken(authHeader?: string | null): string {
  if (!authHeader || typeof authHeader !== 'string') {
    throw new AuthenticationError('Missing Authorization header', 'MISSING_TOKEN');
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    throw new AuthenticationError(
      'Invalid Authorization header format. Expected "Bearer <token>"',
      'INVALID_TOKEN'
    );
  }

  const token = parts[1].trim();
  if (!token) {
    throw new AuthenticationError('Bearer token cannot be empty', 'INVALID_TOKEN');
  }

  return token;
}

/**
 * Validates a Supabase access token, extracts verified user identity,
 * and queries the user's active family memberships.
 *
 * SECURITY INVARIANTS:
 * 1. Fails closed: Never returns a mock, synthetic, or anonymous user on error.
 * 2. Zero trust for client claims: Client-supplied roles, user IDs, or family IDs are ignored.
 * 3. PostgreSQL RLS respect: Family memberships are queried under verified identity.
 */
export async function authenticateSupabaseToken(
  token: string,
  dependencies?: AuthDependencies,
  customClient?: SupabaseClient
): Promise<SessionUser> {
  if (!token || typeof token !== 'string' || token.trim() === '') {
    throw new AuthenticationError('Access token is required', 'MISSING_TOKEN');
  }

  const sanitizedToken = token.trim();
  let verifiedUser: { id: string; email?: string } | null = null;

  // 1. Verify token with Supabase Auth
  if (dependencies?.verifyUser) {
    const { user, error } = await dependencies.verifyUser(sanitizedToken);
    if (error || !user) {
      const isExpired =
        error?.message?.toLowerCase().includes('expired') ||
        error?.name === 'AuthSessionMissingError';
      throw new AuthenticationError(
        `Token verification failed: ${error?.message || 'Invalid or expired token'}`,
        isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'
      );
    }
    verifiedUser = user;
  } else {
    const supabase = customClient || getServerSupabaseClient();
    if (!supabase) {
      throw new AuthenticationError(
        'Authentication service is not configured on the server.',
        'UNAUTHORIZED'
      );
    }

    const { data, error } = await supabase.auth.getUser(sanitizedToken);
    if (error || !data?.user) {
      const isExpired =
        error?.message?.toLowerCase().includes('expired') || error?.status === 401;
      throw new AuthenticationError(
        `Token verification failed: ${error?.message || 'Invalid or expired token'}`,
        isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'
      );
    }

    verifiedUser = {
      id: data.user.id,
      email: data.user.email,
    };
  }

  if (!verifiedUser?.id) {
    throw new AuthenticationError(
      'Authentication failed: Missing verified user identifier',
      'INVALID_TOKEN'
    );
  }

  // 2. Query user's active family memberships from database
  let memberships: Array<{ family_id: string; role: string; status: string }> = [];

  if (dependencies?.queryMemberships) {
    const { memberships: resultMemberships, error } = await dependencies.queryMemberships(
      sanitizedToken,
      verifiedUser.id
    );
    if (error) {
      throw new AuthenticationError(
        `Failed to resolve family memberships: ${error.message}`,
        'MEMBERSHIP_RESOLUTION_FAILED'
      );
    }
    memberships = resultMemberships || [];
  } else {
    const supabase = customClient || getServerSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('family_memberships')
        .select('family_id, role, status')
        .eq('user_id', verifiedUser.id)
        .eq('status', 'active');

      if (error) {
        throw new AuthenticationError(
          `Failed to resolve family memberships: ${error.message}`,
          'MEMBERSHIP_RESOLUTION_FAILED'
        );
      }
      memberships = data || [];
    }
  }

  const validRoles = new Set(['owner', 'caregiver', 'member', 'viewer']);
  const validStatuses = new Set(['active', 'invited', 'revoked']);

  const sanitizedMemberships: FamilyMembership[] = memberships
    .filter((m) => m && m.family_id && validRoles.has(m.role) && validStatuses.has(m.status))
    .map((m) => ({
      familyId: String(m.family_id),
      role: m.role as 'owner' | 'caregiver' | 'member' | 'viewer',
      status: m.status as 'active' | 'invited' | 'revoked',
    }));

  return {
    id: verifiedUser.id,
    email: verifiedUser.email,
    familyMemberships: sanitizedMemberships,
  };
}

/**
 * Authorizes that the authenticated session user has active membership in the target family.
 * Strictly rejects cross-family access attempts.
 */
export function authorizeFamilyAccess(
  user: SessionUser | null | undefined,
  targetFamilyId: string
): void {
  if (!user || !user.familyMemberships) {
    throw new AuthorizationError('Authentication required', 'UNAUTHORIZED');
  }

  const membership = user.familyMemberships.find(
    (m) => m.familyId === targetFamilyId && m.status === 'active'
  );

  if (!membership) {
    throw new AuthorizationError(
      'Cross-family access denied: You do not have active membership in this family workspace.',
      'FORBIDDEN'
    );
  }
}

/**
 * Authorizes that the user is permitted to view a document belonging to a specific family.
 */
export function authorizeDocumentAccess(
  user: SessionUser | null | undefined,
  document: { id: string; familyId: string }
): void {
  authorizeFamilyAccess(user, document.familyId);
}
