import {
  collection, doc, documentId, getDoc, getDocs, limit, orderBy, query, runTransaction, updateDoc, where,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import { env } from '@/config/env';
import { COLLECTIONS } from '@/config/constants';
import { normalizePlot, serializePlot } from '@/models/plot';
import { isHiddenType } from '@/utils/plot';

const mapRef = (id) => doc(db, COLLECTIONS.maps, id);

function toMap(snap) {
  const d = snap.data() ?? {};
  const rates = {};
  for (const [k, v] of Object.entries(d.categoryRates ?? {})) rates[k] = Number(v) || 0;
  return {
    id: snap.id,
    name: d.name ?? 'Unnamed Map',
    isEnabled: d.isEnabled ?? true,
    categoryRates: rates,
    plots: (d.plots ?? []).map(normalizePlot),
  };
}

export async function fetchMap(mapId) {
  const snap = await getDoc(mapRef(mapId));
  return snap.exists() ? toMap(snap) : null;
}

/** The configured default map, or the most recently created one. */
export async function fetchDefaultMap() {
  if (env.defaultMapId) {
    const m = await fetchMap(env.defaultMapId);
    if (m) return m;
  }
  const snap = await getDocs(query(collection(db, COLLECTIONS.maps), orderBy('createdDate', 'desc'), limit(1)));
  return snap.empty ? null : toMap(snap.docs[0]);
}

/** Map ids this app may use: VITE_DEFAULT_MAP_ID + VITE_ALLOWED_MAP_IDS. Empty = no restriction. */
const configuredMapIds = () => [...new Set([env.defaultMapId, ...env.allowedMapIds].filter(Boolean))];

/** Map documents, limited to the configured ids (or every map when none are configured). */
async function fetchMapDocs() {
  const ids = configuredMapIds();
  if (ids.length === 0) return (await getDocs(collection(db, COLLECTIONS.maps))).docs;
  // Firestore `in` accepts at most 30 values per query.
  const chunks = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
  const snaps = await Promise.all(
    chunks.map((c) => getDocs(query(collection(db, COLLECTIONS.maps), where(documentId(), 'in', c)))),
  );
  return snaps.flatMap((s) => s.docs);
}

/** Maps offered in the selector (lightweight: no plot normalisation). */
export async function listMaps() {
  const docs = await fetchMapDocs();
  return docs
    .map((d) => {
      const x = d.data();
      const plots = (x.plots ?? []).filter((p) => !isHiddenType(normalizePlot(p)));
      return { id: d.id, name: x.name ?? 'Unnamed Map', isEnabled: x.isEnabled ?? true, plotCount: plots.length };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const setMapEnabled = (mapId, isEnabled) => updateDoc(mapRef(mapId), { isEnabled });
export const renameMap = (mapId, name) => updateDoc(mapRef(mapId), { name });
export const saveCategoryRates = (mapId, categoryRates) => updateDoc(mapRef(mapId), { categoryRates });

/**
 * Apply plot changes atomically. The plots live in one array on the map doc, so
 * a transaction avoids clobbering concurrent edits from another admin.
 * `changes` = [{ srNo, plot }] where plot is the full UI plot to write.
 * Stored objects are merged (not replaced) so unknown fields survive.
 */
export async function savePlots(mapId, changes) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(mapRef(mapId));
    if (!snap.exists()) throw new Error('Map not found');
    const stored = [...(snap.data().plots ?? [])];
    const bySr = new Map(stored.map((p, i) => [String(p.srNo ?? ''), i]));
    for (const { srNo, plot } of changes) {
      const i = bySr.get(String(srNo));
      if (i === undefined) continue;
      stored[i] = { ...stored[i], ...serializePlot(plot) };
    }
    tx.update(mapRef(mapId), { plots: stored });
  });
}
