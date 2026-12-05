import type { DataProtectionState, SimahadDataset, UserAccount } from '../types/simahad.ts';
import { ensureReligiousCollections } from './religiousCoaching.ts';
import { ensureLetterCollections } from './letterAdministration.ts';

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
      imageUrl: prev.imageUrl || d.imageUrl,
    };
  });

  // Preserve any extra custom dormitories added by admin
  const freshDormIds = new Set(preservedDormitories.map((d) => d.id));
  const extraDorms = (current.dormitories ?? []).filter((d) => !freshDormIds.has(d.id));

  return {
    ...freshEmpty,
    // Keep ALL institution settings, custom logo, and custom hero banner configured by Super Admin
    institution: {
      ...freshEmpty.institution,
      ...current.institution,
      logoDataUrl: current.institution.logoDataUrl ?? null,
      heroBannerDataUrl: current.institution.heroBannerDataUrl ?? null,
      updatedAt: nowIso,
    },
    users: preservedUsers,
    dormitories: [...preservedDormitories, ...extraDorms],
    dataProtection: current.dataProtection ?? buildDefaultDataProtection(nowIso),
    demoSeeded: false,
  };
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

  const normalizedEmail = primarySuperAdminEmail.trim().toLowerCase();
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
