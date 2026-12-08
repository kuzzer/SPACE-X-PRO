import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from './auth.ts';

const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents`;

let quotaBlockedUntilMs = 0;

export class FirestoreQuotaError extends Error {
  public readonly isQuotaError = true;
  constructor(message: string) {
    super(message);
    this.name = 'FirestoreQuotaError';
  }
}

export function isFirestoreQuotaBlocked(): boolean {
  return Date.now() < quotaBlockedUntilMs;
}

export function getFirestoreQuotaBlockedUntil(): number {
  return quotaBlockedUntilMs;
}

function handleRestFailure(op: string, path: string, status: number, text: string): never {
  if (
    status === 429 ||
    text.includes('Quota limit exceeded') ||
    text.includes('RESOURCE_EXHAUSTED')
  ) {
    quotaBlockedUntilMs = Date.now() + 5 * 60_000;
    throw new FirestoreQuotaError(`Firestore ${op} ${path} failed (429): Quota limit exceeded`);
  }
  throw new Error(`Firestore ${op} ${path} failed (${status}): ${text}`);
}

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export function toFirestoreValue(val: any): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((v) => v !== undefined).map((v) => toFirestoreValue(v)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    const arr = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return arr.map((item: any) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function docFromRest(docJson: any): Record<string, any> {
  const fields = docJson?.fields || {};
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    result[k] = fromFirestoreValue(v);
  }
  return result;
}

function toFieldsMap(obj: Record<string, any>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

export async function fsGetDoc<T = Record<string, any>>(
  docPath: string,
  idToken: string
): Promise<T | null> {
  if (isFirestoreQuotaBlocked()) {
    throw new FirestoreQuotaError(`Firestore GET ${docPath} skipped during quota cooldown`);
  }
  const url = `${FIRESTORE_BASE_URL}/${docPath}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    handleRestFailure('GET', docPath, res.status, text);
  }
  const json = await res.json();
  return docFromRest(json) as T;
}

export async function fsListCollection<T = Record<string, any>>(
  collectionPath: string,
  idToken: string
): Promise<{ id: string; data: T }[]> {
  if (isFirestoreQuotaBlocked()) {
    throw new FirestoreQuotaError(`Firestore LIST ${collectionPath} skipped during quota cooldown`);
  }
  const results: { id: string; data: T }[] = [];
  let pageToken = '';

  do {
    const url = new URL(`${FIRESTORE_BASE_URL}/${collectionPath}`);
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (res.status === 404) return [];
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      handleRestFailure('LIST', collectionPath, res.status, text);
    }
    const json = (await res.json()) as { documents?: any[]; nextPageToken?: string };
    for (const docItem of json.documents || []) {
      const nameParts = String(docItem.name || '').split('/');
      const id = nameParts[nameParts.length - 1] || '';
      results.push({ id, data: docFromRest(docItem) as T });
    }
    pageToken = json.nextPageToken || '';
  } while (pageToken && results.length < 300);

  return results;
}

export async function fsQueryIn<T = Record<string, any>>(
  collectionPath: string,
  fieldPath: string,
  values: string[],
  idToken: string
): Promise<{ id: string; data: T }[]> {
  if (isFirestoreQuotaBlocked()) {
    throw new FirestoreQuotaError(`Firestore QUERY ${collectionPath} skipped during quota cooldown`);
  }
  const parts = collectionPath.split('/').filter(Boolean);
  const collectionId = parts[parts.length - 1];
  const parentPath = parts.slice(0, -1).join('/');
  const endpoint = parentPath
    ? `${FIRESTORE_BASE_URL}/${parentPath}:runQuery`
    : `${FIRESTORE_BASE_URL}:runQuery`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'IN',
            value: {
              arrayValue: {
                values: values.map((v) => ({ stringValue: v })),
              },
            },
          },
        },
        limit: 150,
      },
    }),
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    handleRestFailure('QUERY', collectionPath, res.status, text);
  }

  const rows = (await res.json()) as { document?: any }[];
  const results: { id: string; data: T }[] = [];
  for (const row of rows || []) {
    if (row.document) {
      const nameParts = String(row.document.name || '').split('/');
      const id = nameParts[nameParts.length - 1] || '';
      results.push({ id, data: docFromRest(row.document) as T });
    }
  }
  return results;
}

export async function fsQueryIntRange<T = Record<string, any>>(
  collectionPath: string,
  fieldPath: string,
  minVal: number,
  maxVal: number,
  idToken: string
): Promise<{ id: string; data: T }[]> {
  if (isFirestoreQuotaBlocked()) {
    throw new FirestoreQuotaError(`Firestore QUERY ${collectionPath} skipped during quota cooldown`);
  }
  const parts = collectionPath.split('/').filter(Boolean);
  const collectionId = parts[parts.length - 1];
  const parentPath = parts.slice(0, -1).join('/');
  const endpoint = parentPath
    ? `${FIRESTORE_BASE_URL}/${parentPath}:runQuery`
    : `${FIRESTORE_BASE_URL}:runQuery`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath },
                  op: 'GREATER_THAN_OR_EQUAL',
                  value: { integerValue: String(minVal) },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath },
                  op: 'LESS_THAN_OR_EQUAL',
                  value: { integerValue: String(maxVal) },
                },
              },
            ],
          },
        },
        limit: 100,
      },
    }),
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    handleRestFailure('QUERY', collectionPath, res.status, text);
  }

  const rows = (await res.json()) as { document?: any }[];
  const results: { id: string; data: T }[] = [];
  for (const row of rows || []) {
    if (row.document) {
      const nameParts = String(row.document.name || '').split('/');
      const id = nameParts[nameParts.length - 1] || '';
      results.push({ id, data: docFromRest(row.document) as T });
    }
  }
  return results;
}

export async function fsSetDoc(
  docPath: string,
  data: Record<string, any>,
  idToken: string
): Promise<void> {
  if (isFirestoreQuotaBlocked()) {
    throw new FirestoreQuotaError(`Firestore SET ${docPath} skipped during quota cooldown`);
  }
  const url = `${FIRESTORE_BASE_URL}/${docPath}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: toFieldsMap(data),
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    handleRestFailure('SET', docPath, res.status, text);
  }
}

export async function fsPatchDoc(
  docPath: string,
  data: Record<string, any>,
  updateFields: string[],
  idToken: string
): Promise<void> {
  if (isFirestoreQuotaBlocked()) {
    throw new FirestoreQuotaError(`Firestore PATCH ${docPath} skipped during quota cooldown`);
  }
  const url = new URL(`${FIRESTORE_BASE_URL}/${docPath}`);
  for (const field of updateFields) {
    url.searchParams.append('updateMask.fieldPaths', field);
  }
  const subset: Record<string, any> = {};
  for (const field of updateFields) {
    if (data[field] !== undefined) {
      subset[field] = data[field];
    }
  }
  const res = await fetch(url.toString(), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: toFieldsMap(subset),
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    handleRestFailure('PATCH', docPath, res.status, text);
  }
}

export async function fsDeleteDoc(docPath: string, idToken: string): Promise<void> {
  if (isFirestoreQuotaBlocked()) {
    throw new FirestoreQuotaError(`Firestore DELETE ${docPath} skipped during quota cooldown`);
  }
  const url = `${FIRESTORE_BASE_URL}/${docPath}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (res.status === 404) return;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    handleRestFailure('DELETE', docPath, res.status, text);
  }
}
