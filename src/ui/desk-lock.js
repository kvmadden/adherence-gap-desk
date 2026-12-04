// The protected app wraps browser storage for each signed seat. Serializing the read and
// synchronous write also protects ordinary tabs editing the same fictional record.
export function withDeskLock(key, write) {
  if (window.navigator.locks) return window.navigator.locks.request(key, write);
  return new Promise((resolve, reject) => {
    const open = window.indexedDB.open('stars-desk-writes', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('events');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('events', 'readwrite');
      let result, error;
      tx.objectStore('events').get(key).onsuccess = () => {
        try { result = write(); }
        catch (cause) { error = cause; tx.abort(); }
      };
      tx.oncomplete = () => { db.close(); resolve(result); };
      tx.onabort = () => { db.close(); reject(error || tx.error); };
    };
  });
}
