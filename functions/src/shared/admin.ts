import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

if (getApps().length === 0) {
  initializeApp();
}

export const db = getFirestore();
export const adminAuth = getAuth();

export function requireAuthUid(request: CallableRequest<unknown>): string {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  return uid;
}

export async function requireActiveProfile(uid: string) {
  const snap = await db.collection('profiles').doc(uid).get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Player profile not found.');
  }
  const profile = snap.data()!;
  if (profile.isBanned) {
    throw new HttpsError('permission-denied', 'Account is suspended.');
  }
  return profile;
}

export async function requireAdminProfile(uid: string) {
  const profile = await requireActiveProfile(uid);
  if (profile.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Administrator privileges required.');
  }
  return profile;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]!;
  }
  return code;
}
