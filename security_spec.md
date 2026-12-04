# SIMA’HAD V1.0 — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Default Deny**: Every Firestore path not explicitly authorized returns `PERMISSION_DENIED`.
2. **No Self-Privilege Escalation**: Users can never create or update their own `role`, `status`, `scopeDormitoryId`, or `scopeFloorId` in `/users/{userId}`. Only a verified `SUPER_ADMIN` or `ADMIN_OPERATOR` (for lower roles) can manage RBAC records.
3. **PII Isolation**: Private contact info (`/users/{userId}/private/{docId}`) is readable ONLY by `userId == request.auth.uid` or verified admin.
4. **Student Scope Containment**: A `MAHASANTRI` can only read their own `/students/{studentId}`, `/attendances/{attendanceId}`, `/permissionRequests/{permissionId}`, and published (`status == 'DIPUBLIKASIKAN'`) `/evaluationRecords/{evaluationId}`.
5. **Evaluation Terminal State Locking**: Once an `EvaluationRecord` reaches `FINAL`, `DIPUBLIKASIKAN`, or `ARSIP`, non-admin users cannot edit it.
6. **Immutable Audit Trail**: `/auditLogs/{logId}` is strictly append-only (`allow update, delete: if false`).
7. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on Firestore writes must equal `request.time`.
8. **Dynamic QR Code Anti-Spoofing (Server-Side)**: QR tokens are HMAC-SHA256 signed with 20-minute rotation, contain zero PII/NIM, reject expired or rotated tokens, enforce floor/dormitory scope matching, and prevent duplicate attendance atomically.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Expected Result |
|---|---------------|-------------|-----------------|
| 1 | Self-assigned SUPER_ADMIN role on profile create | `/users/{attackerUid}` | `PERMISSION_DENIED` |
| 2 | Shadow field injection (`isAdmin: true`) on permission create | `/permissionRequests/{id}` | `PERMISSION_DENIED` |
| 3 | Unverified email spoofing admin address | `/institutionSettings/main` | `PERMISSION_DENIED` |
| 4 | Non-owner reading another user's private PII | `/users/{victimUid}/private/info` | `PERMISSION_DENIED` |
| 5 | Blanket list query on `/students` by Mahasantri | `/students` | `PERMISSION_DENIED` |
| 6 | Cross-student permission creation (`userId != auth.uid`) | `/permissionRequests/{id}` | `PERMISSION_DENIED` |
| 7 | Mahasantri self-approving own permission (`status: 'DISETUJUI'`) | `/permissionRequests/{id}` | `PERMISSION_DENIED` |
| 8 | Editing a finalized/published evaluation record | `/evaluationRecords/{id}` | `PERMISSION_DENIED` |
| 9 | Reading unpublished draft evaluation as Mahasantri | `/evaluationRecords/{id}` | `PERMISSION_DENIED` |
| 10 | Deleting or modifying an audit log entry | `/auditLogs/{id}` | `PERMISSION_DENIED` |
| 11 | Client-forged timestamp (`createdAt != request.time`) | `/permissionRequests/{id}` | `PERMISSION_DENIED` |
| 12 | Oversized 1.5KB document ID / 100KB reason payload poisoning | `/announcements/{hugeId}` | `PERMISSION_DENIED` |
