export type QueuedUploadStatus = "pending" | "uploading" | "failed" | "confirmed";

export type QueuedAudioPart = {
  id: string;
  meetingId: string;
  partNumber: number;
  mimeType: string;
  sizeBytes: number;
  checksum: string | null;
  blob: Blob;
  status: QueuedUploadStatus;
  attempts: number;
  audioFileId: string | null;
  lastError: string | null;
  createdAt: number;
  updatedAt: number;
};

const DB_NAME = "lingvya-audio-uploads";
const DB_VERSION = 1;
const STORE = "parts";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponível neste navegador."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("meetingId", "meetingId", { unique: false });
        store.createIndex("status", "status", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Falha ao abrir IndexedDB."));
  });
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Falha no IndexedDB."));
  });
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

export async function putQueuedPart(part: QueuedAudioPart): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    await reqToPromise(tx.objectStore(STORE).put(part));
  } finally {
    db.close();
  }
}

export async function getQueuedPart(id: string): Promise<QueuedAudioPart | undefined> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readonly");
    return await reqToPromise(tx.objectStore(STORE).get(id));
  } finally {
    db.close();
  }
}

export async function listQueuedPartsForMeeting(meetingId: string): Promise<QueuedAudioPart[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readonly");
    const index = tx.objectStore(STORE).index("meetingId");
    const rows = await reqToPromise(index.getAll(meetingId));
    return (rows as QueuedAudioPart[]).sort((a, b) => a.partNumber - b.partNumber);
  } finally {
    db.close();
  }
}

export async function deleteQueuedPart(id: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    await reqToPromise(tx.objectStore(STORE).delete(id));
  } finally {
    db.close();
  }
}

export async function clearConfirmedForMeeting(meetingId: string): Promise<void> {
  const parts = await listQueuedPartsForMeeting(meetingId);
  await Promise.all(
    parts.filter((part) => part.status === "confirmed").map((part) => deleteQueuedPart(part.id)),
  );
}
