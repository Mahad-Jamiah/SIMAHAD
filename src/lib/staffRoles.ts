import type {
  EmploymentStatus,
  GenderType,
  IdentityDocumentType,
  StaffCategory,
  SystemRole,
  UserAccount,
} from '../types/simahad.ts';

export function isSystemAdminRole(role?: SystemRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN_OPERATOR';
}

export function isSeniorPengasuh(user?: Pick<UserAccount, 'role' | 'staffCategory'> | null): boolean {
  if (!user || user.role !== 'PENGASUH') return false;
  return user.staffCategory !== 'MUSYRIF' && user.staffCategory !== 'MUSYRIFAH';
}

export function isMusyrifRole(user?: Pick<UserAccount, 'role' | 'staffCategory'> | null): boolean {
  if (!user || user.role !== 'PENGASUH') return false;
  return user.staffCategory === 'MUSYRIF' || user.staffCategory === 'MUSYRIFAH';
}

export interface StaffPreset {
  category: StaffCategory;
  label: string;
  shortLabel: string;
  role: SystemRole;
  defaultRoleLabel: string;
  defaultGender: GenderType;
  defaultScopeDormitoryId?: string;
  requiresNip: boolean;
  supportsNonAsn: boolean;
  defaultEmploymentStatus: EmploymentStatus;
  loginHint: string;
}

export const STAFF_PRESETS: StaffPreset[] = [
  {
    category: 'MUDIR',
    label: 'Mudir',
    shortLabel: 'Mudir',
    role: 'PIMPINAN',
    defaultRoleLabel: 'Mudir',
    defaultGender: 'PUTRA',
    requiresNip: true,
    supportsNonAsn: false,
    defaultEmploymentStatus: 'ASN',
    loginHint: 'Wajib menggunakan NIP (ASN) untuk login.',
  },
  {
    category: 'SEKRETARIS',
    label: 'Sekretaris',
    shortLabel: 'Sekretaris',
    role: 'PIMPINAN',
    defaultRoleLabel: 'Sekretaris',
    defaultGender: 'PUTRA',
    requiresNip: true,
    supportsNonAsn: false,
    defaultEmploymentStatus: 'ASN',
    loginHint: 'Wajib menggunakan NIP (ASN) untuk login.',
  },
  {
    category: 'PENGASUH',
    label: 'Pengasuh',
    shortLabel: 'Pengasuh',
    role: 'PENGASUH',
    defaultRoleLabel: 'Pengasuh',
    defaultGender: 'PUTRA',
    requiresNip: false,
    supportsNonAsn: true,
    defaultEmploymentStatus: 'ASN',
    loginHint: 'ASN login menggunakan NIP; Non-ASN boleh menggunakan NIK, NIM, NIDN, atau Nomor Identitas lain.',
  },
  {
    category: 'MUSYRIF',
    label: 'Musyrif (Ma’had Putra)',
    shortLabel: 'Musyrif',
    role: 'PENGASUH',
    defaultRoleLabel: 'Musyrif',
    defaultGender: 'PUTRA',
    defaultScopeDormitoryId: 'dorm_putra',
    requiresNip: false,
    supportsNonAsn: true,
    defaultEmploymentStatus: 'NON_ASN',
    loginHint: 'Login menggunakan NIP (ASN), NIM / NIK / Nomor Identitas lain (Non-ASN), atau Email terdaftar.',
  },
  {
    category: 'MUSYRIFAH',
    label: 'Musyrifah (Ma’had Putri)',
    shortLabel: 'Musyrifah',
    role: 'PENGASUH',
    defaultRoleLabel: 'Musyrifah',
    defaultGender: 'PUTRI',
    defaultScopeDormitoryId: 'dorm_putri',
    requiresNip: false,
    supportsNonAsn: true,
    defaultEmploymentStatus: 'NON_ASN',
    loginHint: 'Login menggunakan NIP (ASN), NIM / NIK / Nomor Identitas lain (Non-ASN), atau Email terdaftar.',
  },
  {
    category: 'MUDABBIR',
    label: 'Mudabbir (Lantai Putra)',
    shortLabel: 'Mudabbir',
    role: 'MUDABBIR',
    defaultRoleLabel: 'Mudabbir',
    defaultGender: 'PUTRA',
    defaultScopeDormitoryId: 'dorm_putra',
    requiresNip: false,
    supportsNonAsn: true,
    defaultEmploymentStatus: 'NON_ASN',
    loginHint: 'Login menggunakan NIM / NIK / Nomor Identitas atau Email terdaftar.',
  },
  {
    category: 'MUDABBIRAH',
    label: 'Mudabbirah (Lantai Putri)',
    shortLabel: 'Mudabbirah',
    role: 'MUDABBIR',
    defaultRoleLabel: 'Mudabbirah',
    defaultGender: 'PUTRI',
    defaultScopeDormitoryId: 'dorm_putri',
    requiresNip: false,
    supportsNonAsn: true,
    defaultEmploymentStatus: 'NON_ASN',
    loginHint: 'Login menggunakan NIM / NIK / Nomor Identitas atau Email terdaftar.',
  },
  {
    category: 'ADMIN_OPERATOR',
    label: 'Admin Operator',
    shortLabel: 'Admin Operator',
    role: 'ADMIN_OPERATOR',
    defaultRoleLabel: 'Admin Operator',
    defaultGender: 'PUTRA',
    requiresNip: false,
    supportsNonAsn: true,
    defaultEmploymentStatus: 'ASN',
    loginHint: 'Login menggunakan NIP, NIK/NIM, atau Email terdaftar.',
  },
  {
    category: 'SUPER_ADMIN',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    role: 'SUPER_ADMIN',
    defaultRoleLabel: 'Super Admin',
    defaultGender: 'PUTRA',
    requiresNip: false,
    supportsNonAsn: true,
    defaultEmploymentStatus: 'ASN',
    loginHint: 'Login menggunakan Email resmi atau NIP.',
  },
];

export const NON_ASN_IDENTITY_TYPES: { value: IdentityDocumentType; label: string }[] = [
  { value: 'NIK', label: 'NIK (KTP)' },
  { value: 'NIDN', label: 'NIDN / NUPTK' },
  { value: 'ID_PENGURUS', label: 'Nomor ID Pengurus / SK' },
  { value: 'NIM', label: 'NIM (Mahasiswa/Alumni)' },
];

export function getStaffPreset(category?: string): StaffPreset | undefined {
  return STAFF_PRESETS.find((p) => p.category === category);
}

/** Auto-detect NIK / NIM / ID Pengurus from a unified NIP/NIM/NIK input for Non-ASN staff */
export function inferNonAsnIdentityType(rawValue: string): IdentityDocumentType {
  const digits = rawValue.replace(/[^0-9]/g, '');
  const trimmed = rawValue.trim();
  if (/^\d{16}$/.test(digits) && digits.length === trimmed.replace(/[\s\-]/g, '').length) {
    return 'NIK';
  }
  if (/^\d{8,14}$/.test(digits) && digits.length === trimmed.replace(/[\s\-]/g, '').length) {
    return 'NIM';
  }
  return 'ID_PENGURUS';
}

/** Normalize an identifier (NIP/NIK/ID) by stripping whitespace, hyphens, dots, and slashes for reliable lookup */
export function normalizeIdentityCode(value: string | undefined | null): string {
  if (!value) return '';
  return value.trim().replace(/[\s\-./]+/g, '').toLowerCase();
}

/** Match a login input against email, NIM, NIP, or alternative identity number */
export function matchesLoginIdentifier(
  user: Pick<UserAccount, 'email' | 'nim' | 'nip' | 'identityNumber'>,
  rawIdentifier: string
): boolean {
  const trimmed = rawIdentifier.trim().toLowerCase();
  if (!trimmed) return false;
  if (user.email && user.email.trim().toLowerCase() === trimmed) return true;
  if (user.nim && user.nim.trim().toLowerCase() === trimmed) return true;

  const normalizedInput = normalizeIdentityCode(rawIdentifier);
  if (!normalizedInput) return false;
  if (user.nim && normalizeIdentityCode(user.nim) === normalizedInput) return true;
  if (user.nip && normalizeIdentityCode(user.nip) === normalizedInput) return true;
  if (user.identityNumber && normalizeIdentityCode(user.identityNumber) === normalizedInput) return true;
  return false;
}

export interface PengurusInput {
  staffCategory?: StaffCategory;
  role?: SystemRole;
  roleLabel?: string;
  fullName: string;
  email?: string;
  phone?: string;
  gender?: GenderType;
  employmentStatus?: EmploymentStatus;
  nip?: string;
  identityNumber?: string;
  identityType?: IdentityDocumentType;
  password?: string;
  scopeDormitoryId?: string;
  scopeFloorId?: string;
  positionUnit?: string;
}

export interface ValidatedPengurusResult {
  valid: boolean;
  error?: string;
  resolved?: {
    staffCategory: StaffCategory;
    role: SystemRole;
    roleLabel: string;
    fullName: string;
    email: string;
    phone: string;
    gender: GenderType;
    employmentStatus: EmploymentStatus;
    nip?: string;
    identityNumber?: string;
    identityType?: IdentityDocumentType;
    scopeDormitoryId?: string;
    scopeFloorId?: string;
    positionUnit?: string;
  };
}

export function validatePengurusAccountInput(
  input: PengurusInput,
  options: { requirePassword?: boolean } = {}
): ValidatedPengurusResult {
  const fullName = (input.fullName || '').trim();
  if (fullName.length < 2) {
    return { valid: false, error: 'Nama lengkap pengurus minimal 2 karakter wajib diisi.' };
  }

  const preset = getStaffPreset(input.staffCategory);
  const staffCategory: StaffCategory =
    preset?.category ||
    (input.role === 'PIMPINAN'
      ? 'MUDIR'
      : input.role === 'PENGASUH'
        ? 'PENGASUH'
        : input.role === 'MUDABBIR'
          ? input.gender === 'PUTRI'
            ? 'MUDABBIRAH'
            : 'MUDABBIR'
          : input.role === 'SUPER_ADMIN'
            ? 'SUPER_ADMIN'
            : 'ADMIN_OPERATOR');

  const resolvedPreset = getStaffPreset(staffCategory)!;
  const role: SystemRole = preset ? preset.role : input.role || resolvedPreset.role;
  const roleLabel = (input.roleLabel || '').trim() || resolvedPreset.defaultRoleLabel;

  const employmentStatus: EmploymentStatus = resolvedPreset.requiresNip
    ? 'ASN'
    : input.employmentStatus === 'NON_ASN' || input.employmentStatus === 'ASN'
      ? input.employmentStatus
      : resolvedPreset.defaultEmploymentStatus;

  const rawNipDigits = (input.nip || '').trim().replace(/[\s\-./]+/g, '');
  const cleanNip = /^\d{6,}$/.test(rawNipDigits) ? rawNipDigits : (input.nip || '').trim().replace(/\s+/g, '');
  const cleanIdentity = (input.identityNumber || '').trim();
  const rawEmail = (input.email || '').trim().toLowerCase();

  // Rule 1 & 2: Mudir & Sekretaris MUST have NIP (ASN)
  if (staffCategory === 'MUDIR' || staffCategory === 'SEKRETARIS') {
    const digitsOnly = cleanNip.replace(/[^0-9]/g, '');
    if (digitsOnly.length < 8) {
      return {
        valid: false,
        error: `Akun ${resolvedPreset.shortLabel} wajib mengisi NIP yang valid (minimal 8 digit angka, standar ASN 18 digit).`,
      };
    }
  }

  // Rule 3: Pengasuh ASN MUST have NIP; Pengasuh Non-ASN MUST have alternative identity number
  if (staffCategory === 'PENGASUH') {
    if (employmentStatus === 'ASN') {
      const digitsOnly = cleanNip.replace(/[^0-9]/g, '');
      if (digitsOnly.length < 8) {
        return {
          valid: false,
          error: 'Pengasuh berstatus ASN wajib mengisi NIP (minimal 8 digit angka) untuk login.',
        };
      }
    } else if (normalizeIdentityCode(cleanIdentity).length < 6) {
      return {
        valid: false,
        error: 'Pengasuh berstatus Non-ASN wajib mengisi Nomor Identitas lain (NIK, NIDN, NUPTK, atau ID Pengurus, minimal 6 karakter).',
      };
    }
  }

  // Rule 4 & 5: Musyrif / Musyrifah / Mudabbir / Admin must have at least NIP, Nomor Identitas, or valid Email
  const hasNip = cleanNip.replace(/[^0-9]/g, '').length >= 6;
  const hasIdentity = normalizeIdentityCode(cleanIdentity).length >= 5;
  const hasValidEmail = rawEmail.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail);

  if (rawEmail.length > 0 && !hasValidEmail) {
    return { valid: false, error: 'Format alamat email tidak valid.' };
  }

  if (
    (staffCategory === 'MUSYRIF' || staffCategory === 'MUSYRIFAH') &&
    employmentStatus === 'ASN' &&
    cleanNip.length > 0 &&
    !hasNip
  ) {
    return { valid: false, error: 'Format NIP tidak valid (minimal 6 digit angka).' };
  }

  if (!hasNip && !hasIdentity && !hasValidEmail) {
    return {
      valid: false,
      error: `Akun ${resolvedPreset.shortLabel} wajib memiliki minimal satu identitas login (NIP, Nomor Identitas lain, atau Email).`,
    };
  }

  if (options.requirePassword) {
    const pwd = String(input.password ?? '');
    if (pwd.length < 8) {
      return { valid: false, error: 'Kata sandi awal akun pengurus minimal 8 karakter wajib diisi.' };
    }
  }

  const primaryLoginSlug = hasNip
    ? `nip.${cleanNip.replace(/[^0-9a-zA-Z]/g, '').toLowerCase()}`
    : hasIdentity
      ? `id.${normalizeIdentityCode(cleanIdentity).replace(/[^0-9a-zA-Z]/g, '')}`
      : 'pengurus';

  const resolvedEmail = hasValidEmail ? rawEmail : `${primaryLoginSlug}@pengurus.simahad.internal`;

  const gender: GenderType =
    staffCategory === 'MUSYRIF' || staffCategory === 'MUDABBIR'
      ? 'PUTRA'
      : staffCategory === 'MUSYRIFAH' || staffCategory === 'MUDABBIRAH'
        ? 'PUTRI'
        : input.gender === 'PUTRI'
          ? 'PUTRI'
          : 'PUTRA';

  const identityType: IdentityDocumentType | undefined = hasNip
    ? 'NIP'
    : hasIdentity
      ? input.identityType && input.identityType !== 'NIP'
        ? input.identityType
        : inferNonAsnIdentityType(cleanIdentity)
      : undefined;

  return {
    valid: true,
    resolved: {
      staffCategory,
      role,
      roleLabel,
      fullName,
      email: resolvedEmail,
      phone: (input.phone || '').trim(),
      gender,
      employmentStatus,
      nip: hasNip ? cleanNip : undefined,
      identityNumber: hasIdentity ? cleanIdentity : undefined,
      identityType,
      scopeDormitoryId:
        (input.scopeDormitoryId || '').trim() || resolvedPreset.defaultScopeDormitoryId || undefined,
      scopeFloorId: (input.scopeFloorId || '').trim() || undefined,
      positionUnit: (input.positionUnit || '').trim() || roleLabel,
    },
  };
}
