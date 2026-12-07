import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { isExactAreaPermutation, sortTechnicianServices, technicianAreaResolved, technicianDevicePhotoRequired } from '@/helpers/technicianServices'
import { vehicleChecklistResolved } from '@/helpers/technicianVehicles'
import { useAuthStore } from '@/stores/auth'
import { claimTechnicianService, createTechnicianVehicle, saveTechnicianVehicleSelection, createTechnicianSiteArea, createTechnicianDevice, createTechnicianFinding, fetchTechnicianPackage, fetchTechnicianServices, finalizeTechnicianService, saveTechnicianAreaAccess, saveTechnicianAreaOrder, saveTechnicianCriterionEvaluation, saveTechnicianDeviceReview, saveTechnicianFindingStatus, startTechnicianService } from '@/services/servicesService'
import { ApiClientError } from '@/services/apiService'
import { getTechnicianDeviceId, restoreTechnicianDeviceIdFromCaches, listTechnicianPackageCaches, loadTechnicianPackageCache, saveTechnicianPackageCache } from '@/services/technicianPackageService'
import { deleteTechnicianMutation, listTechnicianMutations, replaceTechnicianMutation, saveTechnicianMutation } from '@/services/technicianMutationService'
import { deleteTechnicianMedia, loadTechnicianMedia, saveTechnicianMedia } from '@/services/technicianMediaService'
import { deleteTechnicianAreaPhoto, deleteTechnicianCriterionEvidence, deleteTechnicianDevicePhoto, deleteTechnicianFindingEvidence, uploadTechnicianAreaPhoto, uploadTechnicianCriterionEvidence, uploadTechnicianDevicePhoto, uploadTechnicianFindingEvidence, uploadTechnicianSignature } from '@/services/serviceMediaService'
import type { MipEvaluation, TechnicianAreaAccessMutation, TechnicianAreaAccessState, TechnicianAreaOrderConflict, TechnicianAreaOrderMutation, TechnicianAreaOrderResult, TechnicianSiteAreaCreationInput, TechnicianSiteAreaCreationMutation, TechnicianArea, TechnicianCriterion, TechnicianCriterionEvaluationMutation, TechnicianDevice, TechnicianDeviceCreationInput, TechnicianDeviceCreationMutation, TechnicianDeviceReview, TechnicianDeviceReviewInput, TechnicianDeviceReviewMutation, TechnicianExecutionSession, TechnicianFinding, TechnicianFindingCreateInput, TechnicianFindingCreateMutation, TechnicianFindingStatusInput, TechnicianFindingStatusMutation, TechnicianMutation, TechnicianPackageCache, TechnicianPendingOperation, TechnicianServiceFinalizeMutation, TechnicianVehicleSelectionMutation, TechnicianServicePackage, TechnicianServiceSummary } from '@/types/technicianServices'

function onlineNow(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine
}

export const useTechnicianServicesStore = defineStore('technician-services', () => {
  const auth = useAuthStore()
  const records = ref<TechnicianServiceSummary[]>([])
  const caches = ref<Record<string, TechnicianPackageCache>>({})
  const loading = ref(false)
  const refreshing = ref(false)
  const listError = ref('')
  const usingCachedServices = ref(false)
  const currentServiceId = ref('')
  const packageLoading = ref(false)
  const packageError = ref('')
  const currentFromCache = ref(false)
  const action = ref<'START' | 'CLAIM' | null>(null)
  const mutations = ref<Record<string, TechnicianMutation[]>>({})
  const syncing = ref(false)
  let loadedActorId = ''
  let listRequest = 0
  let packageRequest = 0
  const localWrites = new Map<string, Promise<unknown>>()

  async function writeLocally<T>(serviceId: string, write: () => Promise<T>): Promise<T> {
    const task = (localWrites.get(serviceId) ?? Promise.resolve()).catch(() => {}).then(write)
    localWrites.set(serviceId, task)
    try { return await task }
    finally { if (localWrites.get(serviceId) === task) localWrites.delete(serviceId) }
  }

  const currentCache = computed(() => caches.value[currentServiceId.value] ?? null)
  const currentPackage = computed(() => currentCache.value?.package ?? null)
  const currentMutations = computed(() => mutations.value[currentServiceId.value] ?? [])
  const currentConflict = computed<TechnicianAreaOrderMutation | null>(() => currentMutations.value.find((item): item is TechnicianAreaOrderMutation => item.kind === 'AREA_ORDER' && item.status === 'CONFLICT') ?? null)
  const pendingSyncCount = computed(() => currentMutations.value.filter(item => item.status !== 'CONFLICT').length)

  function actorId(): string {
    const id = auth.profile?.id
    if (!id) throw new Error('No fue posible identificar al Técnico activo.')
    return id
  }

  function resetActorScope(actor: string): void {
    if (!loadedActorId || loadedActorId === actor) return
    records.value = []
    caches.value = {}
    currentServiceId.value = ''
    packageError.value = ''
    currentFromCache.value = false
    mutations.value = {}
  }

  async function hydrateCaches(force = false): Promise<void> {
    const actor = actorId()
    resetActorScope(actor)
    if (!force && loadedActorId === actor) return
    const [found, pending] = await Promise.all([listTechnicianPackageCaches(actor), listTechnicianMutations(actor)])
    restoreTechnicianDeviceIdFromCaches(found)
    caches.value = Object.fromEntries(found.map(item => [item.serviceId, item]))
    const grouped: Record<string, TechnicianMutation[]> = {}
    for (const item of pending) (grouped[item.serviceId] ??= []).push(item)
    mutations.value = grouped
    loadedActorId = actor
  }

  async function reloadMutations(serviceId: string): Promise<TechnicianMutation[]> {
    const found = await listTechnicianMutations(actorId(), serviceId)
    mutations.value = { ...mutations.value, [serviceId]: found }
    return found
  }

  function cachedRecords(): TechnicianServiceSummary[] {
    return sortTechnicianServices(Object.values(caches.value).map(item => item.package.service))
  }

  async function loadServices(): Promise<void> {
    const request = ++listRequest
    resetActorScope(actorId())
    loading.value = records.value.length === 0
    refreshing.value = records.value.length > 0
    listError.value = ''
    try {
      await hydrateCaches()
      if (!onlineNow()) {
        records.value = cachedRecords()
        usingCachedServices.value = true
        return
      }
      const loaded = await fetchTechnicianServices()
      if (request !== listRequest) return
      records.value = sortTechnicianServices(loaded)
      usingCachedServices.value = false
    } catch (failure) {
      if (request !== listRequest) return
      const cached = cachedRecords()
      if (cached.length) {
        records.value = cached
        usingCachedServices.value = true
        listError.value = 'No fue posible actualizar. Se muestran los servicios guardados en este celular.'
      } else {
        listError.value = failure instanceof Error ? failure.message : 'No fue posible cargar tus servicios.'
      }
    } finally {
      if (request === listRequest) {
        loading.value = false
        refreshing.value = false
      }
    }
  }

  async function persistPackage(value: TechnicianServicePackage, patch: Partial<Pick<TechnicianPackageCache, 'lock' | 'pendingOperation'>> = {}): Promise<TechnicianPackageCache> {
    const actor = actorId()
    const previous = caches.value[value.service.id]
    const next: TechnicianPackageCache = {
      schemaVersion: 1,
      actorId: actor,
      serviceId: value.service.id,
      deviceId: previous?.lock?.deviceId ?? previous?.deviceId ?? getTechnicianDeviceId(),
      savedAt: new Date().toISOString(),
      package: {
        ...value,
        // Keep any unconfirmed selection when refreshing the package online.
        vehicleDraftIds: value.vehicleDraftIds ?? previous?.package.vehicleDraftIds,
      },
      lock: patch.lock === undefined ? previous?.lock ?? null : patch.lock,
      pendingOperation: patch.pendingOperation === undefined ? previous?.pendingOperation ?? null : patch.pendingOperation,
    }
    await saveTechnicianPackageCache(next)
    caches.value = { ...caches.value, [next.serviceId]: next }
    return next
  }

  async function saveVehicleDraft(serviceId: string, ids: string[], confirmed = false): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de registrar vehículos.')
    await persistPackage({
      ...cache.package, vehicleDraftIds: [...ids],
      attendedVehicleIds: confirmed ? [...ids] : cache.package.attendedVehicleIds,
    })
  }

  async function applyVehicleDraft(serviceId: string, ids: string[]): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache?.lock || cache.package.service.estado !== 'EN_PROCESO' || !cache.package.vehiclesEnabled)
      throw new Error('Este celular no puede modificar los vehículos del servicio.')
    const previous = new Set(cache.package.attendedVehicleIds ?? [])
    const available = new Set(cache.package.vehicles.filter(vehicle => vehicle.activo || previous.has(vehicle.id))
      .map(vehicle => vehicle.id))
    if (!ids.every(id => available.has(id))) throw new Error('La selección contiene vehículos no disponibles.')
    await saveVehicleDraft(serviceId, [...new Set(ids)])
  }

  async function applyVehicleCreation(serviceId: string, placa: string): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache?.lock || !cache.package.vehiclesEnabled || cache.package.service.estado !== 'EN_PROCESO')
      throw new Error('Este servicio no permite agregar vehículos.')
    const plate = placa.trim().toUpperCase()
    if (!/^[A-Z0-9-]{3,12}$/.test(plate)) throw new Error('Ingresa una placa válida (3 a 12 caracteres).')
    if (cache.package.vehicles.some(vehicle => vehicle.placa === plate))
      throw new Error('La placa ya existe. Búscala en el listado y selecciónala.')
    const existing = await reloadMutations(serviceId)
    if (existing.some(item => item.kind === 'SERVICE_FINALIZE'))
      throw new Error('El cierre ya está preparado. No es posible modificar vehículos.')
    const vehicleId = crypto.randomUUID()
    const now = new Date().toISOString()
    await saveTechnicianMutation({
      schemaVersion: 1, kind: 'VEHICLE_CREATE', requestId: crypto.randomUUID(), actorId: actorId(), serviceId,
      deviceId: cache.deviceId, lockToken: cache.lock.token, status: 'PENDING',
      createdAt: now, updatedAt: now, error: null, vehicleId, placa: plate,
    })
    await persistPackage({
      ...cache.package, vehicles: [...cache.package.vehicles, { id: vehicleId, placa: plate, activo: true, creacionPendiente: true }],
      vehicleDraftIds: [...new Set([...(cache.package.vehicleDraftIds ?? cache.package.attendedVehicleIds ?? []), vehicleId])],
    })
    await reloadMutations(serviceId)
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function confirmVehicleSelection(serviceId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache?.lock || !cache.package.vehiclesEnabled || cache.package.service.estado !== 'EN_PROCESO')
      throw new Error('Este servicio no permite confirmar vehículos.')
    const ids = [...new Set(cache.package.vehicleDraftIds ?? cache.package.attendedVehicleIds ?? [])].sort()
    if (!ids.every(id => cache.package.vehicles.some(vehicle => vehicle.id === id
      && (vehicle.activo || cache.package.attendedVehicleIds?.includes(vehicle.id)))))
      throw new Error('Actualiza la selección: hay placas no disponibles.')
    const existing = await reloadMutations(serviceId)
    if (existing.some(item => item.kind === 'SERVICE_FINALIZE'))
      throw new Error('El cierre ya está preparado. No es posible modificar vehículos.')
    // A new confirmation always gets its own idempotency key.
    for (const op of existing) {
      if (op.kind === 'VEHICLE_SELECTION' && op.status !== 'SENDING') await deleteTechnicianMutation(op)
    }
    const now = new Date().toISOString()
    await saveTechnicianMutation({
      schemaVersion: 1, kind: 'VEHICLE_SELECTION', requestId: crypto.randomUUID(), actorId: actorId(), serviceId,
      deviceId: cache.deviceId, lockToken: cache.lock.token, status: 'PENDING',
      createdAt: now, updatedAt: now, error: null, selectedIds: ids,
    })
    await saveVehicleDraft(serviceId, ids, true)
    await reloadMutations(serviceId)
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function retryVehicleMutations(serviceId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const pending = await reloadMutations(serviceId)
    const now = new Date().toISOString()
    for (const item of pending) {
      if ((item.kind === 'VEHICLE_CREATE' || item.kind === 'VEHICLE_SELECTION')
        && item.status === 'CONFLICT') {
        await saveTechnicianMutation({ ...item, status: 'PENDING', error: null, updatedAt: now })
      }
    }
    await reloadMutations(serviceId)
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function discardFailedVehicle(serviceId: string, vehicleId: string): Promise<{ closureCancelled: boolean }> {
    const cache = caches.value[serviceId]
    if (!cache?.lock || cache.package.service.estado !== 'EN_PROCESO')
      throw new Error('Este celular no puede descartar la placa.')
    const pending = await reloadMutations(serviceId)
    const creation = pending.find(item => item.kind === 'VEHICLE_CREATE'
      && item.vehicleId === vehicleId && item.status === 'CONFLICT')
    if (!creation) throw new Error('Esta placa no está pendiente de corrección.')
    if (pending.some(item => item.kind === 'VEHICLE_SELECTION' && item.status === 'SENDING'
      && item.selectedIds.includes(vehicleId))) throw new Error('Se está sincronizando la selección.')
    const closure = pending.find(item => item.kind === 'SERVICE_FINALIZE')
    if (closure) {
      // Undo only an unsent local intention. A sent/unknown request must never be discarded.
      if (closure.status !== 'PENDING') throw new Error(
        'El cierre ya comenzó a sincronizarse. Revisa su estado antes de cambiar vehículos.')
      await deleteTechnicianMutation(closure)
    }
    await deleteTechnicianMutation(creation)
    for (const item of pending.filter(item => item.kind === 'VEHICLE_SELECTION' && item.selectedIds.includes(vehicleId))) {
      await deleteTechnicianMutation(item)
    }
    const remaining = (cache.package.vehicleDraftIds ?? cache.package.attendedVehicleIds ?? [])
      .filter(id => id !== vehicleId)
    await persistPackage({ ...cache.package,
      vehicles: cache.package.vehicles.filter(vehicle => vehicle.id !== vehicleId),
      vehicleDraftIds: remaining,
      attendedVehicleIds: null,
    })
    await reloadMutations(serviceId)
    return { closureCancelled: Boolean(closure) }
  }

  async function persistLocalSignature(serviceId: string, role: 'TECHNICIAN' | 'CLIENT', mediaId: string): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de firmar.')
    const current = cache.package.signatures ?? { technicianStoragePath: null, technicianUserId: null, clientStoragePath: null, clientName: null, clientSignedAt: null }
    const signatures = role === 'TECHNICIAN'
      ? { ...current, technicianLocalId: mediaId }
      : { ...current, clientLocalId: mediaId }
    await persistPackage({ ...cache.package, signatures })
  }

  async function prepare(serviceId: string): Promise<TechnicianServicePackage> {
    if (!onlineNow()) throw new Error('Conéctate a internet para preparar el servicio.')
    currentServiceId.value = serviceId
    const value = await fetchTechnicianPackage(serviceId)
    await persistPackage(value)
    return value
  }

  async function persistSiteAreaCreation(serviceId: string, definitive: TechnicianArea): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de registrar Áreas.')
    const local = cache.package.areas.find(item => item.id === definitive.id)
    // Keep any locally entered evaluations and the technician's pending route
    // arrangement while replacing the provisional Area with the server snapshot.
    const pendingOrder = (mutations.value[serviceId] ?? []).some(item => item.kind === 'AREA_ORDER')
    const criteria = definitive.criterios.map(criterion => {
      const pending = local?.criterios.find(item => item.id === criterion.id)
      return pending ? { ...criterion, evaluacion: pending.evaluacion,
        observacion: pending.observacion, evidenciasStoragePaths: pending.evidenciasStoragePaths,
        evidenciasLocalIds: pending.evidenciasLocalIds } : criterion
    })
    const saved = { ...definitive, criterios: criteria,
      posicionRecorrido: local && pendingOrder ? local.posicionRecorrido : definitive.posicionRecorrido,
      creacionPendiente: false }
    const areas = local
      ? cache.package.areas.map(item => item.id === saved.id ? saved : item)
      : [...cache.package.areas, saved]
    await persistPackage({ ...cache.package, areas })
  }

  async function persistAreaOrder(serviceId: string, areaIds: string[], result?: TechnicianAreaOrderResult): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de modificar el recorrido.')
    const currentIds = cache.package.areas.map(area => area.id)
    if (!isExactAreaPermutation(currentIds, areaIds)) throw new Error('El recorrido debe conservar todas las Áreas.')
    const definitive = new Map(result?.areas.map(area => [area.id, area]))
    const byId = new Map(cache.package.areas.map(area => [area.id, area]))
    const areas = areaIds.map((id, position) => {
      const area = byId.get(id)!
      const saved = definitive.get(id)
      return { ...area, posicionRecorrido: position, version: saved?.version ?? area.version }
    })
    await persistPackage({ ...cache.package, areas })
  }

  async function persistCriterionEvaluation(serviceId: string, areaId: string, criterion: TechnicianCriterion, finding?: TechnicianFinding): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de evaluar sus criterios.')
    let found = false
    const areas = cache.package.areas.map(area => {
      if (area.id !== areaId) return area
      const criterios = area.criterios.map(current => {
        if (current.id !== criterion.id) return current
        found = true
        return criterion
      })
      return { ...area, criterios, hallazgos: finding ? [...area.hallazgos.filter(item => item.id !== finding.id), finding] : area.hallazgos }
    })
    if (!found) throw new Error('El criterio no pertenece al Área seleccionada.')
    await persistPackage({ ...cache.package, areas })
  }

  async function persistAreaAccess(serviceId: string, state: TechnicianAreaAccessState, localPhotoIds: string[] = []): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de registrar la excepción de acceso.')
    let found = false
    const areas = cache.package.areas.map(area => {
      if (area.id !== state.id) return area
      found = true
      return { ...area, ...state, sinAccesoFotoLocalId: localPhotoIds[0] ?? null,
        sinAccesoEvidenciasLocalIds: localPhotoIds }
    })
    if (!found) throw new Error('El Área no pertenece al servicio preparado.')
    await persistPackage({ ...cache.package, areas })
  }

  async function persistDeviceReview(serviceId: string, areaId: string, serviceDeviceId: string, review: TechnicianDeviceReview): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de revisar sus puestos de monitoreo.')
    let found = false
    const areas = cache.package.areas.map(area => {
      if (area.id !== areaId) return area
      const dispositivos = area.dispositivos.map(device => {
        if (device.id !== serviceDeviceId) return device
        found = true
        return { ...device, revisado: true, revision: review }
      })
      return { ...area, dispositivos }
    })
    if (!found) throw new Error('El puesto de monitoreo no pertenece al Área seleccionada.')
    await persistPackage({ ...cache.package, areas })
  }

  async function persistDeviceCreation(serviceId: string, areaId: string, device: TechnicianDevice): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de agregar puestos de monitoreo.')
    let found = false
    const areas = cache.package.areas.map(area => {
      if (area.id !== areaId) return area
      found = true
      const current = area.dispositivos.find(item => item.id === device.id)
      const dispositivos = current
        ? area.dispositivos.map(item => item.id === device.id ? device : item)
        : [...area.dispositivos, device].sort((left, right) => left.numero.localeCompare(right.numero, 'es', { sensitivity: 'base', numeric: true }))
      return { ...area, dispositivos }
    })
    if (!found) throw new Error('El Área no pertenece al servicio preparado.')
    await persistPackage({ ...cache.package, areas })
  }

  async function removeLocalDevice(serviceId: string, areaId: string, serviceDeviceId: string): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) return
    const areas = cache.package.areas.map(area => area.id === areaId
      ? { ...area, dispositivos: area.dispositivos.filter(device => device.id !== serviceDeviceId) }
      : area)
    await persistPackage({ ...cache.package, areas })
  }

  async function persistFinding(serviceId: string, areaId: string, finding: TechnicianFinding): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) throw new Error('Prepara el servicio antes de registrar Hallazgos.')
    let found = false
    const areas = cache.package.areas.map(area => {
      if (area.id !== areaId) return area
      found = true
      const currentFindings = area.hallazgos ?? []
      const existing = currentFindings.find(item => item.id === finding.id)
      const hallazgos = existing
        ? currentFindings.map(item => item.id === finding.id ? finding : item)
        : [...currentFindings, finding]
      return { ...area, hallazgos }
    })
    if (!found) throw new Error('El Área no pertenece al servicio preparado.')
    await persistPackage({ ...cache.package, areas })
  }

  async function removeLocalFinding(serviceId: string, areaId: string, findingId: string): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache) return
    const areas = cache.package.areas.map(area => area.id === areaId
      ? { ...area, hallazgos: (area.hallazgos ?? []).filter(finding => finding.id !== findingId) }
      : area)
    await persistPackage({ ...cache.package, areas })
  }

  async function persistLocalMutation(operation: TechnicianMutation, previous: TechnicianMutation | undefined, mediaIds: string[], update: () => Promise<void>): Promise<void> {
    try {
      await saveTechnicianMutation(operation)
      await reloadMutations(operation.serviceId)
      await update()
    } catch (failure) {
      try {
        if (previous) await saveTechnicianMutation(previous)
        else await deleteTechnicianMutation(operation)
      } catch { throw failure }
      for (const mediaId of mediaIds) await deleteTechnicianMedia(operation.actorId, mediaId)
      await reloadMutations(operation.serviceId)
      throw failure
    }
  }

  function reviewFromMutation(device: TechnicianDevice, mutation: TechnicianDeviceReviewMutation, base?: TechnicianDeviceReview): TechnicianDeviceReview {
    const pestNames = new Map(device.plagas.map(pest => [pest.codigo, pest.nombre]))
    return {
      id: mutation.reviewId,
      estadoObservado: mutation.estadoObservado,
      capturas: mutation.capturas.map(capture => ({ ...capture, plagaNombreSnapshot: pestNames.get(capture.plagaCodigo) ?? capture.plagaCodigo })),
      consumo: mutation.consumo,
      productoQuimico: mutation.productoQuimico,
      antidoto: mutation.antidoto,
      observaciones: mutation.observaciones,
      fotoStoragePath: mutation.photoStoragePath ?? base?.fotoStoragePath ?? null,
      fotoLocalId: mutation.photoMediaId,
      version: base?.version ?? mutation.version,
    }
  }

  function conflictDetails(failure: ApiClientError): TechnicianAreaOrderConflict | null {
    const remote = failure.details?.remote
    if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return null
    const record = remote as Partial<TechnicianAreaOrderConflict>
    if (!Array.isArray(record.areaIds) || !Array.isArray(record.versions)) return null
    return { areaIds: record.areaIds, versions: record.versions }
  }

  function criterionConflictDetails(failure: ApiClientError): TechnicianCriterion | null {
    const remote = failure.details?.remote
    if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return null
    const record = remote as Partial<TechnicianCriterion>
    if (!record.id || !record.criterioId || !Number.isSafeInteger(record.version) || !Array.isArray(record.evidenciasStoragePaths)) return null
    return record as TechnicianCriterion
  }

  function areaAccessConflictDetails(failure: ApiClientError): TechnicianAreaAccessState | null {
    const remote = failure.details?.remote
    if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return null
    const record = remote as Partial<TechnicianAreaAccessState>
    if (!record.id || typeof record.sinAcceso !== 'boolean' || !Number.isSafeInteger(record.version)) return null
    return record as TechnicianAreaAccessState
  }

  function deviceReviewConflictDetails(failure: ApiClientError): TechnicianDeviceReview | null {
    const remote = failure.details?.remote
    if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return null
    const record = remote as Partial<TechnicianDeviceReview>
    if (!record.id || !['ACTIVO', 'DANADO', 'FUERA_DE_USO'].includes(record.estadoObservado ?? '')
      || !Array.isArray(record.capturas) || !Number.isSafeInteger(record.version)) return null
    return record as TechnicianDeviceReview
  }

  function findingConflictDetails(failure: ApiClientError): TechnicianFinding | null {
    const remote = failure.details?.remote
    if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return null
    const record = remote as Partial<TechnicianFinding>
    if (!record.id || !['ABIERTO', 'EN_PROCESO', 'CERRADO'].includes(record.estado ?? '')
      || !Array.isArray(record.evidenciasAperturaStoragePaths) || !Array.isArray(record.evidenciasCierreStoragePaths)
      || !Number.isSafeInteger(record.version)) return null
    return record as TechnicianFinding
  }

  async function uploadFindingMutationEvidences<T extends TechnicianFindingCreateMutation | TechnicianFindingStatusMutation>(
    operation: T,
    phase: 'OPENING' | 'CLOSURE' | 'FOLLOWUP',
  ): Promise<T> {
    let current = operation
    for (const evidence of current.evidences) {
      if (evidence.storagePath) continue
      if (evidence.criterionId) throw new Error('Primero sincroniza las fotografías del criterio relacionado.')
      const media = await loadTechnicianMedia(current.actorId, evidence.mediaId)
      if (!media) throw new Error('Una evidencia local del Hallazgo no está disponible.')
      const storagePath = await uploadTechnicianFindingEvidence(current.serviceId, current.areaId, current.findingId,
        phase, current.deviceId, current.lockToken, media.file)
      current = { ...current,
        evidences: current.evidences.map(item => item.mediaId === evidence.mediaId ? { ...item, storagePath } : item),
        updatedAt: new Date().toISOString() } as T
      await saveTechnicianMutation(current)
      await reloadMutations(current.serviceId)
    }
    return current
  }

  async function uploadCriterionMutationEvidences(operation: TechnicianCriterionEvaluationMutation): Promise<TechnicianCriterionEvaluationMutation> {
    let current = operation
    for (const evidence of current.evidences) {
      if (evidence.storagePath) continue
      const media = await loadTechnicianMedia(current.actorId, evidence.mediaId)
      if (!media) throw new Error('Una evidencia local del criterio no está disponible.')
      const storagePath = await uploadTechnicianCriterionEvidence(current.serviceId, current.criterionId,
        current.deviceId, current.lockToken, media.file)
      current = { ...current,
        evidences: current.evidences.map(item => item.mediaId === evidence.mediaId ? { ...item, storagePath } : item),
        updatedAt: new Date().toISOString() }
      await saveTechnicianMutation(current)
      await reloadMutations(current.serviceId)
    }
    return current
  }

  async function syncPending(serviceId: string): Promise<'synced' | 'pending' | 'conflict'> {
    if (!onlineNow()) return 'pending'
    if (syncing.value) return currentMutations.value.some(item => item.status === 'CONFLICT') ? 'conflict' : 'pending'
    syncing.value = true
    try {
      while (true) {
        const pending = await reloadMutations(serviceId)
        if (pending.some(item => item.status === 'CONFLICT')) return 'conflict'
        // The closure must run after every field edit, even when a conflict is resolved
        // and its replacement mutation was created after the original closure intention.
        const operation = pending.find(item => item.kind === 'VEHICLE_CREATE')
          ?? pending.find(item => item.kind === 'AREA_CREATE')
          ?? pending.find(item => item.kind === 'CRITERION_EVALUATION' && pending.some(dependent =>
            (dependent.kind === 'FINDING_CREATE' || dependent.kind === 'FINDING_STATUS')
            && dependent.evidences.some(photo => photo.criterionId === item.criterionId)))
          ?? pending.find(item => item.kind !== 'SERVICE_FINALIZE' && item.kind !== 'VEHICLE_SELECTION')
          ?? pending.find(item => item.kind === 'VEHICLE_SELECTION') ?? pending[0]
        if (!operation) return 'synced'
        let sending = { ...operation, status: 'SENDING' as const, updatedAt: new Date().toISOString(), error: null } as TechnicianMutation
        await saveTechnicianMutation(sending)
        await reloadMutations(serviceId)
        try {
          if (sending.kind === 'VEHICLE_CREATE') {
            const provisionalId = sending.vehicleId
            const result = await createTechnicianVehicle(serviceId, sending.requestId, sending.deviceId,
              sending.lockToken, provisionalId, sending.placa)
            const remaining = await listTechnicianMutations(actorId(), serviceId)
            // A concurrent admin/technician may have registered the same plate during offline work.
            for (const queued of remaining.filter((item): item is TechnicianVehicleSelectionMutation => item.kind === 'VEHICLE_SELECTION')) {
              if (queued.selectedIds.includes(provisionalId)) {
                if (queued.status === 'SENDING') throw new Error('La selección está sincronizando. Intenta de nuevo.')
                const selectedIds = [...new Set(queued.selectedIds.map(id => id === provisionalId ? result.vehicle.id : id))].sort()
                await saveTechnicianMutation({ ...queued, selectedIds, updatedAt: new Date().toISOString() })
              }
            }
            await deleteTechnicianMutation(sending)
            const cached = caches.value[serviceId]
            if (cached) {
              const remap = (ids: string[] | null | undefined) =>
                ids?.map(id => id === provisionalId ? result.vehicle.id : id)
              await persistPackage({
                ...cached.package,
                vehicles: cached.package.vehicles.map(vehicle =>
                  vehicle.id === provisionalId ? result.vehicle : vehicle)
                  .filter((vehicle, index, vehicles) => vehicles.findIndex(item => item.id === vehicle.id) === index),
                vehicleDraftIds: remap(cached.package.vehicleDraftIds),
                attendedVehicleIds: remap(cached.package.attendedVehicleIds) ?? null,
              })
            }
          } else if (sending.kind === 'VEHICLE_SELECTION') {
            const result = await saveTechnicianVehicleSelection(serviceId, sending.requestId, sending.deviceId,
              sending.lockToken, sending.selectedIds)
            await deleteTechnicianMutation(sending)
            const remaining = await listTechnicianMutations(actorId(), serviceId)
            const futureSelections = remaining.filter((item): item is TechnicianVehicleSelectionMutation =>
              item.kind === 'VEHICLE_SELECTION')
            const newer = futureSelections[futureSelections.length - 1]
            const cached = caches.value[serviceId]
            if (cached) await persistPackage({ ...cached.package,
              attendedVehicleIds: newer?.selectedIds ?? result.attendedVehicleIds,
            })
          } else if (sending.kind === 'AREA_CREATE') {
            const result = await createTechnicianSiteArea(serviceId, sending.requestId, sending.deviceId,
              sending.lockToken, sending.areaId, sending.serviceAreaId,
              { nombre: sending.nombre, esExterna: sending.esExterna }, sending.criteria)
            await deleteTechnicianMutation(sending)
            await reloadMutations(serviceId)
            await persistSiteAreaCreation(serviceId, result.area)
          } else if (sending.kind === 'AREA_ORDER') {
            const result = await saveTechnicianAreaOrder(serviceId, sending.requestId, sending.deviceId, sending.lockToken, sending.areaIds, sending.versions)
            await deleteTechnicianMutation(sending)
            const remaining = await listTechnicianMutations(actorId(), serviceId)
            const definitiveVersions = result.areas.map(area => ({ id: area.id, version: area.version }))
            for (const queued of remaining.filter((item): item is TechnicianAreaOrderMutation => item.kind === 'AREA_ORDER' && item.status !== 'CONFLICT')) {
              await saveTechnicianMutation({ ...queued, versions: definitiveVersions, updatedAt: new Date().toISOString() })
            }
            for (const queued of remaining.filter((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS' && item.status !== 'CONFLICT')) {
              const saved = result.areas.find(area => area.id === queued.areaId)
              if (saved) await saveTechnicianMutation({ ...queued, version: saved.version, updatedAt: new Date().toISOString() })
            }
            const latest = [...remaining].reverse().find((item): item is TechnicianAreaOrderMutation => item.kind === 'AREA_ORDER' && item.status !== 'CONFLICT')
            await persistAreaOrder(serviceId, latest?.areaIds ?? result.areas.map(area => area.id), result)
          } else if (sending.kind === 'CRITERION_EVALUATION') {
            const criterionOperation = await uploadCriterionMutationEvidences(sending)
            sending = criterionOperation
            const criterionId = criterionOperation.criterionId
            const evidenceStoragePaths = [...criterionOperation.retainedEvidenceStoragePaths,
              ...criterionOperation.evidences.flatMap(evidence => evidence.storagePath ? [evidence.storagePath] : [])]
            const result = await saveTechnicianCriterionEvaluation(serviceId, criterionOperation.requestId, criterionOperation.deviceId,
              criterionOperation.lockToken, criterionId, criterionOperation.version, criterionOperation.evaluation,
              criterionOperation.observation, evidenceStoragePaths, ...(criterionOperation.trackFinding ? [true] as const : []))
            await writeLocally(serviceId, async () => {
              await resolveSharedCriterionEvidence(criterionOperation)
              const remaining = (await listTechnicianMutations(actorId(), serviceId)).filter(item => item.requestId !== criterionOperation.requestId)
              const sameCriterion = remaining.filter((item): item is TechnicianCriterionEvaluationMutation => item.kind === 'CRITERION_EVALUATION'
                && item.criterionId === criterionId && item.status !== 'CONFLICT')
              for (const queued of sameCriterion) {
                await saveTechnicianMutation({ ...queued, version: result.criterion.version, updatedAt: new Date().toISOString() })
              }
              const latest = sameCriterion[sameCriterion.length - 1]
              const criterion = latest
                ? { ...result.criterion, evaluacion: latest.evaluation, observacion: latest.observation || null,
                    evidenciasStoragePaths: latest.retainedEvidenceStoragePaths,
                    evidenciasLocalIds: latest.evidences.map(evidence => evidence.mediaId) }
                : result.criterion
              await persistCriterionEvaluation(serviceId, criterionOperation.areaId, criterion, result.finding)
              await deleteTechnicianMutation(criterionOperation)
              for (const evidence of criterionOperation.evidences) await deleteTechnicianMedia(criterionOperation.actorId, evidence.mediaId)
            })
          } else if (sending.kind === 'AREA_ACCESS') {
            const areaId = sending.areaId
            let areaOperation = sending
            const initialEvidences = areaOperation.evidences ?? (areaOperation.photoMediaId
              ? [{ mediaId: areaOperation.photoMediaId, storagePath: areaOperation.photoStoragePath }] : [])
            for (const evidence of initialEvidences) {
              if (!areaOperation.withoutAccess || evidence.storagePath) continue
              const media = await loadTechnicianMedia(areaOperation.actorId, evidence.mediaId)
              if (!media) throw new Error('Una fotografía local del Área no está disponible.')
              const path = await uploadTechnicianAreaPhoto(serviceId, areaId, areaOperation.deviceId, areaOperation.lockToken, media.file)
              areaOperation = { ...areaOperation, evidences: (areaOperation.evidences ?? initialEvidences)
                .map(item => item.mediaId === evidence.mediaId ? { ...item, storagePath: path } : item),
                photoStoragePath: areaOperation.photoStoragePath ?? path, updatedAt: new Date().toISOString() }
              sending = areaOperation
              await saveTechnicianMutation(areaOperation)
              await reloadMutations(serviceId)
            }
            const photos = areaOperation.withoutAccess ? [
              ...(areaOperation.retainedEvidenceStoragePaths ?? []),
              ...(areaOperation.evidences ?? initialEvidences).flatMap(evidence => evidence.storagePath ? [evidence.storagePath] : []),
            ] : []
            const paths = [...new Set(photos)]
            const result = await saveTechnicianAreaAccess(serviceId, areaId, areaOperation.requestId, areaOperation.deviceId, areaOperation.lockToken,
              areaOperation.version, areaOperation.withoutAccess, areaOperation.description, paths[0] ?? null, paths)
            await deleteTechnicianMutation(areaOperation)
            for (const evidence of areaOperation.evidences ?? initialEvidences) await deleteTechnicianMedia(areaOperation.actorId, evidence.mediaId)
            const remaining = await listTechnicianMutations(actorId(), serviceId)
            for (const queued of remaining.filter((item): item is TechnicianAreaOrderMutation => item.kind === 'AREA_ORDER' && item.status !== 'CONFLICT')) {
              await saveTechnicianMutation({ ...queued,
                versions: queued.versions.map(value => value.id === areaId ? { ...value, version: result.area.version } : value),
                updatedAt: new Date().toISOString() })
            }
            for (const queued of remaining.filter((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS'
              && item.areaId === areaId && item.status !== 'CONFLICT')) {
              await saveTechnicianMutation({ ...queued, version: result.area.version, updatedAt: new Date().toISOString() })
            }
            const latest = [...remaining].reverse().find((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS'
              && item.areaId === areaId && item.status !== 'CONFLICT')
            await persistAreaAccess(serviceId, latest
              ? { ...result.area, sinAcceso: latest.withoutAccess, sinAccesoDescripcion: latest.withoutAccess ? latest.description : null,
                  sinAccesoFotoStoragePath: latest.withoutAccess ? latest.photoStoragePath : null,
                  sinAccesoEvidenciasStoragePaths: latest.withoutAccess ? latest.retainedEvidenceStoragePaths ?? [] : [] }
              : result.area, latest?.evidences?.map(evidence => evidence.mediaId) ?? [])
          } else if (sending.kind === 'DEVICE_CREATE') {
            const result = await createTechnicianDevice(serviceId, sending.areaId, sending.requestId, sending.deviceId, sending.lockToken,
              sending.permanentDeviceId, sending.serviceDeviceId,
              { numero: sending.numero, tipoCodigo: sending.tipoCodigo, ubicacion: sending.ubicacion })
            await deleteTechnicianMutation(sending)
            await persistDeviceCreation(serviceId, sending.areaId, { ...result.device, creacionPendiente: false })
          } else if (sending.kind === 'FINDING_CREATE') {
            const findingOperation = await uploadFindingMutationEvidences(sending, 'OPENING')
            sending = findingOperation
            const result = await createTechnicianFinding(serviceId, findingOperation.areaId, findingOperation.requestId,
              findingOperation.deviceId, findingOperation.lockToken, findingOperation.findingId,
              { descripcion: findingOperation.descripcion, recomendacionAccion: findingOperation.recomendacionAccion, criterionId: findingOperation.criterionId },
              [...new Set([...(findingOperation.sharedEvidenceStoragePaths ?? []), ...findingOperation.evidences.flatMap(evidence => evidence.storagePath ? [evidence.storagePath] : [])])])
            await persistFinding(serviceId, findingOperation.areaId, result.finding)
            await deleteTechnicianMutation(findingOperation)
            for (const evidence of findingOperation.evidences.filter(photo => !photo.criterionId)) await deleteTechnicianMedia(findingOperation.actorId, evidence.mediaId)
          } else if (sending.kind === 'FINDING_STATUS') {
            const findingOperation = await uploadFindingMutationEvidences(sending, 'FOLLOWUP')
            sending = findingOperation
            const result = await saveTechnicianFindingStatus(serviceId, findingOperation.areaId, findingOperation.findingId,
              findingOperation.requestId, findingOperation.deviceId, findingOperation.lockToken, findingOperation.version,
              { estado: findingOperation.estado, observacionCierre: findingOperation.observacionCierre, criterionId: findingOperation.criterionId,
                ...(findingOperation.confirmResolved ? { confirmResolved: true } : {}) },
              [...new Set([...(findingOperation.sharedEvidenceStoragePaths ?? []), ...findingOperation.evidences.flatMap(evidence => evidence.storagePath ? [evidence.storagePath] : [])])])
            await persistFinding(serviceId, findingOperation.areaId, result.finding)
            await deleteTechnicianMutation(findingOperation)
            for (const evidence of findingOperation.evidences.filter(photo => !photo.criterionId)) await deleteTechnicianMedia(findingOperation.actorId, evidence.mediaId)
          } else if (sending.kind === 'SERVICE_FINALIZE') {
            let finalization = sending
            if (!finalization.technicianStoragePath) {
              const media = await loadTechnicianMedia(finalization.actorId, finalization.technicianMediaId)
              if (!media) throw new Error('La firma local del Técnico no está disponible.')
              finalization = { ...finalization, technicianStoragePath: await uploadTechnicianSignature(serviceId, 'TECHNICIAN',
                finalization.deviceId, finalization.lockToken, media.file), updatedAt: new Date().toISOString() }
              sending = finalization
              await saveTechnicianMutation(finalization)
              await reloadMutations(serviceId)
            }
            if (!finalization.clientStoragePath) {
              const media = await loadTechnicianMedia(finalization.actorId, finalization.clientMediaId)
              if (!media) throw new Error('La firma local del cliente no está disponible.')
              finalization = { ...finalization, clientStoragePath: await uploadTechnicianSignature(serviceId, 'CLIENT',
                finalization.deviceId, finalization.lockToken, media.file), updatedAt: new Date().toISOString() }
              sending = finalization
              await saveTechnicianMutation(finalization)
              await reloadMutations(serviceId)
            }
            const technicianStoragePath = finalization.technicianStoragePath
            const clientStoragePath = finalization.clientStoragePath
            if (!technicianStoragePath || !clientStoragePath) throw new Error('Las firmas no están listas para sincronizar.')
            const result = await finalizeTechnicianService(serviceId, finalization.requestId, finalization.deviceId,
              finalization.lockToken, technicianStoragePath, clientStoragePath, finalization.clientName)
            await deleteTechnicianMutation(finalization)
            await Promise.all([
              deleteTechnicianMedia(finalization.actorId, finalization.technicianMediaId),
              deleteTechnicianMedia(finalization.actorId, finalization.clientMediaId),
            ])
            await persistPackage(result.package, { lock: null })
            records.value = sortTechnicianServices(records.value.map(record => record.id === serviceId ? result.package.service : record))
          } else {
            let reviewOperation = sending as TechnicianDeviceReviewMutation
            const serviceDeviceId = reviewOperation.serviceDeviceId
            let photoStoragePath = reviewOperation.photoStoragePath
            if (reviewOperation.photoMediaId && !photoStoragePath) {
              const media = await loadTechnicianMedia(reviewOperation.actorId, reviewOperation.photoMediaId)
              if (!media) throw new Error('La fotografía local del puesto no está disponible.')
              photoStoragePath = await uploadTechnicianDevicePhoto(serviceId, serviceDeviceId, reviewOperation.deviceId, reviewOperation.lockToken, media.file)
              reviewOperation = { ...reviewOperation, photoStoragePath, updatedAt: new Date().toISOString() }
              sending = reviewOperation
              await saveTechnicianMutation(reviewOperation)
              await reloadMutations(serviceId)
            }
            const input: TechnicianDeviceReviewInput = {
              estadoObservado: reviewOperation.estadoObservado,
              capturas: reviewOperation.capturas,
              consumo: reviewOperation.consumo,
              productoQuimico: reviewOperation.productoQuimico,
              antidoto: reviewOperation.antidoto,
              observaciones: reviewOperation.observaciones,
            }
            const result = await saveTechnicianDeviceReview(serviceId, serviceDeviceId, reviewOperation.requestId, reviewOperation.deviceId,
              reviewOperation.lockToken, reviewOperation.reviewId, reviewOperation.version, input, photoStoragePath)
            await deleteTechnicianMutation(reviewOperation)
            if (reviewOperation.photoMediaId) await deleteTechnicianMedia(reviewOperation.actorId, reviewOperation.photoMediaId)
            const remaining = await listTechnicianMutations(actorId(), serviceId)
            const sameDevice = remaining.filter((item): item is TechnicianDeviceReviewMutation => item.kind === 'DEVICE_REVIEW'
              && item.serviceDeviceId === serviceDeviceId && item.status !== 'CONFLICT')
            for (const queued of sameDevice) {
              await saveTechnicianMutation({ ...queued, version: result.review.version, updatedAt: new Date().toISOString() })
            }
            const latest = sameDevice[sameDevice.length - 1]
            const area = caches.value[serviceId]?.package.areas.find(item => item.id === reviewOperation.areaId)
            const device = area?.dispositivos.find(item => item.id === serviceDeviceId)
            const review = latest && device ? reviewFromMutation(device, latest, result.review) : result.review
            await persistDeviceReview(serviceId, reviewOperation.areaId, serviceDeviceId, review)
          }
        } catch (failure) {
          if (sending.kind === 'AREA_ACCESS' && failure instanceof ApiClientError && failure.code === 'PHOTO_NOT_FOUND'
            && sending.evidences?.length) {
            const missing = typeof failure.details?.storagePath === 'string' ? failure.details.storagePath : null
            const matching = sending.evidences.some(item => item.storagePath === missing && Boolean(item.mediaId))
            if (matching) {
              await saveTechnicianMutation({ ...sending, evidences: sending.evidences.map(item => item.storagePath === missing
                ? { ...item, storagePath: null } : item), photoStoragePath: null, status: 'PENDING', error: failure.message,
                updatedAt: new Date().toISOString() })
              await reloadMutations(serviceId)
              return 'pending'
            }
          }
          if ((sending.kind === 'AREA_ACCESS' || sending.kind === 'DEVICE_REVIEW') && failure instanceof ApiClientError
            && failure.code === 'PHOTO_NOT_FOUND' && sending.photoMediaId
            && (sending.kind === 'DEVICE_REVIEW' || !sending.evidences?.length)) {
            await saveTechnicianMutation({ ...sending, photoStoragePath: null, status: 'PENDING', error: failure.message, updatedAt: new Date().toISOString() })
            await reloadMutations(serviceId)
            return 'pending'
          }
          if (sending.kind === 'CRITERION_EVALUATION' && failure instanceof ApiClientError && failure.code === 'PHOTO_NOT_FOUND') {
            const missingPath = typeof failure.details?.storagePath === 'string' ? failure.details.storagePath : null
            await saveTechnicianMutation({ ...sending,
              evidences: sending.evidences.map(evidence => !missingPath || evidence.storagePath === missingPath
                ? { ...evidence, storagePath: null }
                : evidence), status: 'PENDING', error: failure.message, updatedAt: new Date().toISOString() })
            await reloadMutations(serviceId)
            return 'pending'
          }
          if ((sending.kind === 'FINDING_CREATE' || sending.kind === 'FINDING_STATUS') && failure instanceof ApiClientError
            && failure.code === 'PHOTO_NOT_FOUND') {
            const missingPath = typeof failure.details?.storagePath === 'string' ? failure.details.storagePath : null
            await saveTechnicianMutation({ ...sending,
              evidences: sending.evidences.map(evidence => !missingPath || evidence.storagePath === missingPath
                ? { ...evidence, storagePath: null }
                : evidence),
              status: 'PENDING', error: failure.message, updatedAt: new Date().toISOString() })
            await reloadMutations(serviceId)
            return 'pending'
          }
          if (sending.kind === 'SERVICE_FINALIZE' && failure instanceof ApiClientError && failure.code === 'SIGNATURE_NOT_FOUND') {
            await saveTechnicianMutation({ ...sending, technicianStoragePath: null, clientStoragePath: null,
              status: 'PENDING', error: failure.message, updatedAt: new Date().toISOString() })
            await reloadMutations(serviceId)
            return 'pending'
          }
          const retryable = !(failure instanceof ApiClientError) || failure.status === 0 || failure.status >= 500 || failure.status === 408 || failure.status === 429
          const error = failure instanceof Error ? failure.message : 'No fue posible sincronizar el cambio.'
          if (sending.kind === 'VEHICLE_CREATE' || sending.kind === 'VEHICLE_SELECTION') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT',
              error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'AREA_CREATE') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT',
              error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'AREA_ORDER') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT',
              conflict: failure instanceof ApiClientError ? conflictDetails(failure) : null, error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'CRITERION_EVALUATION') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT',
              conflict: failure instanceof ApiClientError ? criterionConflictDetails(failure) : null, error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'AREA_ACCESS') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT',
              conflict: failure instanceof ApiClientError ? areaAccessConflictDetails(failure) : null, error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'DEVICE_CREATE') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT', error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'FINDING_CREATE') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT', error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'FINDING_STATUS') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT',
              conflict: failure instanceof ApiClientError ? findingConflictDetails(failure) : null,
              error, updatedAt: new Date().toISOString() })
          } else if (sending.kind === 'SERVICE_FINALIZE') {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT', error, updatedAt: new Date().toISOString() })
          } else {
            await saveTechnicianMutation({ ...sending, status: retryable ? 'SENDING' : 'CONFLICT',
              conflict: failure instanceof ApiClientError ? deviceReviewConflictDetails(failure) : null, error, updatedAt: new Date().toISOString() })
          }
          await reloadMutations(serviceId)
          return retryable ? 'pending' : 'conflict'
        }
      }
    } finally {
      syncing.value = false
    }
  }

  async function applySiteAreaCreation(
    serviceId: string, input: TechnicianSiteAreaCreationInput,
  ): Promise<{ serviceAreaId: string; status: 'synced' | 'pending' | 'conflict' }> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock
      || cache.package.service.tipoServicio !== 'PRINCIPAL' || cache.package.service.tipoSede === 'RESIDENCIAL') {
      throw new Error('Solo puedes registrar Áreas durante un servicio Principal activo en este celular.')
    }
    const nombre = input.nombre.trim()
    if (!nombre || nombre.length > 150) throw new Error('Escribe un nombre de Área válido (máximo 150 caracteres).')
    if (cache.package.areas.some(area => area.nombre.trim().localeCompare(nombre, 'es', { sensitivity: 'base' }) === 0)) {
      throw new Error('Esta Área ya está en el recorrido. Selecciónala para continuar.')
    }
    if (cache.package.areas.length >= 500) throw new Error('Este servicio alcanzó el máximo de Áreas.')
    const catalog = cache.package.areaCriteriaCatalog
    if (!catalog?.length) throw new Error('Actualiza el servicio con conexión para obtener los criterios MIP antes de crear un Área.')
    const applicable = catalog.filter(criterion => !criterion.soloAreaExterna || input.esExterna)
    if (!applicable.length) throw new Error('No hay criterios MIP para esta Área.')
    const now = new Date().toISOString()
    const operation: TechnicianSiteAreaCreationMutation = {
      schemaVersion: 1,
      requestId: crypto.randomUUID(),
      actorId: actorId(),
      serviceId,
      deviceId: cache.deviceId,
      lockToken: cache.lock.token,
      kind: 'AREA_CREATE',
      areaId: crypto.randomUUID(),
      serviceAreaId: crypto.randomUUID(),
      nombre,
      esExterna: input.esExterna,
      criteria: applicable.map(item => ({ id: crypto.randomUUID(), criterioId: item.id })),
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
      error: null,
    }
    const nextInitial = Math.max(-1, ...cache.package.areas.map(item => item.posicionInicial)) + 1
    const nextPosition = Math.max(-1, ...cache.package.areas.map(item => item.posicionRecorrido)) + 1
    const area: TechnicianArea = {
      id: operation.serviceAreaId,
      areaId: operation.areaId,
      nombre, esExterna: operation.esExterna,
      posicionInicial: nextInitial,
      posicionRecorrido: nextPosition,
      creacionPendiente: true,
      sinAcceso: false,
      sinAccesoDescripcion: null,
      sinAccesoFotoStoragePath: null,
      sinAccesoEvidenciasStoragePaths: [],
      version: 1,
      criterios: applicable.map((item, index) => ({
        id: operation.criteria[index]!.id, criterioId: item.id, nombre: item.nombre,
        soloAreaExterna: item.soloAreaExterna, evaluacion: null, observacion: null,
        evidenciasStoragePaths: [], version: 1,
      })),
      dispositivos: [],
      hallazgos: [],
    }
    await saveTechnicianMutation(operation)
    await reloadMutations(serviceId)
    await persistPackage({ ...cache.package, areas: [...cache.package.areas, area] })
    return { serviceAreaId: operation.serviceAreaId, status: onlineNow() ? await syncPending(serviceId) : 'pending' }
  }

  async function discardSiteAreaCreationConflict(serviceId: string, serviceAreaId: string): Promise<void> {
    const pending = await reloadMutations(serviceId)
    const creation = pending.find((item): item is TechnicianSiteAreaCreationMutation =>
      item.kind === 'AREA_CREATE' && item.serviceAreaId === serviceAreaId && item.status === 'CONFLICT')
    if (!creation) throw new Error('No hay un Área nueva en conflicto para descartar.')
    const criterionIds = new Set(creation.criteria.map(item => item.id))
    for (const item of pending) {
      const related = item.kind === 'AREA_CREATE' ? item.serviceAreaId === serviceAreaId
        : item.kind === 'AREA_ORDER' ? item.areaIds.includes(serviceAreaId)
          : item.kind === 'CRITERION_EVALUATION' ? criterionIds.has(item.criterionId)
            : 'areaId' in item && item.areaId === serviceAreaId
      if (!related) continue
      await deleteTechnicianMutation(item)
      const photos = [
        ...('evidences' in item && Array.isArray(item.evidences) ? item.evidences.map(e => e.mediaId) : []),
        ...('photoMediaId' in item && item.photoMediaId ? [item.photoMediaId] : []),
      ]
      for (const mediaId of photos) await deleteTechnicianMedia(item.actorId, mediaId)
    }
    await reloadMutations(serviceId)
    const cache = caches.value[serviceId]
    if (cache) {
      const remaining = cache.package.areas.filter(item => item.id !== serviceAreaId)
        .sort((a, b) => a.posicionRecorrido - b.posicionRecorrido)
        .map((item, index) => ({ ...item, posicionRecorrido: index }))
      await persistPackage({ ...cache.package, areas: remaining })
    }
  }

  async function retrySiteAreaCreationConflict(serviceId: string, serviceAreaId: string, nombre: string):
    Promise<'synced' | 'pending' | 'conflict'> {
    const pending = await reloadMutations(serviceId)
    const creation = pending.find((item): item is TechnicianSiteAreaCreationMutation =>
      item.kind === 'AREA_CREATE' && item.serviceAreaId === serviceAreaId && item.status === 'CONFLICT')
    const cache = caches.value[serviceId]
    if (!creation || !cache?.lock) throw new Error('El Área ya no está disponible para corrección.')
    const normalized = nombre.trim()
    if (!normalized || normalized.length > 150) throw new Error('Escribe un nombre válido (máximo 150 caracteres).')
    if (cache.package.areas.some(area => area.id !== serviceAreaId &&
      area.nombre.trim().localeCompare(normalized, 'es', { sensitivity: 'base' }) === 0)) {
      throw new Error('Ya existe un Área con ese nombre en el recorrido.')
    }
    await deleteTechnicianMutation(creation)
    const now = new Date().toISOString()
    // Preserve the original order: queued criteria, monitoring points and
    // findings must never sync before the newly registered Sede Area.
    await saveTechnicianMutation({ ...creation, requestId: crypto.randomUUID(), nombre: normalized,
      status: 'PENDING', error: null, createdAt: creation.createdAt, updatedAt: now })
    await reloadMutations(serviceId)
    await persistPackage({ ...cache.package, areas: cache.package.areas.map(area => area.id !== serviceAreaId
      ? area : { ...area, nombre: normalized }) })
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function applyAreaOrder(serviceId: string, areaIds: string[]): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede editar el recorrido del servicio.')
    const currentIds = cache.package.areas.map(area => area.id)
    if (!isExactAreaPermutation(currentIds, areaIds)) throw new Error('El recorrido debe conservar todas las Áreas.')
    const existing = await reloadMutations(serviceId)
    if (existing.some(item => item.kind === 'AREA_ORDER' && item.status === 'CONFLICT')) return 'conflict'
    const reusable = [...existing].reverse().find((item): item is TechnicianAreaOrderMutation => item.kind === 'AREA_ORDER' && item.status === 'PENDING')
    const now = new Date().toISOString()
    const operation: TechnicianAreaOrderMutation = reusable
      ? { ...reusable, areaIds, updatedAt: now }
      : {
          schemaVersion: 1,
          requestId: crypto.randomUUID(),
          actorId: actorId(),
          serviceId,
          deviceId: cache.deviceId,
          lockToken: cache.lock.token,
          kind: 'AREA_ORDER',
          areaIds,
          versions: cache.package.areas.map(area => ({ id: area.id, version: area.version })),
          status: 'PENDING',
          createdAt: now,
          updatedAt: now,
          conflict: null,
          error: null,
        }
    await saveTechnicianMutation(operation)
    await reloadMutations(serviceId)
    await persistAreaOrder(serviceId, areaIds)
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function discardAreaOrderConflict(serviceId: string): Promise<void> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianAreaOrderMutation => item.kind === 'AREA_ORDER' && item.status === 'CONFLICT' && Boolean(item.conflict))
    if (!conflicted?.conflict) throw new Error('No hay una versión remota disponible.')
    for (const operation of pending.filter(item => item.kind === 'AREA_ORDER')) await deleteTechnicianMutation(operation)
    await reloadMutations(serviceId)
    const versions = new Map(conflicted.conflict.versions.map(item => [item.id, item.version]))
    await persistAreaOrder(serviceId, conflicted.conflict.areaIds, { areas: conflicted.conflict.areaIds.map((id, posicionRecorrido) => ({
      id,
      posicionRecorrido,
      version: versions.get(id) ?? 1,
    })) })
  }

  async function retryAreaOrderConflict(serviceId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianAreaOrderMutation => item.kind === 'AREA_ORDER' && item.status === 'CONFLICT' && Boolean(item.conflict))
    if (!cache?.lock || !conflicted?.conflict) throw new Error('No es posible reintentar el recorrido.')
    const localOrder = cache.package.areas.map(area => area.id)
    for (const operation of pending.filter(item => item.kind === 'AREA_ORDER')) await deleteTechnicianMutation(operation)
    const now = new Date().toISOString()
    await saveTechnicianMutation({ ...conflicted, requestId: crypto.randomUUID(), areaIds: localOrder, versions: conflicted.conflict.versions,
      status: 'PENDING', conflict: null, error: null, createdAt: now, updatedAt: now })
    await reloadMutations(serviceId)
    return syncPending(serviceId)
  }

  function criterionConflict(criterionId: string): TechnicianCriterionEvaluationMutation | null {
    return currentMutations.value.find((item): item is TechnicianCriterionEvaluationMutation => item.kind === 'CRITERION_EVALUATION'
      && item.criterionId === criterionId && item.status === 'CONFLICT') ?? null
  }

  async function applyCriterionEvaluation(serviceId: string, areaId: string, criterionId: string, evaluation: MipEvaluation, observation: string,
    files: File[] = [], retainedEvidenceStoragePaths?: string[], deferSync = false, trackFinding = false): Promise<'synced' | 'pending' | 'conflict'> {
    const result = await writeLocally(serviceId, () => queueCriterionEvaluation(serviceId, areaId, criterionId, evaluation, observation, files, retainedEvidenceStoragePaths, trackFinding))
    return result === 'conflict' || deferSync || !onlineNow() ? result : syncPending(serviceId)
  }

  async function queueCriterionEvaluation(serviceId: string, areaId: string, criterionId: string, evaluation: MipEvaluation, observation: string,
    files: File[], retainedEvidenceStoragePaths?: string[], trackFinding = false): Promise<'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede evaluar el servicio.')
    const area = cache.package.areas.find(item => item.id === areaId)
    const criterion = area?.criterios.find(item => item.id === criterionId)
    if (!area || !criterion) throw new Error('El criterio no pertenece al Área seleccionada.')
    if (area.sinAcceso) throw new Error('Habilita la evaluación del Área antes de cambiar sus criterios.')
    const normalizedObservation = observation.trim()
    if (normalizedObservation.length > 2_000) throw new Error('La observación no puede superar 2000 caracteres.')
    const retained = [...(retainedEvidenceStoragePaths ?? criterion.evidenciasStoragePaths)]
    if (retained.length + files.length > 5 || new Set(retained).size !== retained.length) throw new Error('Puedes guardar hasta cinco fotografías por criterio.')
    const existing = await reloadMutations(serviceId)
    if (existing.some(item => item.kind === 'CRITERION_EVALUATION' && item.criterionId === criterionId && item.status === 'CONFLICT')) return 'conflict'
    const protectedPaths = existing.flatMap(item => item.kind === 'FINDING_CREATE' || item.kind === 'FINDING_STATUS'
      ? [...(item.sharedEvidenceStoragePaths ?? []), ...item.evidences.flatMap(photo => photo.storagePath ? [photo.storagePath] : [])] : [])
    if (criterion.evidenciasStoragePaths.some(path => !retained.includes(path) && protectedPaths.includes(path))) {
      throw new Error('Estas fotos respaldan un hallazgo pendiente. Sincronízalo antes de quitar la asociación del criterio.')
    }
    const reusable = [...existing].reverse().find((item): item is TechnicianCriterionEvaluationMutation => item.kind === 'CRITERION_EVALUATION'
      && item.criterionId === criterionId && item.status === 'PENDING')
    const carried = existing.flatMap(item => item.kind === 'CRITERION_EVALUATION' && item.criterionId === criterionId ? item.evidences : [])
      .filter((photo, index, all) => all.findIndex(item => item.mediaId === photo.mediaId) === index && (!photo.storagePath || !retained.includes(photo.storagePath)))
    if (carried.length + retained.length + files.length > 5) throw new Error('Puedes guardar hasta cinco fotografías por criterio.')
    if ((trackFinding || reusable?.trackFinding) && !normalizedObservation && retained.length + carried.length + files.length) {
      throw new Error('Escribe una observación para las fotos del criterio.')
    }
    const newEvidences = (await saveEvidenceMedia(serviceId, areaId, files, criterionId)).map(mediaId => ({mediaId,storagePath:null}))
    const now = new Date().toISOString()
    const operation: TechnicianCriterionEvaluationMutation = reusable
      ? { ...reusable, evaluation, observation: normalizedObservation, retainedEvidenceStoragePaths: retained,
          ...(trackFinding ? { trackFinding } : {}),
          evidences: [...carried, ...newEvidences.map(({ mediaId, storagePath }) => ({ mediaId, storagePath }))], updatedAt: now }
      : {
          schemaVersion: 1,
          requestId: crypto.randomUUID(),
          actorId: actorId(),
          serviceId,
          deviceId: cache.deviceId,
          lockToken: cache.lock.token,
          kind: 'CRITERION_EVALUATION',
          areaId,
          criterionId,
          evaluation,
          observation: normalizedObservation,
          ...(trackFinding ? { trackFinding } : {}),
          evidences: [...carried, ...newEvidences.map(({ mediaId, storagePath }) => ({ mediaId, storagePath }))],
          retainedEvidenceStoragePaths: retained,
          version: criterion.version,
          status: 'PENDING',
          createdAt: now,
          updatedAt: now,
          conflict: null,
          error: null,
        }
    await persistLocalMutation(operation, reusable, newEvidences.map(photo => photo.mediaId), () => persistCriterionEvaluation(serviceId, areaId,
      { ...criterion, evaluacion: evaluation, observacion: normalizedObservation || null,
        evidenciasStoragePaths: retained, evidenciasLocalIds: operation.evidences.map(evidence => evidence.mediaId) }))
    return 'pending'
  }

  async function discardCriterionEvaluationConflict(serviceId: string, criterionId: string): Promise<void> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianCriterionEvaluationMutation => item.kind === 'CRITERION_EVALUATION'
      && item.criterionId === criterionId && item.status === 'CONFLICT' && Boolean(item.conflict))
    if (!conflicted?.conflict) throw new Error('No hay una respuesta sincronizada disponible.')
    if (pending.some(item => (item.kind === 'FINDING_CREATE' || item.kind === 'FINDING_STATUS') && item.evidences.some(photo => photo.criterionId === criterionId))) {
      throw new Error('Estas fotos respaldan un hallazgo pendiente. Reintenta tu respuesta del criterio para conservar ambas capturas.')
    }
    for (const operation of pending.filter((item): item is TechnicianCriterionEvaluationMutation => item.kind === 'CRITERION_EVALUATION' && item.criterionId === criterionId)) {
      for (const evidence of operation.evidences) {
        if (evidence.storagePath && !conflicted.conflict.evidenciasStoragePaths.includes(evidence.storagePath)) {
          await deleteTechnicianCriterionEvidence(serviceId, criterionId, operation.deviceId, operation.lockToken, evidence.storagePath)
        }
        await deleteTechnicianMedia(operation.actorId, evidence.mediaId)
      }
      await deleteTechnicianMutation(operation)
    }
    await reloadMutations(serviceId)
    await persistCriterionEvaluation(serviceId, conflicted.areaId, conflicted.conflict)
  }

  async function retryCriterionEvaluationConflict(serviceId: string, criterionId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianCriterionEvaluationMutation => item.kind === 'CRITERION_EVALUATION'
      && item.criterionId === criterionId && item.status === 'CONFLICT' && Boolean(item.conflict))
    const area = cache?.package.areas.find(item => item.id === conflicted?.areaId)
    const local = area?.criterios.find(item => item.id === criterionId)
    if (!cache?.lock || !conflicted?.conflict || !local?.evaluacion) throw new Error('No es posible reintentar esta evaluación.')
    const superseded = pending.filter((item): item is TechnicianCriterionEvaluationMutation => item.kind === 'CRITERION_EVALUATION' && item.criterionId === criterionId)
    const evidences = superseded.flatMap(item => item.evidences).filter((photo, index, all) =>
      local.evidenciasLocalIds?.includes(photo.mediaId) && all.findIndex(item => item.mediaId === photo.mediaId) === index)
    const now = new Date().toISOString()
    await replaceTechnicianMutation(conflicted, { ...conflicted, requestId: crypto.randomUUID(), evaluation: local.evaluacion, observation: local.observacion ?? '', evidences,
      retainedEvidenceStoragePaths: local.evidenciasStoragePaths,
      version: conflicted.conflict.version, status: 'PENDING', conflict: null, error: null, createdAt: now, updatedAt: now }, superseded)
    await reloadMutations(serviceId)
    return syncPending(serviceId)
  }

  function areaAccessConflict(areaId: string): TechnicianAreaAccessMutation | null {
    return currentMutations.value.find((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS'
      && item.areaId === areaId && item.status === 'CONFLICT') ?? null
  }

  async function applyAreaAccess(
    serviceId: string,
    areaId: string,
    withoutAccess: boolean,
    description: string,
    selectedPhotos: File[] | File | null,
  ): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede registrar excepciones del servicio.')
    const area = cache.package.areas.find(item => item.id === areaId)
    if (!area) throw new Error('El Área no pertenece al servicio preparado.')
    const normalizedDescription = description.trim()
    if (normalizedDescription.length > 2_000) throw new Error('La descripción no puede superar 2000 caracteres.')
    const existing = await reloadMutations(serviceId)
    if (existing.some(item => item.kind === 'AREA_ACCESS' && item.areaId === areaId && item.status === 'CONFLICT')) return 'conflict'
    if (existing.some(item => item.kind === 'AREA_ACCESS' && item.areaId === areaId && item.status === 'SENDING')) {
      throw new Error('Espera a que termine la sincronización del Área antes de cambiarla.')
    }
    const reusable = [...existing].reverse().find((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS'
      && item.areaId === areaId && item.status === 'PENDING')
    const files = !withoutAccess ? [] : Array.isArray(selectedPhotos) ? selectedPhotos : selectedPhotos ? [selectedPhotos] : []
    const retained = !withoutAccess ? [] : reusable?.retainedEvidenceStoragePaths
      ?? area.sinAccesoEvidenciasStoragePaths ?? (area.sinAccesoFotoStoragePath ? [area.sinAccesoFotoStoragePath] : [])
    const oldEvidence = reusable?.evidences ?? (reusable?.photoMediaId
      ? [{ mediaId: reusable.photoMediaId, storagePath: reusable.photoStoragePath }] : [])
    const newEvidences = files.map(() => ({ mediaId: crypto.randomUUID(), storagePath: null }))
    const evidences = withoutAccess ? [...oldEvidence, ...newEvidences] : []
    if (withoutAccess && (!normalizedDescription || retained.length + evidences.length < 1 || retained.length + evidences.length > 5)) {
      throw new Error('Describe la novedad y adjunta entre una y cinco fotografías para registrar el Área sin acceso.')
    }
    const savedIds: string[] = []
    try {
      for (const [index, file] of files.entries()) {
        const mediaId = newEvidences[index]!.mediaId
        await saveTechnicianMedia({ schemaVersion: 1, id: mediaId, actorId: actorId(), serviceId, areaId,
          file, savedAt: new Date().toISOString() })
        savedIds.push(mediaId)
      }
      const now = new Date().toISOString()
      const normalized = { withoutAccess, description: withoutAccess ? normalizedDescription : '',
        evidences, retainedEvidenceStoragePaths: retained,
        photoMediaId: evidences[0]?.mediaId ?? null, photoStoragePath: evidences[0]?.storagePath ?? retained[0] ?? null }
      const operation: TechnicianAreaAccessMutation = reusable
        ? { ...reusable, ...normalized, updatedAt: now, error: null }
        : { schemaVersion: 1, requestId: crypto.randomUUID(), actorId: actorId(), serviceId,
            deviceId: cache.deviceId, lockToken: cache.lock.token, kind: 'AREA_ACCESS', areaId,
            ...normalized, version: area.version, status: 'PENDING', createdAt: now, updatedAt: now, conflict: null, error: null }
      await saveTechnicianMutation(operation)
      await reloadMutations(serviceId)
      await persistAreaAccess(serviceId, { id: area.id, sinAcceso: withoutAccess,
        sinAccesoDescripcion: withoutAccess ? normalizedDescription : null,
        sinAccesoFotoStoragePath: withoutAccess ? retained[0] ?? null : null,
        sinAccesoEvidenciasStoragePaths: retained,
        version: area.version }, evidences.map(item => item.mediaId))
    } catch (failure) {
      for (const mediaId of savedIds) await deleteTechnicianMedia(actorId(), mediaId)
      throw failure
    }
    if (!withoutAccess) {
      for (const old of oldEvidence) await deleteTechnicianMedia(actorId(), old.mediaId)
    }
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function discardAreaAccessConflict(serviceId: string, areaId: string): Promise<void> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS'
      && item.areaId === areaId && item.status === 'CONFLICT' && Boolean(item.conflict))
    if (!conflicted?.conflict) throw new Error('No hay un estado sincronizado disponible para el Área.')
    const affected = pending.filter((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS' && item.areaId === areaId)
    for (const operation of affected) {
      await deleteTechnicianMutation(operation)
      for (const evidence of operation.evidences ?? (operation.photoMediaId ? [{ mediaId: operation.photoMediaId, storagePath: operation.photoStoragePath }] : [])) {
        if (evidence.storagePath && !(conflicted.conflict.sinAccesoEvidenciasStoragePaths ?? []).includes(evidence.storagePath)) {
          await deleteTechnicianAreaPhoto(serviceId, areaId, operation.deviceId, operation.lockToken, evidence.storagePath)
        }
        await deleteTechnicianMedia(operation.actorId, evidence.mediaId)
      }
    }
    await reloadMutations(serviceId)
    await persistAreaAccess(serviceId, conflicted.conflict)
  }

  async function retryAreaAccessConflict(serviceId: string, areaId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianAreaAccessMutation => item.kind === 'AREA_ACCESS'
      && item.areaId === areaId && item.status === 'CONFLICT' && Boolean(item.conflict))
    if (!conflicted?.conflict) throw new Error('No es posible reintentar la excepción del Área.')
    for (const operation of pending.filter(item => item.kind === 'AREA_ACCESS' && item.areaId === areaId)) await deleteTechnicianMutation(operation)
    const now = new Date().toISOString()
    await saveTechnicianMutation({ ...conflicted, requestId: crypto.randomUUID(), version: conflicted.conflict.version,
      status: 'PENDING', conflict: null, error: null, createdAt: now, updatedAt: now })
    await reloadMutations(serviceId)
    return syncPending(serviceId)
  }

  function deviceCreationMutation(serviceDeviceId: string): TechnicianDeviceCreationMutation | null {
    return currentMutations.value.find((item): item is TechnicianDeviceCreationMutation => item.kind === 'DEVICE_CREATE'
      && item.serviceDeviceId === serviceDeviceId) ?? null
  }

  async function applyDeviceCreation(
    serviceId: string,
    areaId: string,
    input: TechnicianDeviceCreationInput,
  ): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede agregar puestos de monitoreo al servicio.')
    const area = cache.package.areas.find(item => item.id === areaId)
    if (!area) throw new Error('El Área no pertenece al servicio preparado.')
    if (area.sinAcceso) throw new Error('Habilita el acceso al Área antes de agregar un puesto de monitoreo.')
    const normalized = { numero: input.numero.trim(), tipoCodigo: input.tipoCodigo.trim(), ubicacion: input.ubicacion.trim() }
    if (!normalized.numero || normalized.numero.length > 100) throw new Error('El número es obligatorio y no puede superar 100 caracteres.')
    if (!normalized.ubicacion || normalized.ubicacion.length > 500) throw new Error('La ubicación es obligatoria y no puede superar 500 caracteres.')
    const type = (cache.package.deviceTypes ?? []).find(item => item.codigo === normalized.tipoCodigo)
    if (!type) throw new Error('Selecciona un tipo disponible en el paquete del servicio.')
    if (cache.package.areas.some(item => item.dispositivos.some(device => device.numero.localeCompare(normalized.numero, 'es', { sensitivity: 'base' }) === 0))) {
      throw new Error('Ya existe un puesto de monitoreo con ese número en la Sede.')
    }
    const now = new Date().toISOString()
    const operation: TechnicianDeviceCreationMutation = {
      schemaVersion: 1,
      requestId: crypto.randomUUID(),
      actorId: actorId(),
      serviceId,
      deviceId: cache.deviceId,
      lockToken: cache.lock.token,
      kind: 'DEVICE_CREATE',
      areaId,
      permanentDeviceId: crypto.randomUUID(),
      serviceDeviceId: crypto.randomUUID(),
      ...normalized,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
      error: null,
    }
    await saveTechnicianMutation(operation)
    await reloadMutations(serviceId)
    await persistDeviceCreation(serviceId, areaId, {
      id: operation.serviceDeviceId,
      dispositivoId: operation.permanentDeviceId,
      numero: operation.numero,
      ubicacion: operation.ubicacion,
      tipoCodigo: type.codigo,
      tipoNombre: type.nombre,
      clasificacion: type.clasificacion,
      plagas: type.plagas,
      estadoAnterior: 'ACTIVO',
      creadoDuranteServicio: true,
      creacionPendiente: true,
      revisado: false,
      revision: null,
    })
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function discardDeviceCreationConflict(serviceId: string, serviceDeviceId: string): Promise<void> {
    const pending = await reloadMutations(serviceId)
    const creation = pending.find((item): item is TechnicianDeviceCreationMutation => item.kind === 'DEVICE_CREATE'
      && item.serviceDeviceId === serviceDeviceId && item.status === 'CONFLICT')
    if (!creation) throw new Error('No hay una creación en conflicto para descartar.')
    for (const operation of pending.filter(item => (item.kind === 'DEVICE_CREATE' || item.kind === 'DEVICE_REVIEW')
      && item.serviceDeviceId === serviceDeviceId)) {
      await deleteTechnicianMutation(operation)
      if (operation.kind === 'DEVICE_REVIEW' && operation.photoMediaId) await deleteTechnicianMedia(operation.actorId, operation.photoMediaId)
    }
    await reloadMutations(serviceId)
    await removeLocalDevice(serviceId, creation.areaId, serviceDeviceId)
  }

  async function retryDeviceCreationConflict(
    serviceId: string,
    serviceDeviceId: string,
    input: TechnicianDeviceCreationInput,
  ): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianDeviceCreationMutation => item.kind === 'DEVICE_CREATE'
      && item.serviceDeviceId === serviceDeviceId && item.status === 'CONFLICT')
    if (!cache?.lock || !conflicted) throw new Error('No es posible corregir la creación del puesto de monitoreo.')
    const normalized = { numero: input.numero.trim(), tipoCodigo: input.tipoCodigo.trim(), ubicacion: input.ubicacion.trim() }
    if (!normalized.numero || normalized.numero.length > 100 || !normalized.ubicacion || normalized.ubicacion.length > 500) {
      throw new Error('Completa el número y la ubicación del puesto de monitoreo.')
    }
    const type = (cache.package.deviceTypes ?? []).find(item => item.codigo === normalized.tipoCodigo)
    if (!type) throw new Error('Selecciona un tipo disponible en el paquete del servicio.')
    if (cache.package.areas.some(area => area.dispositivos.some(device => device.id !== serviceDeviceId
      && device.numero.localeCompare(normalized.numero, 'es', { sensitivity: 'base' }) === 0))) {
      throw new Error('Ya existe un puesto de monitoreo con ese número en la Sede.')
    }
    for (const operation of pending.filter(item => (item.kind === 'DEVICE_CREATE' || item.kind === 'DEVICE_REVIEW')
      && item.serviceDeviceId === serviceDeviceId)) {
      await deleteTechnicianMutation(operation)
      if (operation.kind === 'DEVICE_REVIEW' && operation.photoMediaId) await deleteTechnicianMedia(operation.actorId, operation.photoMediaId)
    }
    const now = new Date().toISOString()
    await saveTechnicianMutation({ ...conflicted, ...normalized, requestId: crypto.randomUUID(), status: 'PENDING', error: null,
      createdAt: now, updatedAt: now })
    await reloadMutations(serviceId)
    await persistDeviceCreation(serviceId, conflicted.areaId, {
      id: conflicted.serviceDeviceId,
      dispositivoId: conflicted.permanentDeviceId,
      numero: normalized.numero,
      ubicacion: normalized.ubicacion,
      tipoCodigo: type.codigo,
      tipoNombre: type.nombre,
      clasificacion: type.clasificacion,
      plagas: type.plagas,
      estadoAnterior: 'ACTIVO',
      creadoDuranteServicio: true,
      creacionPendiente: true,
      revisado: false,
      revision: null,
    })
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  function findingMutation(findingId: string): TechnicianFindingCreateMutation | TechnicianFindingStatusMutation | null {
    return currentMutations.value.find((item): item is TechnicianFindingCreateMutation | TechnicianFindingStatusMutation =>
      (item.kind === 'FINDING_CREATE' || item.kind === 'FINDING_STATUS') && item.findingId === findingId) ?? null
  }

  async function saveEvidenceMedia(serviceId: string, areaId: string, files: File[], criterionId?: string): Promise<string[]> {
    if (files.length > (criterionId ? 5 : 10)) throw new Error('Hay demasiadas fotografías para esta captura.')
    const ids: string[] = []
    try {
      for (const file of files) {
        const id = crypto.randomUUID()
        await saveTechnicianMedia({ schemaVersion: 1, id, actorId: actorId(), serviceId, areaId,
          ...(criterionId ? {criterionId} : {}), file, savedAt: new Date().toISOString() })
        ids.push(id)
      }
      return ids
    } catch (failure) {
      for (const id of ids) await deleteTechnicianMedia(actorId(), id)
      throw failure
    }
  }

  async function resolveSharedCriterionEvidence(operation: TechnicianCriterionEvaluationMutation): Promise<void> {
    const paths = new Map(operation.evidences.filter(photo => photo.storagePath).map(photo => [photo.mediaId, photo.storagePath!]))
    for (const dependent of await listTechnicianMutations(operation.actorId, operation.serviceId)) {
      if (dependent.kind === 'CRITERION_EVALUATION' && dependent.requestId !== operation.requestId && dependent.criterionId === operation.criterionId) {
        await saveTechnicianMutation({ ...dependent,
          retainedEvidenceStoragePaths: [...new Set([...dependent.retainedEvidenceStoragePaths, ...dependent.evidences.flatMap(photo => paths.has(photo.mediaId) ? [paths.get(photo.mediaId)!] : [])])],
          evidences: dependent.evidences.filter(photo => !paths.has(photo.mediaId)),
        })
      }
      if (dependent.kind !== 'FINDING_CREATE' && dependent.kind !== 'FINDING_STATUS') continue
      if (!dependent.evidences.some(photo => photo.criterionId === operation.criterionId && paths.has(photo.mediaId))) continue
      await saveTechnicianMutation({ ...dependent, evidences: dependent.evidences.map(photo =>
        photo.criterionId === operation.criterionId && paths.has(photo.mediaId) ? { ...photo, storagePath: paths.get(photo.mediaId)! } : photo) })
      const finding = caches.value[operation.serviceId]?.package.areas.find(area => area.id === dependent.areaId)?.hallazgos.find(item => item.id === dependent.findingId)
      if (!finding) continue
      const resolved = dependent.evidences.filter(photo => photo.criterionId === operation.criterionId && paths.has(photo.mediaId))
      const uploaded = resolved.map(photo => paths.get(photo.mediaId)!)
      const remaining = (ids: string[] | undefined) => (ids ?? []).filter(id => !resolved.some(photo => photo.mediaId === id))
      await persistFinding(operation.serviceId, dependent.areaId, dependent.kind === 'FINDING_CREATE' ? {
        ...finding, evidenciasAperturaStoragePaths: [...new Set([...finding.evidenciasAperturaStoragePaths, ...uploaded])],
        evidenciasAperturaLocalIds: remaining(finding.evidenciasAperturaLocalIds),
      } : {
        ...finding, evidenciasSeguimientoStoragePaths: [...new Set([...(finding.evidenciasSeguimientoStoragePaths ?? []), ...uploaded])],
        evidenciasSeguimientoLocalIds: remaining(finding.evidenciasSeguimientoLocalIds),
        historialSeguimientos: finding.historialSeguimientos?.map(visit => visit.servicioId === operation.serviceId
          ? { ...visit, evidenciasStoragePaths: [...new Set([...visit.evidenciasStoragePaths, ...uploaded])] } : visit),
        ...(finding.estado === 'CERRADO' ? {
          evidenciasCierreStoragePaths: [...new Set([...finding.evidenciasCierreStoragePaths, ...uploaded])],
          evidenciasCierreLocalIds: remaining(finding.evidenciasCierreLocalIds),
        } : {}),
      })
    }
  }

  function sharedFindingEvidence(area: TechnicianArea, input: TechnicianFindingCreateInput | TechnicianFindingStatusInput) {
    const criterion = input.criterionId ? area.criterios.find(item => item.id === input.criterionId) : null
    if (input.criterionId && !criterion) throw new Error('El criterio no pertenece al Área.')
    return {
      criterion,
      paths: input.useCriterionEvidence && criterion ? [...criterion.evidenciasStoragePaths] : [],
      evidences: input.useCriterionEvidence && criterion ? (criterion.evidenciasLocalIds ?? [])
        .map(mediaId => ({ mediaId, storagePath: null, criterionId: criterion.id })) : [],
    }
  }

  async function applyFindingCreate(
    serviceId: string,
    areaId: string,
    input: TechnicianFindingCreateInput,
    files: File[],
  ): Promise<'synced' | 'pending' | 'conflict'> {
    await writeLocally(serviceId, () => queueFindingCreate(serviceId, areaId, input, files))
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function queueFindingCreate(serviceId: string, areaId: string, input: TechnicianFindingCreateInput, files: File[]): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede registrar Hallazgos en el servicio.')
    const area = cache.package.areas.find(item => item.id === areaId)
    if (!area) throw new Error('El Área no pertenece al servicio preparado.')
    if (area.sinAcceso) throw new Error('Habilita el acceso al Área antes de registrar Hallazgos.')
    const shared = sharedFindingEvidence(area, input)
    const photoCount = shared.paths.length + shared.evidences.length + files.length
    if (!photoCount) throw new Error('Adjunta una foto para dejar el hallazgo en seguimiento.')
    if (photoCount > 10) throw new Error('Puedes adjuntar máximo 10 evidencias por Hallazgo.')
    const normalized = {
      criterionId: input.criterionId,
      sharedEvidenceStoragePaths: shared.paths,
      descripcion: input.descripcion.trim(),
      recomendacionAccion: input.recomendacionAccion.trim(),
    }
    if (!normalized.descripcion || normalized.descripcion.length > 2_000 || !normalized.recomendacionAccion
      || normalized.recomendacionAccion.length > 2_000) {
      throw new Error('Completa la descripción y la acción recomendada del Hallazgo.')
    }
    const mediaIds = await saveEvidenceMedia(serviceId, areaId, files)
    const now = new Date().toISOString(), findingId = crypto.randomUUID()
    const operation: TechnicianFindingCreateMutation = {
      schemaVersion: 1, requestId: crypto.randomUUID(), actorId: actorId(), serviceId,
      deviceId: cache.deviceId, lockToken: cache.lock.token, kind: 'FINDING_CREATE', areaId, findingId,
      ...normalized, evidences: [...shared.evidences, ...mediaIds.map(mediaId => ({ mediaId, storagePath: null }))],
      status: 'PENDING', createdAt: now, updatedAt: now, error: null,
    }
    await persistLocalMutation(operation, undefined, mediaIds, () => persistFinding(serviceId, areaId, {
      id: findingId, servicioAperturaId: serviceId, fechaApertura: now,
      criterioId: shared.criterion?.criterioId ?? null, criterioNombre: shared.criterion?.nombre ?? null, evaluacionAperturaId: shared.criterion?.id ?? null,
      descripcion: normalized.descripcion, recomendacionAccion: normalized.recomendacionAccion,
      evidenciasAperturaStoragePaths: shared.paths, evidenciasAperturaLocalIds: operation.evidences.map(photo => photo.mediaId),
      estado: 'ABIERTO', resultadoSeguimiento: null,
      // Solo para la vista offline: al sincronizar se guarda el snapshot definitivo del servidor.
      responsableNombre: cache.package.service.contactoPrincipalNombre?.trim() || 'Contacto de la sede',
      responsableCorreo: cache.package.service.contactoPrincipalCorreo?.trim().toLowerCase() || null,
      servicioCierreId: null, fechaCierre: null,
      evidenciasCierreStoragePaths: [], observacionCierre: null, version: 1,
    }))
  }

  async function applyFindingStatus(
    serviceId: string,
    areaId: string,
    findingId: string,
    input: TechnicianFindingStatusInput,
    files: File[],
  ): Promise<'synced' | 'pending' | 'conflict'> {
    const result = await writeLocally(serviceId, () => queueFindingStatus(serviceId, areaId, findingId, input, files))
    return result === 'conflict' || !onlineNow() ? result : syncPending(serviceId)
  }

  async function queueFindingStatus(serviceId: string, areaId: string, findingId: string, input: TechnicianFindingStatusInput, files: File[]): Promise<'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) {
      throw new Error('Este celular no puede actualizar Hallazgos en el servicio.')
    }
    const area = cache.package.areas.find(item => item.id === areaId)
    const finding = area?.hallazgos.find(item => item.id === findingId)
    if (!area || !finding || area.sinAcceso) throw new Error('El Hallazgo no está disponible para esta Área.')
    if (finding.servicioAperturaId === serviceId) throw new Error('El seguimiento comienza en una visita posterior.')
    if (finding.estado === 'CERRADO' && finding.servicioCierreId !== serviceId) {
      throw new Error('El Hallazgo se cerró en una visita anterior.')
    }
    const normalizedObservation = input.observacionCierre.trim()
    if (normalizedObservation.length > 2_000) throw new Error('La observación no puede superar 2000 caracteres.')
    const existing = await reloadMutations(serviceId)
    const outstanding = existing.find((item): item is TechnicianFindingStatusMutation =>
      item.kind === 'FINDING_STATUS' && item.findingId === findingId)
    if (outstanding?.status === 'CONFLICT') return 'conflict'
    if (outstanding?.status === 'SENDING') throw new Error('Espera a que se sincronice la revisión anterior.')
    const shared = sharedFindingEvidence(area, input)
    if (shared.criterion && finding.criterioId && shared.criterion.criterioId !== finding.criterioId) throw new Error('El Hallazgo pertenece a otro criterio.')
    const oldPaths = [...new Set([...(finding.evidenciasSeguimientoStoragePaths ?? []), ...shared.paths])]
    const sharedEvidences = shared.evidences.filter(photo => !outstanding?.evidences.some(existing => existing.mediaId === photo.mediaId))
    const previousPhotos = new Set([...oldPaths, ...(outstanding?.evidences ?? []).map(photo => photo.storagePath ?? 'local:' + photo.mediaId), ...sharedEvidences.map(photo => 'local:' + photo.mediaId)]).size
    if (previousPhotos + files.length > 10) throw new Error('Puedes guardar hasta diez fotos por visita.')
    if (input.estado === 'CERRADO' && previousPhotos + files.length === 0 && !input.confirmResolved) {
      throw new Error('Adjunta una evidencia fotográfica para cerrar el Hallazgo.')
    }
    const mediaIds = await saveEvidenceMedia(serviceId, areaId, files)
    const now = new Date().toISOString()
    const confirmResolved = input.estado === 'CERRADO' && input.confirmResolved === true
    const operation: TechnicianFindingStatusMutation = outstanding
      ? { ...outstanding, estado: input.estado, observacionCierre: normalizedObservation, criterionId: input.criterionId,
          confirmResolved,
          sharedEvidenceStoragePaths: [...new Set([...(outstanding.sharedEvidenceStoragePaths ?? []), ...shared.paths])],
          evidences: [...outstanding.evidences, ...sharedEvidences, ...mediaIds.map(mediaId => ({ mediaId, storagePath: null }))],
          updatedAt: now, error: null }
      : {
          schemaVersion: 1, requestId: crypto.randomUUID(), actorId: actorId(), serviceId,
          deviceId: cache.deviceId, lockToken: cache.lock.token, kind: 'FINDING_STATUS', areaId, findingId,
          estado: input.estado, observacionCierre: normalizedObservation, version: finding.version, criterionId: input.criterionId,
          ...(confirmResolved ? { confirmResolved } : {}),
          sharedEvidenceStoragePaths: shared.paths,
          evidences: [...sharedEvidences, ...mediaIds.map(mediaId => ({ mediaId, storagePath: null }))], conflict: null,
          status: 'PENDING', createdAt: now, updatedAt: now, error: null,
        }
    const original = finding.estadoAnteriorSeguimiento ?? finding.estado
    const nextState = input.estado === 'SIN_CAMBIOS' ? original
      : input.estado === 'EN_PROCESO' ? 'EN_PROCESO' : 'CERRADO'
    const visit = finding.historialSeguimientos?.find(item => item.servicioId === serviceId)
    const visits = [{ id: visit?.id ?? crypto.randomUUID(), servicioId: serviceId,
      solicitud: cache.package.service.solicitud, fecha: now, resultado: input.estado,
      observacion: normalizedObservation || null, evidenciasStoragePaths: oldPaths },
    ...(finding.historialSeguimientos ?? []).filter(item => item.servicioId !== serviceId)]
    await persistLocalMutation(operation, outstanding, mediaIds, () => persistFinding(serviceId, areaId, {
      ...finding, estado: nextState, estadoAnteriorSeguimiento: original,
      resultadoSeguimiento: input.estado, observacionSeguimiento: normalizedObservation || null,
      evidenciasSeguimientoStoragePaths: oldPaths, evidenciasSeguimientoLocalIds: operation.evidences.map(item => item.mediaId),
      historialSeguimientos: visits,
      servicioCierreId: nextState === 'CERRADO' ? serviceId : null,
      fechaCierre: nextState === 'CERRADO' ? now : null,
      evidenciasCierreStoragePaths: nextState === 'CERRADO' ? oldPaths : [],
      evidenciasCierreLocalIds: nextState === 'CERRADO' ? operation.evidences.map(item => item.mediaId) : [],
      observacionCierre: nextState === 'CERRADO' ? normalizedObservation || null : null,
    }))
    return 'pending'
  }

  async function cleanupFindingMutation(operation: TechnicianFindingCreateMutation | TechnicianFindingStatusMutation): Promise<void> {
    const phase = operation.kind === 'FINDING_CREATE' ? 'OPENING' : 'FOLLOWUP'
    for (const evidence of operation.evidences.filter(photo => !photo.criterionId)) {
      if (evidence.storagePath) {
        await deleteTechnicianFindingEvidence(operation.serviceId, operation.areaId, operation.findingId, phase,
          operation.deviceId, operation.lockToken, evidence.storagePath)
      }
      await deleteTechnicianMedia(operation.actorId, evidence.mediaId)
    }
    await deleteTechnicianMutation(operation)
  }

  async function discardFindingConflict(serviceId: string, findingId: string): Promise<void> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianFindingCreateMutation | TechnicianFindingStatusMutation =>
      (item.kind === 'FINDING_CREATE' || item.kind === 'FINDING_STATUS') && item.findingId === findingId && item.status === 'CONFLICT')
    if (!conflicted) throw new Error('No hay un conflicto pendiente para este Hallazgo.')
    await cleanupFindingMutation(conflicted)
    await reloadMutations(serviceId)
    if (conflicted.kind === 'FINDING_CREATE') await removeLocalFinding(serviceId, conflicted.areaId, findingId)
    else if (conflicted.conflict) await persistFinding(serviceId, conflicted.areaId, conflicted.conflict)
    else if (onlineNow()) await persistPackage(await fetchTechnicianPackage(serviceId))
  }

  async function retryFindingConflict(serviceId: string, findingId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianFindingCreateMutation | TechnicianFindingStatusMutation =>
      (item.kind === 'FINDING_CREATE' || item.kind === 'FINDING_STATUS') && item.findingId === findingId && item.status === 'CONFLICT')
    if (!conflicted) throw new Error('No hay un conflicto pendiente para este Hallazgo.')
    const now = new Date().toISOString()
    if (conflicted.kind === 'FINDING_STATUS') {
      if (!conflicted.conflict || (conflicted.conflict.estado === 'CERRADO' && conflicted.conflict.servicioCierreId !== serviceId)) throw new Error('Usa la versión sincronizada del Hallazgo.')
      await replaceTechnicianMutation(conflicted, { ...conflicted, requestId: crypto.randomUUID(), version: conflicted.conflict.version,
        status: 'PENDING', conflict: null, error: null, createdAt: now, updatedAt: now })
    } else {
      await replaceTechnicianMutation(conflicted, { ...conflicted, requestId: crypto.randomUUID(), status: 'PENDING', error: null,
        createdAt: now, updatedAt: now })
    }
    await reloadMutations(serviceId)
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  function deviceReviewMutation(serviceDeviceId: string): TechnicianDeviceReviewMutation | null {
    return currentMutations.value.find((item): item is TechnicianDeviceReviewMutation => item.kind === 'DEVICE_REVIEW'
      && item.serviceDeviceId === serviceDeviceId) ?? null
  }

  async function applyDeviceReview(
    serviceId: string,
    areaId: string,
    serviceDeviceId: string,
    input: TechnicianDeviceReviewInput,
    photo: File | null,
  ): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede revisar los puestos de monitoreo del servicio.')
    const area = cache.package.areas.find(item => item.id === areaId)
    const device = area?.dispositivos.find(item => item.id === serviceDeviceId)
    if (!area || !device) throw new Error('El puesto de monitoreo no pertenece al Área seleccionada.')
    if (area.sinAcceso) throw new Error('Habilita el acceso al Área antes de revisar sus puestos de monitoreo.')
    if (!['ACTIVO', 'DANADO', 'FUERA_DE_USO'].includes(input.estadoObservado)) throw new Error('Selecciona un estado válido para la trampa.')
    const pestCodes = new Set(device.plagas.map(pest => pest.codigo))
    const seen = new Set<string>()
    const captures = input.capturas.map(capture => {
      if (!pestCodes.has(capture.plagaCodigo) || seen.has(capture.plagaCodigo)
        || !Number.isSafeInteger(capture.cantidad) || capture.cantidad < 1 || capture.cantidad > 1_000_000) {
        throw new Error('Las capturas registradas no son válidas.')
      }
      seen.add(capture.plagaCodigo)
      return capture
    })
    const normalized: TechnicianDeviceReviewInput = {
      estadoObservado: input.estadoObservado,
      capturas: captures,
      consumo: input.consumo.trim(),
      productoQuimico: input.productoQuimico.trim(),
      antidoto: input.antidoto.trim(),
      observaciones: input.observaciones.trim(),
    }
    if (normalized.consumo.length > 500 || normalized.productoQuimico.length > 500
      || normalized.antidoto.length > 500 || normalized.observaciones.length > 2_000) {
      throw new Error('La información de la revisión supera el tamaño permitido.')
    }
    const existing = await reloadMutations(serviceId)
    if (existing.some(item => item.kind === 'DEVICE_REVIEW' && item.serviceDeviceId === serviceDeviceId && item.status === 'CONFLICT')) return 'conflict'
    if (existing.some(item => item.kind === 'DEVICE_REVIEW' && item.serviceDeviceId === serviceDeviceId && item.status === 'SENDING')) {
      throw new Error('Espera a que termine la sincronización del puesto antes de cambiarlo.')
    }
    const reusable = [...existing].reverse().find((item): item is TechnicianDeviceReviewMutation => item.kind === 'DEVICE_REVIEW'
      && item.serviceDeviceId === serviceDeviceId && item.status === 'PENDING')
    const requiresPhoto = technicianDevicePhotoRequired(device.estadoAnterior, normalized.estadoObservado)
    const newMediaId = photo ? crypto.randomUUID() : null
    const photoMediaId = newMediaId ?? reusable?.photoMediaId ?? device.revision?.fotoLocalId ?? null
    const photoStoragePath = !newMediaId ? reusable?.photoStoragePath ?? device.revision?.fotoStoragePath ?? null : null
    if (requiresPhoto && !photoMediaId && !photoStoragePath) {
      throw new Error('Adjunta una fotografía del cambio de estado de la trampa.')
    }
    if (photo && newMediaId) {
      await saveTechnicianMedia({ schemaVersion: 1, id: newMediaId, actorId: actorId(), serviceId, areaId,
        serviceDeviceId, file: photo, savedAt: new Date().toISOString() })
    }
    const now = new Date().toISOString()
    const operation: TechnicianDeviceReviewMutation = reusable
      ? { ...reusable, ...normalized, photoMediaId, photoStoragePath, updatedAt: now, error: null }
      : {
          schemaVersion: 1,
          requestId: crypto.randomUUID(),
          actorId: actorId(),
          serviceId,
          deviceId: cache.deviceId,
          lockToken: cache.lock.token,
          kind: 'DEVICE_REVIEW',
          areaId,
          serviceDeviceId,
          reviewId: device.revision?.id ?? crypto.randomUUID(),
          ...normalized,
          photoMediaId,
          photoStoragePath,
          version: device.revision?.version ?? 0,
          status: 'PENDING',
          createdAt: now,
          updatedAt: now,
          conflict: null,
          error: null,
        }
    try {
      await saveTechnicianMutation(operation)
    } catch (failure) {
      if (newMediaId) await deleteTechnicianMedia(actorId(), newMediaId)
      throw failure
    }
    if (reusable?.photoMediaId && reusable.photoMediaId !== photoMediaId) await deleteTechnicianMedia(actorId(), reusable.photoMediaId)
    await reloadMutations(serviceId)
    await persistDeviceReview(serviceId, areaId, serviceDeviceId, reviewFromMutation(device, operation, device.revision ?? undefined))
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function discardDeviceReviewConflict(serviceId: string, serviceDeviceId: string): Promise<void> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianDeviceReviewMutation => item.kind === 'DEVICE_REVIEW'
      && item.serviceDeviceId === serviceDeviceId && item.status === 'CONFLICT' && Boolean(item.conflict))
    if (!conflicted?.conflict) throw new Error('No hay una revisión sincronizada disponible para el puesto.')
    const affected = pending.filter((item): item is TechnicianDeviceReviewMutation => item.kind === 'DEVICE_REVIEW' && item.serviceDeviceId === serviceDeviceId)
    for (const operation of affected) {
      if (operation.photoStoragePath && operation.photoStoragePath !== conflicted.conflict.fotoStoragePath) {
        await deleteTechnicianDevicePhoto(serviceId, serviceDeviceId, operation.deviceId, operation.lockToken, operation.photoStoragePath)
      }
      await deleteTechnicianMutation(operation)
      if (operation.photoMediaId) await deleteTechnicianMedia(operation.actorId, operation.photoMediaId)
    }
    await reloadMutations(serviceId)
    await persistDeviceReview(serviceId, conflicted.areaId, serviceDeviceId, conflicted.conflict)
  }

  async function retryDeviceReviewConflict(serviceId: string, serviceDeviceId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const pending = await reloadMutations(serviceId)
    const conflicted = pending.find((item): item is TechnicianDeviceReviewMutation => item.kind === 'DEVICE_REVIEW'
      && item.serviceDeviceId === serviceDeviceId && item.status === 'CONFLICT' && Boolean(item.conflict))
    if (!conflicted?.conflict) throw new Error('No es posible reintentar la revisión del puesto.')
    for (const operation of pending.filter(item => item.kind === 'DEVICE_REVIEW' && item.serviceDeviceId === serviceDeviceId)) {
      await deleteTechnicianMutation(operation)
    }
    const now = new Date().toISOString()
    await saveTechnicianMutation({ ...conflicted, requestId: crypto.randomUUID(), reviewId: conflicted.conflict.id,
      version: conflicted.conflict.version, status: 'PENDING', conflict: null, error: null, createdAt: now, updatedAt: now })
    await reloadMutations(serviceId)
    return syncPending(serviceId)
  }

  async function saveSignature(serviceId: string, role: 'TECHNICIAN' | 'CLIENT', file: File): Promise<void> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede firmar el servicio.')
    if (!(file instanceof File) || !file.size) throw new Error('La firma no es válida.')
    const previousId = role === 'TECHNICIAN'
      ? cache.package.signatures?.technicianLocalId
      : cache.package.signatures?.clientLocalId
    const mediaId = crypto.randomUUID()
    await saveTechnicianMedia({ schemaVersion: 1, id: mediaId, actorId: actorId(), serviceId, file, savedAt: new Date().toISOString() })
    await persistLocalSignature(serviceId, role, mediaId)
    if (previousId) await deleteTechnicianMedia(actorId(), previousId)
  }

  async function finalizeService(serviceId: string, clientName: string): Promise<'synced' | 'pending' | 'conflict'> {
    const cache = caches.value[serviceId]
    if (!cache || cache.package.service.estado !== 'EN_PROCESO' || !cache.lock) throw new Error('Este celular no puede finalizar el servicio.')
    if (!cache.package.areas.every(area => technicianAreaResolved(area, serviceId))) throw new Error('Completa todas las Áreas antes de finalizar.')
    if (cache.package.service.tipoServicio === 'PRINCIPAL'
      && cache.package.service.tipoSede !== 'RESIDENCIAL'
      && typeof cache.package.vehiclesEnabled !== 'boolean')
      throw new Error('Actualiza el servicio con internet antes de finalizar: falta la configuración de vehículos.')
    if (!vehicleChecklistResolved(cache.package.vehiclesEnabled, cache.package.attendedVehicleIds, cache.package.vehicleDraftIds))
      throw new Error('Confirma los vehículos atendidos antes de finalizar, incluso si fueron cero.')
    const signatures = cache.package.signatures
    const technicianMediaId = signatures?.technicianLocalId
    const clientMediaId = signatures?.clientLocalId
    if (!technicianMediaId || !clientMediaId) throw new Error('Acepta las dos firmas antes de finalizar.')
    const normalizedName = clientName.trim()
    if (!normalizedName || normalizedName.length > 200) throw new Error('Indica el nombre de quien firma por el cliente.')
    const existing = await reloadMutations(serviceId)
    const queued = existing.find((item): item is TechnicianServiceFinalizeMutation => item.kind === 'SERVICE_FINALIZE')
    if (queued) return queued.status === 'CONFLICT' ? 'conflict' : onlineNow() ? syncPending(serviceId) : 'pending'
    const now = new Date().toISOString()
    await saveTechnicianMutation({
      schemaVersion: 1, kind: 'SERVICE_FINALIZE', requestId: crypto.randomUUID(), actorId: actorId(), serviceId,
      deviceId: cache.deviceId, lockToken: cache.lock.token, status: 'PENDING', createdAt: now, updatedAt: now, error: null,
      technicianMediaId, clientMediaId, technicianStoragePath: null, clientStoragePath: null, clientName: normalizedName,
    })
    await reloadMutations(serviceId)
    return onlineNow() ? syncPending(serviceId) : 'pending'
  }

  async function retryFinalize(serviceId: string): Promise<'synced' | 'pending' | 'conflict'> {
    const queued = await reloadMutations(serviceId)
    const operation = queued.find((item): item is TechnicianServiceFinalizeMutation => item.kind === 'SERVICE_FINALIZE')
    if (!operation) return 'synced'
    const updatedAt = new Date().toISOString()
    // A prior client/API error can block the entire queue, including the closure. Reuse the same
    // request IDs to replay it safely; real version conflicts must be resolved in their Area.
    for (const item of queued) {
      if (item.kind === 'SERVICE_FINALIZE' || item.status !== 'CONFLICT'
        || ('conflict' in item && item.conflict)) continue
      await saveTechnicianMutation({ ...item, status: 'PENDING', error: null, updatedAt })
    }
    await saveTechnicianMutation({ ...operation, status: 'PENDING', error: null, updatedAt })
    await reloadMutations(serviceId)
    return syncPending(serviceId)
  }

  async function loadPackage(serviceId: string): Promise<TechnicianServicePackage> {
    const request = ++packageRequest
    currentServiceId.value = serviceId
    packageLoading.value = true
    packageError.value = ''
    currentFromCache.value = false
    try {
      await hydrateCaches()
      if (!caches.value[serviceId]) {
        const cached = await loadTechnicianPackageCache(actorId(), serviceId)
        if (cached) caches.value = { ...caches.value, [serviceId]: cached }
      }
      if (!onlineNow()) {
        const cached = caches.value[serviceId]
        if (!cached) throw new Error('Este servicio no está preparado en este celular.')
        currentFromCache.value = true
        return cached.package
      }
      try {
        const synchronization = await syncPending(serviceId)
        if (synchronization !== 'synced') {
          const cached = caches.value[serviceId]
          if (!cached) throw new Error('Este servicio no está preparado en este celular.')
          currentFromCache.value = true
          packageError.value = synchronization === 'conflict'
            ? 'Hay un conflicto pendiente. Revisa cuál cambio conservar.'
            : 'Hay cambios guardados en este celular pendientes de sincronizar.'
          return cached.package
        }
        const previous = caches.value[serviceId]
        const wasExecutingHere = previous?.package.service.estado === 'EN_PROCESO'
          || Boolean(previous?.pendingOperation)
        const value = await fetchTechnicianPackage(serviceId)
        if (request !== packageRequest) return value
        await persistPackage(value)
        // Recover an execution lock whose local response was lost or whose
        // cached session was incomplete. The server only accepts the SAME user
        // and device; another phone can never replace the existing lock here.
        if (wasExecutingHere && value.service.estado === 'EN_PROCESO' && !caches.value[serviceId]?.lock) {
          try {
            const session = await execute('CLAIM', serviceId)
            return session.package
          } catch (failure) {
            if (failure instanceof ApiClientError && failure.code === 'SERVICE_LOCKED') {
              packageError.value = 'No pudimos confirmar el acceso de este celular. Tus datos locales se conservan; pide al Administrador liberar el acceso si es necesario.'
              return caches.value[serviceId]!.package
            }
            throw failure
          }
        }
        return value
      } catch (failure) {
        const cached = caches.value[serviceId]
        if (!cached) throw failure
        currentFromCache.value = true
        packageError.value = 'No fue posible actualizar. Estás viendo la copia guardada en este celular.'
        return cached.package
      }
    } finally {
      if (request === packageRequest) packageLoading.value = false
    }
  }

  async function ensurePackage(serviceId: string): Promise<TechnicianServicePackage> {
    const alreadyOpen = currentServiceId.value === serviceId && Boolean(caches.value[serviceId])
    currentServiceId.value = serviceId
    await hydrateCaches()
    return alreadyOpen && caches.value[serviceId] ? caches.value[serviceId].package : loadPackage(serviceId)
  }

  async function execute(kind: 'START' | 'CLAIM', serviceId: string): Promise<TechnicianExecutionSession> {
    if (!onlineNow()) throw new Error('Conéctate a internet para iniciar o recuperar el servicio.')
    if (action.value) throw new Error('Ya hay una operación en curso.')
    action.value = kind
    try {
      const current = caches.value[serviceId] ?? await loadTechnicianPackageCache(actorId(), serviceId)
      const packageValue = current?.package ?? await prepare(serviceId)
      const expectedVersion = kind === 'START' ? packageValue.service.version : null
      const previous = current?.pendingOperation
      const pending: TechnicianPendingOperation = previous?.kind === kind
        ? previous
        : { kind, requestId: crypto.randomUUID(), version: expectedVersion }
      await persistPackage(packageValue, { pendingOperation: pending })
      const deviceId = current?.lock?.deviceId ?? current?.deviceId ?? getTechnicianDeviceId()
      const session = kind === 'START'
        ? await startTechnicianService(serviceId, pending.requestId, deviceId, pending.version ?? packageValue.service.version)
        : await claimTechnicianService(serviceId, pending.requestId, deviceId)
      await persistPackage(session.package, { lock: session.lock, pendingOperation: null })
      const index = records.value.findIndex(item => item.id === serviceId)
      if (index >= 0) records.value.splice(index, 1, session.package.service)
      else records.value.push(session.package.service)
      records.value = sortTechnicianServices(records.value)
      currentFromCache.value = false
      packageError.value = ''
      return session
    } finally {
      action.value = null
    }
  }

  const start = (serviceId: string) => execute('START', serviceId)
  const claim = (serviceId: string) => execute('CLAIM', serviceId)

  return {
    records,
    caches,
    loading,
    refreshing,
    listError,
    usingCachedServices,
    currentServiceId,
    currentCache,
    currentPackage,
    packageLoading,
    packageError,
    currentFromCache,
    action,
    mutations,
    currentMutations,
    currentConflict,
    pendingSyncCount,
    syncing,
    hydrateCaches,
    loadServices,
    prepare,
    loadPackage,
    ensurePackage,
    start,
    claim,
    syncPending,
    applyVehicleDraft,
    applyVehicleCreation,
    confirmVehicleSelection,
    retryVehicleMutations,
    discardFailedVehicle,
    applySiteAreaCreation,
    discardSiteAreaCreationConflict,
    retrySiteAreaCreationConflict,
    applyAreaOrder,
    discardAreaOrderConflict,
    retryAreaOrderConflict,
    criterionConflict,
    applyCriterionEvaluation,
    discardCriterionEvaluationConflict,
    retryCriterionEvaluationConflict,
    areaAccessConflict,
    applyAreaAccess,
    discardAreaAccessConflict,
    retryAreaAccessConflict,
    deviceCreationMutation,
    applyDeviceCreation,
    discardDeviceCreationConflict,
    retryDeviceCreationConflict,
    findingMutation,
    applyFindingCreate,
    applyFindingStatus,
    discardFindingConflict,
    retryFindingConflict,
    deviceReviewMutation,
    applyDeviceReview,
    discardDeviceReviewConflict,
    retryDeviceReviewConflict,
    saveSignature,
    finalizeService,
    retryFinalize,
  }
})
