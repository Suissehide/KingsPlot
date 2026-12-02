/**
 * Sauvegarde locale (D-05) : un petit magasin clé-valeur dans IndexedDB. Si IndexedDB manque
 * (navigation privée, rendu serveur), on garde les valeurs en mémoire pour la session.
 */

const DB = 'kingsplot'
const STORE = 'save'
const memory = new Map<string, unknown>()

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

let db: Promise<IDBDatabase | null> | undefined
const database = () => {
  db ??= open()
  return db
}

export async function load<T>(key: string): Promise<T | undefined> {
  const d = await database()
  if (!d) return memory.get(key) as T | undefined
  return new Promise((resolve) => {
    const request = d.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    request.onsuccess = () => resolve(request.result as T | undefined)
    request.onerror = () => resolve(memory.get(key) as T | undefined)
  })
}

export async function save(key: string, value: unknown): Promise<void> {
  memory.set(key, value)
  const d = await database()
  if (!d) return
  await new Promise<void>((resolve) => {
    const tx = d.transaction(STORE, 'readwrite')
    if (value === undefined) tx.objectStore(STORE).delete(key)
    else tx.objectStore(STORE).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}
