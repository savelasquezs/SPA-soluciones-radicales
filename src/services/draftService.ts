import type { ServiceEditorDraft } from '@/types/adminServices'
import { isServiceId, isZonedInstant } from '@/helpers/adminServices'

async function draftDatabase() {
  return (await import('@/services/offlineDatabase')).offlineDatabase
}

export interface AdminServiceDraft {
  schemaVersion: 1
  actorId: string
  context: string
  requestId: string
  draft: ServiceEditorDraft
  confirmed: boolean
  proposalVersion: number | null
  updatedAt: string
}
function key(actorId: string, context: string): string {
  const contextId = context.startsWith('primera-sede:') ? context.slice('primera-sede:'.length) : context
  const validContext = context.startsWith('agenda:')
    ? isZonedInstant(context.slice('agenda:'.length))
    : context === 'new' || isServiceId(contextId)
  if (!isServiceId(actorId) || !validContext) throw new Error('El contexto del borrador no es válido.')
  return `admin-service:${actorId}:${context}`
}
export async function loadAdminServiceDraft(actorId: string, context: string): Promise<AdminServiceDraft | null> {
  const value=await (await draftDatabase()).get('drafts',key(actorId,context)) as AdminServiceDraft | undefined
  if (!value || value.schemaVersion!==1 || value.actorId!==actorId || value.context!==context || !isServiceId(value.requestId) || !value.draft?.programacion || !Array.isArray(value.draft.productos)) return null
  return value
}
export async function saveAdminServiceDraft(draft: AdminServiceDraft): Promise<void> {
  const plain=JSON.parse(JSON.stringify(draft)) as AdminServiceDraft
  if (JSON.stringify(plain).length>150_000) throw new Error('El borrador supera el tamaño permitido.')
  await (await draftDatabase()).put('drafts',plain,key(plain.actorId,plain.context))
}
export async function clearAdminServiceDraft(actorId: string, context: string): Promise<void> { await (await draftDatabase()).delete('drafts',key(actorId,context)) }

export type ClientSetupCheckpoint =
  | { step: 'sede'; siteId?: undefined; manejaVehiculos?: boolean }
  | { step: 'servicio'; siteId?: undefined }
  | { step: 'areas' | 'vehiculos' | 'servicio'; siteId: string }

const clientSetupKey = (actorId: string, clientId: string) => `client-setup:${actorId}:${clientId}`

export async function loadClientSetup(actorId: string, clientId: string): Promise<ClientSetupCheckpoint | null> {
  return (await (await draftDatabase()).get('drafts', clientSetupKey(actorId, clientId)) as ClientSetupCheckpoint | undefined) ?? null
}

export async function saveClientSetup(actorId: string, clientId: string, state: ClientSetupCheckpoint | null): Promise<void> {
  const database = await draftDatabase()
  const key = clientSetupKey(actorId, clientId)
  if (state) await database.put('drafts', state, key)
  else await database.delete('drafts', key)
}
