import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, testFirestoreConnection } from '../firebase';
import {
  buildFirestoreActivityPayload,
  buildFirestoreAnnouncementPayload,
  buildFirestoreDormitoryPayload,
  buildFirestoreInstitutionPayload,
  buildFirestoreMahadProfilePayload,
  buildFirestoreStudentPayload,
} from './featureHelpers';
import type { SimahadDataset } from '../types/simahad';

export interface CloudSyncSummary {
  syncedInstitution: boolean;
  syncedDormitories: number;
  syncedStudents: number;
  syncedActivities: number;
  syncedAnnouncements: number;
  syncedAt: string;
}

export interface CloudStatusSnapshot {
  connection: 'connected' | 'offline';
  firebaseSignedIn: boolean;
  firebaseEmail: string | null;
  lastCloudUpdatedAt: string | null;
  cloudAppName: string | null;
}

export async function inspectFirestoreCloudStatus(): Promise<CloudStatusSnapshot> {
  const connection = await testFirestoreConnection();
  const currentUser = auth.currentUser;
  let lastCloudUpdatedAt: string | null = null;
  let cloudAppName: string | null = null;

  if (connection === 'connected') {
    try {
      const snap = await getDoc(doc(db, 'institutionSettings', 'main'));
      if (snap.exists()) {
        const data = snap.data() as { updatedAt?: { toDate?: () => Date }; appName?: string };
        cloudAppName = typeof data.appName === 'string' ? data.appName : null;
        if (data.updatedAt && typeof data.updatedAt.toDate === 'function') {
          lastCloudUpdatedAt = data.updatedAt.toDate().toISOString();
        }
      }
    } catch {
      // Non-fatal status probe
    }
  }

  return {
    connection,
    firebaseSignedIn: Boolean(currentUser && currentUser.emailVerified),
    firebaseEmail: currentUser?.email || null,
    lastCloudUpdatedAt,
    cloudAppName,
  };
}

/**
 * Syncs institutional settings, dormitories, students, activities, and announcements
 * into Firebase Firestore while strictly obeying firestore.rules validation blueprints.
 */
export async function syncDatasetToFirestoreCloud(dataset: SimahadDataset): Promise<CloudSyncSummary> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error(
      'Sinkronisasi Firebase Cloud memerlukan sesi Login Google Super Admin terverifikasi. Silakan masuk dengan tombol "Masuk dengan Google" terlebih dahulu, atau gunakan Unduh Backup JSON.'
    );
  }

  const instPath = 'institutionSettings/main';
  try {
    const instPayload = buildFirestoreInstitutionPayload(dataset.institution);
    await setDoc(doc(db, 'institutionSettings', 'main'), {
      ...instPayload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, instPath);
  }

  if (dataset.institution.mahadProfile) {
    const profilePath = 'mahadProfiles/main';
    try {
      await setDoc(doc(db, 'mahadProfiles', 'main'), {
        ...buildFirestoreMahadProfilePayload(dataset.institution.mahadProfile),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, profilePath);
    }
  }

  let syncedDormitories = 0;
  for (const dorm of dataset.dormitories) {
    if (!/^[a-zA-Z0-9_-]+$/.test(dorm.id)) continue;
    const ref = doc(db, 'dormitories', dorm.id);
    try {
      const existing = await getDoc(ref);
      const payload = buildFirestoreDormitoryPayload(dorm);
      if (existing.exists()) {
        await setDoc(
          ref,
          {
            ...payload,
            createdAt: existing.data().createdAt,
            updatedAt: serverTimestamp(),
          },
          { merge: false }
        );
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      syncedDormitories += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `dormitories/${dorm.id}`);
    }
  }

  let syncedStudents = 0;
  for (const stu of dataset.students) {
    if (!/^[a-zA-Z0-9_-]+$/.test(stu.id)) continue;
    const ref = doc(db, 'students', stu.id);
    try {
      const existing = await getDoc(ref);
      const payload = buildFirestoreStudentPayload(stu);
      if (existing.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      syncedStudents += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${stu.id}`);
    }
  }

  let syncedActivities = 0;
  for (const act of dataset.activities.slice(0, 60)) {
    if (!/^[a-zA-Z0-9_-]+$/.test(act.id)) continue;
    const ref = doc(db, 'activities', act.id);
    try {
      const existing = await getDoc(ref);
      const payload = buildFirestoreActivityPayload(act);
      if (existing.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      syncedActivities += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `activities/${act.id}`);
    }
  }

  let syncedAnnouncements = 0;
  for (const ann of dataset.announcements.slice(0, 30)) {
    if (!/^[a-zA-Z0-9_-]+$/.test(ann.id)) continue;
    const ref = doc(db, 'announcements', ann.id);
    try {
      const existing = await getDoc(ref);
      const payload = buildFirestoreAnnouncementPayload(ann, currentUser.uid);
      if (existing.exists()) {
        await setDoc(ref, {
          ...payload,
          createdBy: existing.data().createdBy,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      syncedAnnouncements += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `announcements/${ann.id}`);
    }
  }

  return {
    syncedInstitution: true,
    syncedDormitories,
    syncedStudents,
    syncedActivities,
    syncedAnnouncements,
    syncedAt: new Date().toISOString(),
  };
}

export async function syncSingleDormitoryToFirestore(dorm: SimahadDataset['dormitories'][number]): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  if (!/^[a-zA-Z0-9_-]+$/.test(dorm.id)) return;
  const ref = doc(db, 'dormitories', dorm.id);
  try {
    const existing = await getDoc(ref);
    const payload = buildFirestoreDormitoryPayload(dorm);
    if (existing.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `dormitories/${dorm.id}`);
  }
}
