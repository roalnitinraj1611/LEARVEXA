import {
  ScannerDocumentRecord,
  ScannerFolderRecord,
  ScannerPageRecord,
} from './scannerTypes';

const SCANNER_IDB_NAME = 'vyroniq_scanner_db_v1';
const SCANNER_IDB_VERSION = 1;
const STORE_FOLDERS = 'folders';
const STORE_DOCS = 'documents';
const STORE_PAGES = 'pages';

function openScannerIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline document storage is not available on this device.'));
      return;
    }
    const req = indexedDB.open(SCANNER_IDB_NAME, SCANNER_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        const docStore = db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
        docStore.createIndex('folderId', 'folderId', { unique: false });
        docStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        const pageStore = db.createObjectStore(STORE_PAGES, { keyPath: 'id' });
        pageStore.createIndex('documentId', 'documentId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error('Failed to open local document storage.'));
  });
}

function wrapTxError(err: DOMException | null): Error {
  if (!err) return new Error('Local storage operation failed.');
  if (err.name === 'QuotaExceededError') {
    return new Error(
      'Device storage is full. Delete old scans or compress exports to free space.'
    );
  }
  return new Error(err.message || 'Local storage operation failed.');
}

// ---------- Folders ----------

export async function listScannerFolders(): Promise<ScannerFolderRecord[]> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FOLDERS, 'readonly');
    const req = tx.objectStore(STORE_FOLDERS).getAll();
    req.onsuccess = () => {
      const items = ((req.result as ScannerFolderRecord[]) || []).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      resolve(items);
    };
    req.onerror = () => reject(wrapTxError(req.error));
  });
}

export async function saveScannerFolder(
  folder: ScannerFolderRecord
): Promise<void> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FOLDERS, 'readwrite');
    tx.objectStore(STORE_FOLDERS).put(folder);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapTxError(tx.error));
  });
}

export async function deleteScannerFolder(folderId: string): Promise<void> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_FOLDERS, STORE_DOCS], 'readwrite');
    tx.objectStore(STORE_FOLDERS).delete(folderId);
    const docsStore = tx.objectStore(STORE_DOCS);
    const index = docsStore.index('folderId');
    const req = index.getAll(IDBKeyRange.only(folderId));
    req.onsuccess = () => {
      const docs = (req.result as ScannerDocumentRecord[]) || [];
      for (const doc of docs) {
        docsStore.put({ ...doc, folderId: null, updatedAt: new Date().toISOString() });
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapTxError(tx.error));
  });
}

// ---------- Documents ----------

export async function listScannerDocuments(): Promise<ScannerDocumentRecord[]> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOCS, 'readonly');
    const req = tx.objectStore(STORE_DOCS).getAll();
    req.onsuccess = () => {
      const items = ((req.result as ScannerDocumentRecord[]) || []).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      resolve(items);
    };
    req.onerror = () => reject(wrapTxError(req.error));
  });
}

export async function getScannerDocument(
  documentId: string
): Promise<ScannerDocumentRecord | null> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOCS, 'readonly');
    const req = tx.objectStore(STORE_DOCS).get(documentId);
    req.onsuccess = () => resolve((req.result as ScannerDocumentRecord) || null);
    req.onerror = () => reject(wrapTxError(req.error));
  });
}

export async function saveScannerDocument(
  doc: ScannerDocumentRecord
): Promise<void> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOCS, 'readwrite');
    tx.objectStore(STORE_DOCS).put(doc);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapTxError(tx.error));
  });
}

export async function saveDocumentWithPages(
  doc: ScannerDocumentRecord,
  pages: ScannerPageRecord[]
): Promise<void> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCS, STORE_PAGES], 'readwrite');
    tx.objectStore(STORE_DOCS).put(doc);
    const pageStore = tx.objectStore(STORE_PAGES);
    for (const page of pages) {
      pageStore.put(page);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapTxError(tx.error));
  });
}

export async function deleteScannerDocument(documentId: string): Promise<void> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCS, STORE_PAGES], 'readwrite');
    tx.objectStore(STORE_DOCS).delete(documentId);
    const pageStore = tx.objectStore(STORE_PAGES);
    const idx = pageStore.index('documentId');
    const keyReq = idx.getAllKeys(IDBKeyRange.only(documentId));
    keyReq.onsuccess = () => {
      const keys = keyReq.result || [];
      for (const k of keys) {
        pageStore.delete(k);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapTxError(tx.error));
  });
}

// ---------- Pages ----------

export async function listDocumentPages(
  documentId: string
): Promise<ScannerPageRecord[]> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PAGES, 'readonly');
    const idx = tx.objectStore(STORE_PAGES).index('documentId');
    const req = idx.getAll(IDBKeyRange.only(documentId));
    req.onsuccess = () => {
      const pages = ((req.result as ScannerPageRecord[]) || []).sort(
        (a, b) => a.orderIndex - b.orderIndex
      );
      resolve(pages);
    };
    req.onerror = () => reject(wrapTxError(req.error));
  });
}

export async function saveScannerPage(page: ScannerPageRecord): Promise<void> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PAGES, 'readwrite');
    tx.objectStore(STORE_PAGES).put(page);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapTxError(tx.error));
  });
}

export async function replaceDocumentPages(
  documentId: string,
  pages: ScannerPageRecord[]
): Promise<void> {
  const db = await openScannerIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PAGES, 'readwrite');
    const pageStore = tx.objectStore(STORE_PAGES);
    const idx = pageStore.index('documentId');
    const keyReq = idx.getAllKeys(IDBKeyRange.only(documentId));
    keyReq.onsuccess = () => {
      const keys = keyReq.result || [];
      for (const k of keys) {
        pageStore.delete(k);
      }
      for (const p of pages) {
        pageStore.put(p);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapTxError(tx.error));
  });
}

export function computeDocumentSummary(
  baseDoc: ScannerDocumentRecord,
  pages: ScannerPageRecord[]
): ScannerDocumentRecord {
  const sorted = [...pages].sort((a, b) => a.orderIndex - b.orderIndex);
  const totalSizeBytes = sorted.reduce((acc, p) => acc + (p.sizeBytes || 0), 0);
  const ocrTextIndex = sorted
    .map((p) => (p.ocrText || '').trim())
    .filter(Boolean)
    .join('\n\n');
  const langSet = new Set(
    sorted.map((p) => p.ocrLanguage).filter((l): l is NonNullable<typeof l> => Boolean(l))
  );
  return {
    ...baseDoc,
    pageCount: sorted.length,
    totalSizeBytes,
    thumbnailDataUrl: sorted[0]?.thumbnailDataUrl || '',
    ocrTextIndex,
    ocrLanguages: Array.from(langSet),
    updatedAt: new Date().toISOString(),
  };
}

export async function duplicateScannerDocument(
  sourceDoc: ScannerDocumentRecord
): Promise<ScannerDocumentRecord> {
  const pages = await listDocumentPages(sourceDoc.id);
  const now = new Date().toISOString();
  const newDocId = `scan_doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const clonedPages: ScannerPageRecord[] = pages.map((p, idx) => ({
    ...p,
    id: `scan_pg_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    documentId: newDocId,
    orderIndex: idx,
    createdAt: now,
    updatedAt: now,
  }));
  const newDoc: ScannerDocumentRecord = {
    ...sourceDoc,
    id: newDocId,
    title: `${sourceDoc.title} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
  await saveDocumentWithPages(computeDocumentSummary(newDoc, clonedPages), clonedPages);
  return computeDocumentSummary(newDoc, clonedPages);
}

export async function estimateStorageUsage(): Promise<{
  usedBytes: number;
  quotaBytes: number | null;
}> {
  const docs = await listScannerDocuments();
  const localSum = docs.reduce((acc, d) => acc + (d.totalSizeBytes || 0), 0);
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: localSum,
        quotaBytes: typeof est.quota === 'number' ? est.quota : null,
      };
    }
  } catch {
    // ignore
  }
  return { usedBytes: localSum, quotaBytes: null };
}
