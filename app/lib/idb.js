// Almacén local para borradores: aguanta más que localStorage y sobrevive a cerrar la pestaña.
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('balcon', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('cosas');
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
});
const run = async (mode, action) => { const database = await open(); return new Promise((resolve, reject) => { const request = action(database.transaction('cosas', mode).objectStore('cosas')); request.onsuccess = () => { resolve(request.result); database.close(); }; request.onerror = () => { reject(request.error); database.close(); }; }); };
export const readItem = (key) => run('readonly', (store) => store.get(key));
export const writeItem = (key, value) => run('readwrite', (store) => store.put(value, key));
export const removeItem = (key) => run('readwrite', (store) => store.delete(key));
