import { isProtectedPrimarySuperAdmin } from '../src/lib/dataProtection.ts';
import { normalizeIdentityCode } from '../src/lib/staffRoles.ts';
import type { SimahadDataset, UserAccount } from '../src/types/simahad.ts';

export interface UserDeletionPermissionResult {
  allowed: boolean;
  statusCode?: number;
  reason?: string;
}

export interface UserDeletionCleanupSummary {
  deletedUser: UserAccount;
  removedStudentId?: string;
  removedPendingRegistrationIds: string[];
  updatedApprovedRegistrationIds: string[];
  removedPasswordResetCount: number;
  removedNotificationCount: number;
}

export interface UserDeletionSideMaps {
  userPasswordRecords?: Map<string, unknown>;
  pendingRegistrationPasswords?: Map<string, unknown>;
}

/**
 * Evaluates whether `actor` is authorized to permanently delete `target`.
 * Supports deleting both ACTIVE and INACTIVE/SUSPENDED accounts for SUPER_ADMIN
 * and ADMIN_OPERATOR, while preserving strict RBAC and self/primary-admin guards.
 */
export function canDeleteUserAccount(
  actor: Pick<UserAccount, 'id' | 'role'>,
  target: Pick<UserAccount, 'id' | 'role' | 'status'>
): UserDeletionPermissionResult {
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN_OPERATOR') {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Hanya Admin atau Super Admin yang memiliki akses menghapus akun pengguna.',
    };
  }
  if (target.id === actor.id) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Anda tidak dapat menghapus akun yang sedang digunakan untuk login.',
    };
  }
  if (isProtectedPrimarySuperAdmin(target)) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Akun Super Admin Utama terkunci permanen dan tidak dapat dihapus.',
    };
  }
  if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Admin Operator tidak memiliki kewenangan menghapus akun Super Admin.',
    };
  }
  return { allowed: true };
}

function matchesUserIdentity(
  candidate: { email?: string; nim?: string; nip?: string },
  target: Pick<UserAccount, 'email' | 'nim' | 'nip'>
): boolean {
  const targetEmail = (target.email || '').trim().toLowerCase();
  const candEmail = (candidate.email || '').trim().toLowerCase();
  if (targetEmail && candEmail && candEmail === targetEmail) return true;

  const targetNim = normalizeIdentityCode(target.nim);
  const candNim = normalizeIdentityCode(candidate.nim);
  if (targetNim && candNim && candNim === targetNim) return true;

  const targetNip = normalizeIdentityCode(target.nip);
  const candNip = normalizeIdentityCode(candidate.nip);
  if (targetNip && candNip && candNip === targetNip) return true;

  return false;
}

/**
 * Removes a user account and cleans up linked records so that re-registering
 * with the exact same email, NIM, or NIP succeeds without false "already registered" conflicts.
 */
export function removeUserAccountFromDataset(
  dataset: SimahadDataset,
  targetUserId: string,
  maps?: UserDeletionSideMaps,
  actorName?: string
): UserDeletionCleanupSummary | null {
  const userIdx = dataset.users.findIndex((u) => u.id === targetUserId);
  if (userIdx < 0) return null;

  const [deletedUser] = dataset.users.splice(userIdx, 1);

  if (maps?.userPasswordRecords) {
    maps.userPasswordRecords.delete(deletedUser.id);
    if (deletedUser.uid && deletedUser.uid !== deletedUser.id) {
      maps.userPasswordRecords.delete(deletedUser.uid);
    }
  }

  // Remove linked Mahasantri profile (if this account owns a student record) so NIM/email won't collide on re-approval
  let removedStudentId: string | undefined;
  const studentIdx = dataset.students.findIndex(
    (s) =>
      (Boolean(deletedUser.studentId) && s.id === deletedUser.studentId) ||
      s.userId === deletedUser.id
  );
  if (studentIdx >= 0) {
    removedStudentId = dataset.students[studentIdx].id;
    dataset.students.splice(studentIdx, 1);
  }

  // Clear stale mentor / floorLeader references on remaining students if deleted user was staff
  for (const stu of dataset.students) {
    if (stu.mentorId === deletedUser.id) stu.mentorId = '';
    if (stu.floorLeaderId === deletedUser.id) stu.floorLeaderId = '';
  }

  // Clean pending registration requests matching this user's email/NIM/NIP so re-registration is never blocked
  const removedPendingRegistrationIds: string[] = [];
  const updatedApprovedRegistrationIds: string[] = [];
  const remainingRegistrations = [];
  const deletionTag = `[Akun dihapus${actorName ? ` oleh ${actorName}` : ''}]`;

  for (const reg of dataset.registrationRequests) {
    if (matchesUserIdentity(reg, deletedUser)) {
      if (reg.status === 'MENUNGGU_VERIFIKASI') {
        removedPendingRegistrationIds.push(reg.id);
        maps?.pendingRegistrationPasswords?.delete(reg.id);
        continue;
      }
      if (reg.status === 'DISETUJUI') {
        if (!reg.reviewNote?.includes('[Akun dihapus')) {
          reg.reviewNote = reg.reviewNote ? `${reg.reviewNote} ${deletionTag}` : deletionTag;
        }
        updatedApprovedRegistrationIds.push(reg.id);
      }
    }
    remainingRegistrations.push(reg);
  }
  dataset.registrationRequests = remainingRegistrations;

  // Clean password reset tickets belonging to the deleted user
  const prevResetLen = dataset.passwordResetRequests.length;
  const targetEmailLower = (deletedUser.email || '').trim().toLowerCase();
  const targetNimNorm = normalizeIdentityCode(deletedUser.nim);
  const targetNipNorm = normalizeIdentityCode(deletedUser.nip);
  dataset.passwordResetRequests = dataset.passwordResetRequests.filter((r) => {
    if (r.matchedUserId && r.matchedUserId === deletedUser.id) return false;
    const rawIdent = (r.identifier || '').trim().toLowerCase();
    if (targetEmailLower && rawIdent === targetEmailLower) return false;
    const normIdent = normalizeIdentityCode(r.identifier);
    if (targetNimNorm && normIdent === targetNimNorm) return false;
    if (targetNipNorm && normIdent === targetNipNorm) return false;
    return true;
  });
  const removedPasswordResetCount = prevResetLen - dataset.passwordResetRequests.length;

  // Clean user notifications
  const prevNotifLen = dataset.notifications.length;
  dataset.notifications = dataset.notifications.filter((n) => n.userId !== deletedUser.id);
  const removedNotificationCount = prevNotifLen - dataset.notifications.length;

  return {
    deletedUser,
    removedStudentId,
    removedPendingRegistrationIds,
    updatedApprovedRegistrationIds,
    removedPasswordResetCount,
    removedNotificationCount,
  };
}
