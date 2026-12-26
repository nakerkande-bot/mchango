// IndexedDB : seul stockage du navigateur qui garde une clé privée non exportable.
const DB = "mchango";
const STORE = "kv";

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export const read = <T>(key: string) => run<T | undefined>("readonly", (s) => s.get(key));
export const write = (key: string, value: unknown) => run("readwrite", (s) => s.put(value, key));
export const remove = (key: string) => run("readwrite", (s) => s.delete(key));
