import { PRIMARY_SUPER_ADMIN_ID } from '../src/lib/dataProtection.ts';
import type { AccountRegistrationRequest, SimahadDataset, UserAccount } from '../src/types/simahad.ts';

export interface FirebaseJwtIdentityLike {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  firebase?: {
    sign_in_provider?: string;
  };
}

/**
 * Validates that a cryptographically verified Firebase ID token carries a trusted email identity.
 * Accepts either `email_verified === true` OR an authentic Google OAuth sign-in (`google.com`),
 * so legacy password-linking never locks out a real Google account while still rejecting
 * unverified password-only accounts.
 */
export function isTrustedVerifiedFirebasePayload(payload: FirebaseJwtIdentityLike): boolean {
  if (!payload.sub || typeof payload.email !== 'string' || !payload.email.trim()) {
    return false;
  }
  const provider =
    typeof payload.firebase?.sign_in_provider === 'string' ? payload.firebase.sign_in_provider : '';
  if (payload.email_verified === true) return true;
  if (provider === 'google.com') return true;
  return false;
}

export interface GoogleEmailMatchResult {
  user: UserAccount | null;
  matchedVia?: 'USER_EMAIL' | 'PRIMARY_SUPER_ADMIN' | 'STUDENT_EMAIL';
  pendingRegistration?: AccountRegistrationRequest;
  rejectedRegistration?: AccountRegistrationRequest;
}

/**
 * Resolves a verified Google account email to its registered SIMA’HAD user account
 * regardless of whether the user has set or changed a manual password.
 */
export function findUserByVerifiedGoogleEmail(
  dataset: Pick<SimahadDataset, 'users' | 'students' | 'registrationRequests'>,
  rawEmail: string,
  primarySuperAdminEmail?: string
): GoogleEmailMatchResult {
  const email = (rawEmail || '').trim().toLowerCase();
  if (!email) return { user: null };

  // 1. Direct case-insensitive trimmed match against registered user email
  const direct = dataset.users.find((u) => (u.email || '').trim().toLowerCase() === email);
  if (direct) {
    return { user: direct, matchedVia: 'USER_EMAIL' };
  }

  // 2. Canonical Primary Super Admin match (if email matches configured bootstrap Super Admin)
  const normSuper = (primarySuperAdminEmail || '').trim().toLowerCase();
  if (normSuper && email === normSuper) {
    const primary =
      dataset.users.find((u) => u.id === PRIMARY_SUPER_ADMIN_ID) ||
      dataset.users.find((u) => u.role === 'SUPER_ADMIN');
    if (primary) {
      return { user: primary, matchedVia: 'PRIMARY_SUPER_ADMIN' };
    }
  }

  // 3. Fallback match against Mahasantri biodata email linked to a user account
  const linkedStudent = dataset.students.find(
    (s) => (s.email || '').trim().toLowerCase() === email
  );
  if (linkedStudent) {
    const linkedUser = dataset.users.find(
      (u) => u.studentId === linkedStudent.id || u.id === linkedStudent.userId
    );
    if (linkedUser) {
      return { user: linkedUser, matchedVia: 'STUDENT_EMAIL' };
    }
  }

  // 4. Informative status if the email is still in registration queue or rejected
  const pendingRegistration = dataset.registrationRequests.find(
    (r) => r.status === 'MENUNGGU_VERIFIKASI' && (r.email || '').trim().toLowerCase() === email
  );
  const rejectedRegistration = dataset.registrationRequests.find(
    (r) => r.status === 'DITOLAK' && (r.email || '').trim().toLowerCase() === email
  );

  return {
    user: null,
    pendingRegistration,
    rejectedRegistration,
  };
}
