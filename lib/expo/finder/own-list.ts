import type { Company } from '@/lib/expo/finder/types'

/**
 * The owner's own exhibitor list, on the device they added it on.
 *
 * It is kept in the browser and nowhere else, under the account it was added
 * with. Whoever opens Expo next finds only their own: a list of any other
 * account is deleted, and signing out deletes it too.
 */

export type OwnList = { file: string; companies: Company[]; read: number; understood: number; withStand: number }
const NAME = 'abc-expo'
const STORE = 'lists'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const asked = indexedDB.open(NAME, 1)
    asked.onupgradeneeded = () => asked.result.createObjectStore(STORE)
    asked.onsuccess = () => {
      // Signing out in another tab deletes the database; it must not wait for this one.
      asked.result.onversionchange = () => asked.result.close()
      resolve(asked.result)
    }
    asked.onerror = () => reject(asked.error)
  })
}
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const asked = work(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(asked.result)
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export async function loadOwnList(owner: string): Promise<OwnList | null> {
  try {
    for (const key of await run('readonly', (s) => s.getAllKeys())) if (key !== owner) await run('readwrite', (s) => s.delete(key))
    return ((await run('readonly', (s) => s.get(owner))) as OwnList | undefined) ?? null
  } catch {
    return null // A private window without storage: the list lives as long as the page.
  }
}
/** False when this browser keeps nothing; the list still works until the page is closed. */
export async function keepOwnList(owner: string, list: OwnList | null): Promise<boolean> {
  try {
    await run('readwrite', (s) => (list ? s.put(list, owner) : s.delete(owner)) as IDBRequest<unknown>)
    return true
  } catch {
    return false
  }
}
/** On signing out. */
export function forgetOwnLists(): void {
  try {
    indexedDB.deleteDatabase(NAME)
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(SENTENCE)) sessionStorage.removeItem(key)
  } catch {}
}

/** The last sentence, for this tab and this account only. It is no part of any address. */
const SENTENCE = 'abc-expo:'
export type Kept = { text: string; ask?: unknown }
export function keepSentence(owner: string, kept: Kept): void {
  try {
    sessionStorage.setItem(SENTENCE + owner, JSON.stringify(kept))
  } catch {}
}
export function keptSentence(owner: string): Kept | null {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(SENTENCE) && key !== SENTENCE + owner) sessionStorage.removeItem(key)
    const kept = JSON.parse(sessionStorage.getItem(SENTENCE + owner) ?? 'null')
    return typeof kept?.text === 'string' ? kept : null
  } catch {
    return null
  }
}
