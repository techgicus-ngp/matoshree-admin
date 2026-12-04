import {
  addDoc, collection, doc, getDoc, getDocs, limit, query, updateDoc, where,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import { env } from '@/config/env';
import { COLLECTIONS, ROLES, SESSION_KEY } from '@/config/constants';
import { hasAccess, isAdmin, normalizeUser } from '@/models/user';

const users = () => collection(db, COLLECTIONS.users);

const storage = {
  get: () => { try { return localStorage.getItem(SESSION_KEY); } catch { return null; } },
  set: (v) => { try { localStorage.setItem(SESSION_KEY, v); } catch { /* private mode */ } },
  clear: () => { try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } },
};

async function findByEmail(email) {
  const snap = await getDocs(query(users(), where('email', '==', email.trim()), limit(1)));
  return snap.empty ? null : snap.docs[0];
}

/**
 * Optional first-run bootstrap. Controlled by VITE_SEED_DEFAULT_USERS so it
 * never runs (and never costs reads) on a normal start-up.
 */
export async function seedDefaultUsers() {
  if (!env.seed.enabled) return;
  const seeds = [
    { ...env.seed.admin, name: 'Admin', role: ROLES.admin },
    { ...env.seed.guest, name: 'Guest', role: ROLES.guest },
  ];
  for (const s of seeds) {
    if (!s.email || !s.password) continue;
    if (await findByEmail(s.email)) continue;
    const ref = await addDoc(users(), {
      email: s.email,
      password: s.password,
      name: s.name,
      groupName: '',
      role: s.role,
      createdDate: new Date().toISOString(),
      isAccessGranted: true,
    });
    await updateDoc(ref, { uid: ref.id });
  }
}

/** Restore the saved session; re-validated against Firestore every time. */
export async function loadSession() {
  const uid = storage.get();
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.users, uid));
    if (!snap.exists()) throw new Error('missing');
    const user = normalizeUser(snap.data(), snap.id);
    if (!hasAccess(user)) throw new Error('revoked');
    return user;
  } catch {
    storage.clear();
    return null;
  }
}

const denied = (e) =>
  e?.code === 'permission-denied'
    ? new Error(`Firestore refused access to "${COLLECTIONS.users}". Allow this collection in your Firestore rules.`)
    : e;

/** True when the users collection has at least one account (a 1-document read). */
export async function hasAnyUser() {
  try {
    return !(await getDocs(query(users(), limit(1)))).empty;
  } catch (e) {
    throw denied(e);
  }
}

/** First-run setup: creates the first admin, only while the collection is still empty. */
export async function createFirstAdmin({ name, email, password }) {
  if (await hasAnyUser()) throw new Error('An account already exists. Please sign in.');
  const ref = await addDoc(users(), {
    email: email.trim(),
    name: name.trim(),
    password: password.trim(),
    groupName: '',
    role: ROLES.admin,
    createdDate: new Date().toISOString(),
    isAccessGranted: true,
  });
  await updateDoc(ref, { uid: ref.id });
}

export async function signIn(email, password) {
  let snap;
  try {
    snap = await getDocs(
      query(users(), where('email', '==', email.trim()), where('password', '==', password.trim()), limit(1)),
    );
  } catch (e) {
    throw denied(e);
  }
  if (snap.empty) throw new Error('Invalid email or password.');
  const user = normalizeUser(snap.docs[0].data(), snap.docs[0].id);
  if (!hasAccess(user)) throw new Error('Access not granted. Please contact your administrator.');
  storage.set(user.uid);
  return user;
}

export const signOut = () => storage.clear();

export { isAdmin };
