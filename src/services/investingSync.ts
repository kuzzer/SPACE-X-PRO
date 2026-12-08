import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from './firebase.ts';
import {
  InvestmentCategory,
  InvestmentCurrency,
  InvestmentPosition,
} from '../types.ts';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_CATEGORIES: InvestmentCategory[] = [
  'Stocks & ETFs',
  'Fixed Deposits & T-Bills',
  'Unit Trusts',
  'Crypto',
  'Cash Reserve',
];

function localStorageKey(ownerUid: string): string {
  return `apexal_investments_cache_${ownerUid}_v1`;
}

export function loadCachedInvestments(ownerUid: string): InvestmentPosition[] {
  if (typeof window === 'undefined' || !ownerUid) return [];
  try {
    const raw = localStorage.getItem(localStorageKey(ownerUid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedInvestments(ownerUid: string, items: InvestmentPosition[]): void {
  if (typeof window === 'undefined' || !ownerUid) return;
  try {
    localStorage.setItem(localStorageKey(ownerUid), JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function clampFinite(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Number(value.toFixed(2))));
}

function buildSanitizedInvestmentPayload(item: InvestmentPosition): InvestmentPosition {
  const safeId = SAFE_ID_REGEX.test(item.id)
    ? item.id.slice(0, 128)
    : `inv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const safeOwnerUid = SAFE_ID_REGEX.test(item.ownerUid)
    ? item.ownerUid.slice(0, 128)
    : '';
  const safeMemberId = SAFE_ID_REGEX.test(item.memberId)
    ? item.memberId.slice(0, 64)
    : 'm-1';

  const cleanName = (item.name || '').trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Investment name is required.');
  }
  if (!safeOwnerUid) {
    throw new Error('Verified owner account is required to save investments.');
  }

  const category: InvestmentCategory = VALID_CATEGORIES.includes(item.category)
    ? item.category
    : 'Stocks & ETFs';
  const currency: InvestmentCurrency = item.currency === 'USD' ? 'USD' : 'LKR';

  const nowIso = new Date().toISOString();
  const payload: InvestmentPosition = {
    id: safeId,
    ownerUid: safeOwnerUid,
    memberId: safeMemberId,
    name: cleanName,
    category,
    currency,
    investedAmount: clampFinite(item.investedAmount, 0, 1000000000),
    currentValue: clampFinite(item.currentValue, 0, 1000000000),
    annualYieldPct: clampFinite(item.annualYieldPct, -100, 500),
    createdAt: (item.createdAt || nowIso).slice(0, 64),
    updatedAt: nowIso.slice(0, 64),
  };

  const cleanTicker = item.ticker?.trim().slice(0, 24);
  if (cleanTicker) {
    payload.ticker = cleanTicker;
  }

  const cleanNotes = item.notes?.trim().slice(0, 400);
  if (cleanNotes) {
    payload.notes = cleanNotes;
  }

  return payload;
}

export function subscribeInvestmentsForUser(
  ownerUid: string,
  onData: (items: InvestmentPosition[]) => void,
  onError?: (err: unknown, quotaExceeded: boolean) => void
): () => void {
  if (!ownerUid || !SAFE_ID_REGEX.test(ownerUid)) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(firestoreDb, 'investments'),
    where('ownerUid', '==', ownerUid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as InvestmentPosition)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      saveCachedInvestments(ownerUid, items);
      onData(items);
    },
    (error) => {
      const quota = isFirestoreQuotaError(error);
      if (onError) {
        onError(error, quota);
      }
      if (!quota) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'investments');
        } catch {
          // logged concisely by handleFirestoreError
        }
      }
    }
  );
}

export async function saveInvestmentToFirestore(
  rawItem: InvestmentPosition
): Promise<InvestmentPosition> {
  const currentUser = firebaseAuth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Sign in with a verified Google account to sync investments.');
  }

  const payload = buildSanitizedInvestmentPayload({
    ...rawItem,
    ownerUid: currentUser.uid,
  });

  try {
    await setDoc(doc(firestoreDb, 'investments', payload.id), payload);
    return payload;
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `investments/${payload.id}`);
  }
}

export async function deleteInvestmentFromFirestore(investmentId: string): Promise<void> {
  const currentUser = firebaseAuth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Sign in with a verified Google account to delete investments.');
  }
  if (!SAFE_ID_REGEX.test(investmentId)) {
    throw new Error('Invalid investment document ID.');
  }

  try {
    await deleteDoc(doc(firestoreDb, 'investments', investmentId));
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.DELETE, `investments/${investmentId}`);
  }
}
