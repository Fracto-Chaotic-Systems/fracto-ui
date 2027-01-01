// contributors: Mike Hall (browser cache), OpenAI Codex (GPT-6) (implementation).
// Compressed files are authoritative. Prepared terrain is independently bounded.
const MAX_FILES = 512;
const MAX_FILE_BYTES = 1024 * 1024;
let opening;

export function mesh_cache_key({ namespace, profile, short_code, sha256 }) {
  return [namespace, profile.version, short_code, sha256];
}

function database() {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open("fracto-flight-meshes", 4);
      request.onupgradeneeded = ({ oldVersion }) => {
        const db = request.result;
        db.createObjectStore("plans");
        if (oldVersion === 3) return;
        db.createObjectStore("prepared").createIndex("created", "time");
        if (oldVersion === 2) return;
        if (oldVersion === 1) {
          for (const name of ["files", "access"]) {
            const store = request.transaction.objectStore(name);
            const cursor = store.openKeyCursor();
            cursor.onsuccess = () => {
              const row = cursor.result;
              if (!row) return;
              // Keys are [namespace, mesh profile version, code, digest].
              if (Array.isArray(row.key) && [1, 2].includes(row.key[1]))
                store.delete(row.key);
              row.continue();
            };
          }
          return;
        }
        db.createObjectStore("files");
        db.createObjectStore("access").createIndex("recent", "time");
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Mesh cache blocked"));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        resolve(db);
      };
    });
  return opening;
}

// Separate timestamps let hits touch the LRU without rewriting mesh blobs.
// Transactions serialize eviction across tabs. Storage errors are cache misses.
async function transact(key, operation, bytes) {
  try {
    const db = await database();
    return await new Promise((resolve, reject) => {
      const tx =
        operation === "read"
          ? db.transaction("files")
          : db.transaction(["files", "access"], "readwrite");
      const files = tx.objectStore("files");
      const access = operation === "read" ? null : tx.objectStore("access");
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      const touch = () =>
        access.put({ time: Date.now(), size: bytes.byteLength }, key);
      if (operation === "read") {
        const read = files.get(key);
        read.onsuccess = () => {
          result = read.result;
          // Avoid serializing probes behind LRU writes. Check the key again
          // in the metadata transaction in case another tab evicted it.
          if (result) {
            const index = db
              .transaction("access", "readwrite")
              .objectStore("access");
            const current = index.get(key);
            current.onsuccess = () => {
              if (current.result)
                index.put({ time: Date.now(), size: result.byteLength }, key);
            };
          }
        };
      } else if (operation === "remove") {
        files.delete(key);
        access.delete(key);
      } else {
        files.put(bytes, key);
        touch();
        const count = access.count();
        count.onsuccess = () => {
          if (count.result <= MAX_FILES) return;
          const oldest = access.index("recent").openKeyCursor();
          oldest.onsuccess = () => {
            const victim = oldest.result.primaryKey;
            files.delete(victim);
            access.delete(victim);
          };
        };
      }
    });
  } catch {
    return undefined;
  }
}

export const mesh_storage = {
  async plan(key, value) {
    try {
      const db = await database();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("plans", value ? "readwrite" : "readonly");
        const store = tx.objectStore("plans");
        const request = value ? store.put(value, key) : store.get(key);
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } catch {
      return undefined;
    }
  },
  async empty() {
    try {
      // A new origin can skip opening and upgrading a database just to
      // establish that there are no files. Workers create it on first save.
      if (indexedDB.databases && !opening) {
        const databases = await indexedDB.databases();
        if (!databases.some((db) => db.name === "fracto-flight-meshes"))
          return true;
      }
      const db = await database();
      return await new Promise((resolve, reject) => {
        const request = db.transaction("files").objectStore("files").count();
        request.onsuccess = () => resolve(request.result === 0);
        request.onerror = () => reject(request.error);
      });
    } catch {
      return false;
    }
  },
  async prepared(key, entry) {
    let timer;
    try {
      const db = await database();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("prepared", entry ? "readwrite" : "readonly");
        const store = tx.objectStore("prepared");
        tx.onabort = () => reject(tx.error);
        if (!entry) {
          const read = store.get(key);
          read.onsuccess = () => resolve(read.result);
          timer = setTimeout(resolve, 250);
          return;
        }
        store.put(entry, key);
        const count = store.count();
        count.onsuccess = () => {
          // Bound the prepared store to one full resident working set.
          if (count.result <= 208) return;
          const oldest = store.index("created").openKeyCursor();
          oldest.onsuccess = () => store.delete(oldest.result.primaryKey);
        };
        tx.oncomplete = () => resolve();
      });
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  },
  async size() {
    try {
      const db = await database();
      const entries = await new Promise((resolve, reject) => {
        const request = db.transaction("access").objectStore("access").getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      // Pre-instrumentation entries acquire sizes on their next hit.
      return entries.reduce((total, entry) => total + (entry.size ?? 0), 0);
    } catch {
      return null;
    }
  },
  async read(key) {
    // A stalled database must not occupy a network slot indefinitely.
    let timer;
    try {
      return await Promise.race([
        transact(key, "read"),
        new Promise((resolve) => {
          timer = setTimeout(resolve, 1000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  },
  save(key, bytes) {
    if (bytes.byteLength > 0 && bytes.byteLength <= MAX_FILE_BYTES)
      return transact(key, "save", bytes);
  },
  remove(key) {
    return transact(key, "remove");
  },
};

// A bad local copy must go through the normal network path exactly once.
export async function cached_mesh(record, decode, storage = mesh_storage) {
  const key = mesh_cache_key(record);
  const bytes = await storage.read(key);
  if (!bytes) return null;
  try {
    return await decode(bytes, record);
  } catch {
    void storage.remove(key);
    return null;
  }
}
