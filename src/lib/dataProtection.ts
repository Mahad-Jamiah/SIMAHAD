import type { DataProtectionState, SimahadDataset, UserAccount } from '../types/simahad.ts';
import { ensureReligiousCollections } from './religiousCoaching.ts';
import { ensureLetterCollections } from './letterAdministration.ts';
import { ensureFinalExamCollections } from './finalExam.ts';
import { ensureMudabbirCollections } from './mudabbirCheckIn.ts';
import { normalizeDefaultDormitoryImageUrl } from './mahadDormitoryCatalog.ts';
import { buildOfficialLockedOrgChartNodes, createDefaultLockedMahadProfile } from './mahadProfile.ts';

export const PRIMARY_SUPER_ADMIN_ID = 'usr_super_admin';

export function buildDefaultDataProtection(nowIso = new Date().toISOString()): DataProtectionState {
  return {
    locked: true,
    lockedAt: nowIso,
    lockedBy: 'Sistem Proteksi SIMA’HAD',
    note: 'Akun Super Admin, seluruh akun terdaftar, data pembinaan, serta logo dan gambar website dikunci aman agar tidak hilang saat pembaruan fitur.',
  };
}

export function isProtectedPrimarySuperAdmin(user: Pick<UserAccount, 'id' | 'role'>): boolean {
  return user.id === PRIMARY_SUPER_ADMIN_ID;
}

export function isSyntheticDemoUserId(userId: string): boolean {
  return (
    userId === 'usr_admin_1' ||
    userId === 'usr_admin_op' ||
    /^usr_(pimpinan|pengasuh|mudabbir|stu)_\d+$/.test(userId)
  );
}

export function isDataProtectionLocked(dataset: Pick<SimahadDataset, 'dataProtection'>): boolean {
  // Fail-closed: default to locked unless explicitly unlocked by Super Admin
  return dataset.dataProtection?.locked !== false;
}

/**
 * Safely preserves all real registered accounts (including Primary Super Admin),
 * all customized institution settings, uploaded logos/banners, and custom dormitory photos
 * when resetting synthetic demo data.
 */
export function buildSafeResetDataset(
  current: SimahadDataset,
  freshEmpty: SimahadDataset,
  nowIso = new Date().toISOString()
): SimahadDataset {
  const realUsers = (current.users ?? []).filter(
    (u) => isProtectedPrimarySuperAdmin(u) || !isSyntheticDemoUserId(u.id)
  );
  const hasPrimarySuperAdmin = realUsers.some((u) => isProtectedPrimarySuperAdmin(u));
  const fallbackSuperAdmin = freshEmpty.users.find((u) => isProtectedPrimarySuperAdmin(u));
  const preservedUsers = hasPrimarySuperAdmin
    ? realUsers
    : fallbackSuperAdmin
      ? [fallbackSuperAdmin, ...realUsers]
      : realUsers;

  const prevDormMap = new Map((current.dormitories ?? []).map((d) => [d.id, d]));
  const preservedDormitories = freshEmpty.dormitories.map((d) => {
    const prev = prevDormMap.get(d.id);
    if (!prev) return d;
    return {
      ...d,
      status: prev.status || d.status,
      imageUrl: normalizeDefaultDormitoryImageUrl(d.id, d.category, prev.imageUrl),
    };
  });

  // Preserve any extra custom dormitories added by admin
  const freshDormIds = new Set(preservedDormitories.map((d) => d.id));
  const extraDorms = (current.dormitories ?? []).filter((d) => !freshDormIds.has(d.id));

  return {
    ...freshEmpty,
    // Keep ALL institution settings, custom mahadProfile, custom logo, and custom hero banner configured by Admin/Super Admin
    institution: {
      ...freshEmpty.institution,
      ...current.institution,
      logoDataUrl: current.institution.logoDataUrl ?? null,
      heroBannerDataUrl: current.institution.heroBannerDataUrl ?? null,
      mahadProfile: current.institution.mahadProfile,
      updatedAt: current.institution.updatedAt || nowIso,
    },
    users: preservedUsers,
    dormitories: [...preservedDormitories, ...extraDorms],
    dataProtection: current.dataProtection ?? buildDefaultDataProtection(nowIso),
    demoSeeded: false,
  };
}

function mergeUserFields(primary: UserAccount, duplicate: UserAccount): UserAccount {
  return {
    ...duplicate,
    ...primary,
    fullName: primary.fullName || duplicate.fullName,
    email: primary.email || duplicate.email,
    phone: primary.phone || duplicate.phone,
    nip: primary.nip || duplicate.nip,
    nim: primary.nim || duplicate.nim,
    identityNumber: primary.identityNumber || duplicate.identityNumber,
    identityType: primary.identityType || duplicate.identityType,
    uid:
      primary.uid && primary.uid !== PRIMARY_SUPER_ADMIN_ID
        ? primary.uid
        : duplicate.uid && duplicate.uid !== PRIMARY_SUPER_ADMIN_ID
          ? duplicate.uid
          : primary.uid || duplicate.uid || primary.id,
    photoDataUrl: primary.photoDataUrl || duplicate.photoDataUrl,
    signatureDataUrl: primary.signatureDataUrl || duplicate.signatureDataUrl,
    hasSignature: Boolean(primary.hasSignature || duplicate.hasSignature || primary.signatureDataUrl || duplicate.signatureDataUrl),
    updatedAt:
      (primary.updatedAt || '') >= (duplicate.updatedAt || '')
        ? primary.updatedAt || duplicate.updatedAt
        : duplicate.updatedAt || primary.updatedAt,
  };
}

/**
 * Collapses duplicate user entries by `id` and folds any duplicate Super Admin records
 * matching `PRIMARY_SUPER_ADMIN_ID` or `primarySuperAdminEmail` into the canonical Super Admin entry.
 */
export function deduplicateUsers(
  users: UserAccount[] | undefined | null,
  primarySuperAdminEmail?: string
): UserAccount[] {
  const list = Array.isArray(users) ? users : [];
  const normalizedSuperEmail = (primarySuperAdminEmail || '').trim().toLowerCase();
  const byId = new Map<string, UserAccount>();

  for (const rawUser of list) {
    if (!rawUser || typeof rawUser !== 'object') continue;
    const rawId = typeof rawUser.id === 'string' ? rawUser.id.trim() : '';
    const rawEmail = typeof rawUser.email === 'string' ? rawUser.email.trim().toLowerCase() : '';
    const canonicalId =
      rawId === PRIMARY_SUPER_ADMIN_ID ||
      (normalizedSuperEmail && rawEmail === normalizedSuperEmail && rawUser.role === 'SUPER_ADMIN')
        ? PRIMARY_SUPER_ADMIN_ID
        : rawId || (rawEmail ? `usr_email_${rawEmail}` : `usr_dedup_${byId.size}`);

    const candidate: UserAccount = canonicalId === rawUser.id ? rawUser : { ...rawUser, id: canonicalId };
    const existing = byId.get(canonicalId);
    if (!existing) {
      byId.set(canonicalId, candidate);
    } else if (canonicalId === PRIMARY_SUPER_ADMIN_ID) {
      // Prefer the entry already bearing PRIMARY_SUPER_ADMIN_ID as base, merging richer metadata
      const base = existing.id === PRIMARY_SUPER_ADMIN_ID ? existing : candidate;
      const incoming = existing.id === PRIMARY_SUPER_ADMIN_ID ? candidate : existing;
      byId.set(canonicalId, mergeUserFields(base, incoming));
    } else {
      byId.set(canonicalId, mergeUserFields(candidate, existing));
    }
  }

  return Array.from(byId.values());
}

/**
 * Ensures Primary Super Admin account and dataProtection state are always intact
 * across restarts, migrations, and feature deployments.
 */
export function enforceCoreProtectionInvariants(
  dataset: SimahadDataset,
  primarySuperAdminEmail: string,
  nowIso = new Date().toISOString()
): SimahadDataset {
  if (!dataset.dataProtection) {
    dataset.dataProtection = buildDefaultDataProtection(nowIso);
  }
  ensureReligiousCollections(dataset, nowIso);
  ensureLetterCollections(dataset, nowIso);
  ensureFinalExamCollections(dataset, nowIso);
  ensureMudabbirCollections(dataset);

  // Lock official UPT. Ma'had Al-Jami'ah org chart roster so no cold start or migration ever reverts to empty/demo names
  if (dataset.institution) {
    const unitName = dataset.institution.unitName || 'UPT. Ma’had Al-Jami’ah';
    if (!dataset.institution.mahadProfile) {
      dataset.institution.mahadProfile = createDefaultLockedMahadProfile(unitName);
    } else if (
      !Array.isArray(dataset.institution.mahadProfile.orgChartNodes) ||
      dataset.institution.mahadProfile.orgChartNodes.length === 0
    ) {
      dataset.institution.mahadProfile = {
        ...dataset.institution.mahadProfile,
        orgChartNodes: buildOfficialLockedOrgChartNodes(unitName),
      };
    }
  }

  const normalizedEmail = primarySuperAdminEmail.trim().toLowerCase();
  dataset.users = deduplicateUsers(dataset.users, normalizedEmail);

  const primary = dataset.users.find((u) => u.id === PRIMARY_SUPER_ADMIN_ID);
  if (primary) {
    primary.role = 'SUPER_ADMIN';
    primary.status = 'ACTIVE';
    if (normalizedEmail) {
      primary.email = normalizedEmail;
    }
  } else {
    dataset.users.unshift({
      id: PRIMARY_SUPER_ADMIN_ID,
      uid: PRIMARY_SUPER_ADMIN_ID,
      email: normalizedEmail || 'superadmin@simahad.uinkendari.ac.id',
      fullName: 'Administrator Utama SIMA’HAD',
      gender: 'PUTRA',
      phone: '',
      role: 'SUPER_ADMIN',
      roleLabel: 'Super Admin',
      staffCategory: 'SUPER_ADMIN',
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return dataset;
}
