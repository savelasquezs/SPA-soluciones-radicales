import { isServiceId } from '@/helpers/adminServices'
import { closureNoteLength, closureNoteLimit } from '@/helpers/technicianServices'
async function database() { return (await import('@/services/offlineDatabase')).offlineDatabase }

// Borradores que todavía no admiten una operación remota (p. ej., una observación sin C/CP/NC/NA).
function key(actorId: string, serviceId: string, areaId: string, kind: string, itemId: string): string {
  if (![actorId, serviceId, areaId, itemId].every(isServiceId)) throw new Error('El contexto del borrador no es válido.')
  return `technician-work:${actorId}:${serviceId}:${areaId}:${kind}:${itemId}`
}

interface CriterionWorkDraft {
  note: string
  photos: File[]
  retainedPaths?: string[]
}

export async function loadCriterionDrafts(actorId: string, serviceId: string, areaId: string, ids: string[]): Promise<Record<string, CriterionWorkDraft>> {
  const db = await database()
  const values = await Promise.all(ids.map(async id => {
    const value = await db.get('drafts', key(actorId, serviceId, areaId, 'criterion', id)) as CriterionWorkDraft | undefined
    return value ? [[id, value] as const] : []
  }))
  return Object.fromEntries(values.flat())
}

export async function saveCriterionNote(actorId: string, serviceId: string, areaId: string, id: string, note: string, photos: File[] = [], retainedPaths?: string[]): Promise<void> {
  const db = await database()
  const storageKey = key(actorId, serviceId, areaId, 'criterion', id)
  if (!note && !photos.length && !retainedPaths) await db.delete('drafts', storageKey)
  else await db.put('drafts', { note: note.slice(0, 2_000), photos: [...photos], retainedPaths }, storageKey)
}

export interface AreaAccessDraft { description: string; photos: File[] }
export async function loadAreaAccessDraft(actorId: string, serviceId: string, areaId: string): Promise<AreaAccessDraft | null> {
  const value = await (await database()).get('drafts', key(actorId, serviceId, areaId, 'access', areaId)) as AreaAccessDraft | undefined
  if (!value || typeof value.description !== 'string' || !Array.isArray(value.photos)) return null
  return value
}
export async function saveAreaAccessDraft(actorId: string, serviceId: string, areaId: string, draft: AreaAccessDraft): Promise<void> {
  await (await database()).put('drafts', { description: draft.description.slice(0, 2_000), photos: draft.photos.slice(0, 5) },
    key(actorId, serviceId, areaId, 'access', areaId))
}
export async function clearAreaAccessDraft(actorId: string, serviceId: string, areaId: string): Promise<void> {
  await (await database()).delete('drafts', key(actorId, serviceId, areaId, 'access', areaId))
}

export async function loadCriterionPhotos(actorId: string, serviceId: string, areaId: string, ids: string[]): Promise<Record<string, File[]>> {
  const drafts = await loadCriterionDrafts(actorId, serviceId, areaId, ids)
  return Object.fromEntries(Object.entries(drafts).flatMap(([id, draft]) => draft.photos?.length ? [[id, draft.photos]] : []))
}

function closureNotesKey(actorId: string, serviceId: string): string {
  if (!isServiceId(actorId) || !isServiceId(serviceId)) throw new Error('El contexto del borrador no es válido.')
  return `technician-work:${actorId}:${serviceId}:closure-notes`
}

function normalizeClosureNotes(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((note): note is string => typeof note === 'string' && Boolean(note.trim()))
    .slice(0, closureNoteLimit).map(note => note.slice(0, closureNoteLength)) : []
}

export async function loadClosureNotes(actorId: string, serviceId: string): Promise<string[]> {
  const storageKey = closureNotesKey(actorId, serviceId)
  try {
    const pending = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as { notes?: unknown } | null
    if (Array.isArray(pending?.notes)) return normalizeClosureNotes(pending.notes)
  } catch { /* IndexedDB remains available when localStorage is disabled. */ }
  return normalizeClosureNotes(await (await database()).get('drafts', storageKey))
}

export async function saveClosureNotes(actorId: string, serviceId: string, notes: string[], previousWrite: Promise<void>): Promise<void> {
  const storageKey = closureNotesKey(actorId, serviceId)
  const values = normalizeClosureNotes(notes)
  let pending: string | undefined
  try {
    const checkpoint = JSON.stringify({ id: crypto.randomUUID(), notes: values })
    localStorage.setItem(storageKey, checkpoint)
    pending = checkpoint
  } catch { /* The draft can still be saved in IndexedDB. */ }
  await previousWrite
  const db = await database()
  if (values.length) await db.put('drafts', values, storageKey)
  else await db.delete('drafts', storageKey)
  if (pending && localStorage.getItem(storageKey) === pending) localStorage.removeItem(storageKey)
}
