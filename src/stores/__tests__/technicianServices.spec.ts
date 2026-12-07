import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '@/services/servicesService'
import * as cacheService from '@/services/technicianPackageService'
import * as mutationService from '@/services/technicianMutationService'
import * as mediaService from '@/services/technicianMediaService'
import * as serviceMedia from '@/services/serviceMediaService'
import { ApiClientError } from '@/services/apiService'
import { useAuthStore } from '@/stores/auth'
import { useTechnicianServicesStore } from '@/stores/technicianServices'
import type { TechnicianExecutionSession, TechnicianMutation, TechnicianPackageCache, TechnicianServicePackage, TechnicianServiceSummary } from '@/types/technicianServices'

vi.mock('@/services/servicesService', () => ({
  fetchTechnicianServices: vi.fn<typeof api.fetchTechnicianServices>(),
  fetchTechnicianPackage: vi.fn<typeof api.fetchTechnicianPackage>(),
  startTechnicianService: vi.fn<typeof api.startTechnicianService>(),
  createTechnicianVehicle: vi.fn<typeof api.createTechnicianVehicle>(),
  saveTechnicianVehicleSelection: vi.fn<typeof api.saveTechnicianVehicleSelection>(),
  claimTechnicianService: vi.fn<typeof api.claimTechnicianService>(),
  createTechnicianSiteArea: vi.fn<typeof api.createTechnicianSiteArea>(),
  saveTechnicianAreaOrder: vi.fn<typeof api.saveTechnicianAreaOrder>(),
  saveTechnicianCriterionEvaluation: vi.fn<typeof api.saveTechnicianCriterionEvaluation>(),
  saveTechnicianAreaAccess: vi.fn<typeof api.saveTechnicianAreaAccess>(),
  createTechnicianDevice: vi.fn<typeof api.createTechnicianDevice>(),
  saveTechnicianDeviceReview: vi.fn<typeof api.saveTechnicianDeviceReview>(),
  createTechnicianFinding: vi.fn<typeof api.createTechnicianFinding>(),
  saveTechnicianFindingStatus: vi.fn<typeof api.saveTechnicianFindingStatus>(),
  finalizeTechnicianService: vi.fn<typeof api.finalizeTechnicianService>(),
}))
vi.mock('@/services/technicianMediaService', () => ({
  saveTechnicianMedia: vi.fn<typeof mediaService.saveTechnicianMedia>(),
  loadTechnicianMedia: vi.fn<typeof mediaService.loadTechnicianMedia>(),
  deleteTechnicianMedia: vi.fn<typeof mediaService.deleteTechnicianMedia>(),
}))
vi.mock('@/services/serviceMediaService', () => ({
  uploadTechnicianCriterionEvidence: vi.fn<typeof serviceMedia.uploadTechnicianCriterionEvidence>(),
  deleteTechnicianCriterionEvidence: vi.fn<typeof serviceMedia.deleteTechnicianCriterionEvidence>(),
  uploadTechnicianAreaPhoto: vi.fn<typeof serviceMedia.uploadTechnicianAreaPhoto>(),
  deleteTechnicianAreaPhoto: vi.fn<typeof serviceMedia.deleteTechnicianAreaPhoto>(),
  uploadTechnicianDevicePhoto: vi.fn<typeof serviceMedia.uploadTechnicianDevicePhoto>(),
  deleteTechnicianDevicePhoto: vi.fn<typeof serviceMedia.deleteTechnicianDevicePhoto>(),
  uploadTechnicianFindingEvidence: vi.fn<typeof serviceMedia.uploadTechnicianFindingEvidence>(),
  deleteTechnicianFindingEvidence: vi.fn<typeof serviceMedia.deleteTechnicianFindingEvidence>(),
  uploadTechnicianSignature: vi.fn<typeof serviceMedia.uploadTechnicianSignature>(),
}))
vi.mock('@/services/technicianPackageService', () => ({
  getTechnicianDeviceId: vi.fn<typeof cacheService.getTechnicianDeviceId>(),
  restoreTechnicianDeviceIdFromCaches: vi.fn<typeof cacheService.restoreTechnicianDeviceIdFromCaches>(),
  listTechnicianPackageCaches: vi.fn<typeof cacheService.listTechnicianPackageCaches>(),
  loadTechnicianPackageCache: vi.fn<typeof cacheService.loadTechnicianPackageCache>(),
  saveTechnicianPackageCache: vi.fn<typeof cacheService.saveTechnicianPackageCache>(),
}))
vi.mock('@/services/technicianMutationService', () => ({
  listTechnicianMutations: vi.fn<typeof mutationService.listTechnicianMutations>(),
  saveTechnicianMutation: vi.fn<typeof mutationService.saveTechnicianMutation>(),
  deleteTechnicianMutation: vi.fn<typeof mutationService.deleteTechnicianMutation>(),
  replaceTechnicianMutation: vi.fn<typeof mutationService.replaceTechnicianMutation>(),
}))

let mutationRecords: TechnicianMutation[] = []

const actorId = '10000000-0000-4000-8000-000000000001'
const serviceId = '10000000-0000-4000-8000-000000000002'
const deviceId = '10000000-0000-4000-8000-000000000003'
const lockToken = '10000000-0000-4000-8000-000000000004'
const areaIds = ['10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000006']
const criterionId = '10000000-0000-4000-8000-000000000007'
const serviceDeviceId = '10000000-0000-4000-8000-000000000008'
const permanentDeviceId = '10000000-0000-4000-8000-000000000009'
const summary = (estado: TechnicianServiceSummary['estado'] = 'PROGRAMADO'): TechnicianServiceSummary => ({
  id: serviceId,
  solicitud: 'SR-0101',
  tipoServicio: 'PRINCIPAL',
  estado,
  version: estado === 'PROGRAMADO' ? 1 : 2,
  inicioProgramado: '2026-10-07T14:00:00Z',
  finProgramado: '2026-10-07T15:30:00Z',
  inicioReal: estado === 'PROGRAMADO' ? null : '2026-10-07T13:30:00Z',
  clienteNombre: 'Cliente de prueba',
  sedeNombre: 'Sede de prueba',
  contactoPrincipalNombre: 'Contacto real de la sede',
  contactoPrincipalCorreo: 'contacto@example.invalid',
  direccion: 'Dirección sintética',
  autoPrepareEligible: estado === 'EN_PROCESO',
})
const servicePackage = (estado: TechnicianServiceSummary['estado'] = 'PROGRAMADO'): TechnicianServicePackage => ({
  service: summary(estado),
  frozen: estado !== 'PROGRAMADO',
  serverNow: '2026-10-07T13:30:00Z',
  canStart: estado === 'PROGRAMADO',
  startAvailableAt: '2026-10-07T13:00:00Z',
  products: [],
  areaCriteriaCatalog: [
    { id: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false },
    { id: '10000000-0000-4000-8000-000000000033', nombre: 'Control perimetral', soloAreaExterna: true },
  ],
  deviceTypes: [{ codigo: 'TRAMPA', nombre: 'Trampa', clasificacion: 'RASTREROS', plagas: [{ codigo: 'CUCARACHA', nombre: 'Cucaracha' }] }],
  areas: [],
  vehiclesEnabled: false,
  vehicles: [],
  attendedVehicleIds: null,
  signatures: { technicianStoragePath: null, technicianUserId: null, clientStoragePath: null, clientName: null, clientSignedAt: null },
})
const cache = (): TechnicianPackageCache => ({
  schemaVersion: 1,
  actorId,
  serviceId,
  deviceId,
  savedAt: '2026-10-07T13:30:00Z',
  package: servicePackage(),
  lock: null,
  pendingOperation: null,
})
const executionCache = (): TechnicianPackageCache => ({
  ...cache(),
  package: {
    ...servicePackage('EN_PROCESO'),
    areas: areaIds.map((id, position) => ({
      id,
      areaId: id,
      nombre: position ? 'Bodega' : 'Cocina',
      esExterna: false,
      posicionInicial: position,
      posicionRecorrido: position,
      sinAcceso: false,
      sinAccesoDescripcion: null,
      sinAccesoFotoStoragePath: null,
      version: 1,
      criterios: position ? [] : [{ id: criterionId, criterioId: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false, evaluacion: null, observacion: null, evidenciasStoragePaths: [], version: 1 }],
      dispositivos: position ? [] : [{
        id: serviceDeviceId,
        dispositivoId: permanentDeviceId,
        numero: 'D-01',
        ubicacion: 'Bajo mesón',
        tipoCodigo: 'TRAMPA_ADHESIVA',
        tipoNombre: 'Trampa adhesiva',
        clasificacion: 'RASTREROS',
        plagas: [{ codigo: 'CUCARACHA', nombre: 'Cucaracha' }],
        estadoAnterior: 'ACTIVO',
        creadoDuranteServicio: false,
        revisado: false,
        revision: null,
      }],
      hallazgos: [],
    })),
  },
  lock: { token: lockToken, deviceId, acquiredAt: '2026-10-07T13:30:00Z' },
})

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  useAuthStore().user = { id: actorId, nombreCompleto: 'Técnico', correoGoogle: 'tecnico@example.invalid', esAdmin: false, esTecnico: true, rolActivo: 'TECNICO', requiereSeleccionRol: false }
  vi.mocked(cacheService.getTechnicianDeviceId).mockReturnValue(deviceId)
  vi.mocked(cacheService.restoreTechnicianDeviceIdFromCaches).mockImplementation(() => {})
  vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([])
  vi.mocked(cacheService.loadTechnicianPackageCache).mockResolvedValue(null)
  vi.mocked(cacheService.saveTechnicianPackageCache).mockResolvedValue()
  mutationRecords = []
  vi.mocked(mutationService.listTechnicianMutations).mockImplementation(async (_actorId, selectedServiceId) => mutationRecords.filter(item => !selectedServiceId || item.serviceId === selectedServiceId))
  vi.mocked(mutationService.saveTechnicianMutation).mockImplementation(async value => {
    mutationRecords = [...mutationRecords.filter(item => item.requestId !== value.requestId), structuredClone(value)]
  })
  vi.mocked(mutationService.deleteTechnicianMutation).mockImplementation(async value => {
    mutationRecords = mutationRecords.filter(item => item.requestId !== value.requestId)
  })
  vi.mocked(mutationService.replaceTechnicianMutation).mockImplementation(async (previous, value, superseded = []) => {
    mutationRecords = [...mutationRecords.filter(item => ![previous, ...superseded].some(old => old.requestId === item.requestId)), structuredClone(value)]
  })
  vi.mocked(mediaService.saveTechnicianMedia).mockResolvedValue()
  vi.mocked(mediaService.loadTechnicianMedia).mockResolvedValue(null)
  vi.mocked(mediaService.deleteTechnicianMedia).mockResolvedValue()
  vi.mocked(serviceMedia.deleteTechnicianAreaPhoto).mockResolvedValue()
  vi.mocked(serviceMedia.deleteTechnicianCriterionEvidence).mockResolvedValue()
  vi.mocked(serviceMedia.deleteTechnicianDevicePhoto).mockResolvedValue()
  vi.mocked(serviceMedia.deleteTechnicianFindingEvidence).mockResolvedValue()
})

describe('technician services vehicle checklist', () => {
  const plateId = '10000000-0000-4000-8000-000000000040'
  const serverId = '10000000-0000-4000-8000-000000000041'

  function fleetCache(): TechnicianPackageCache {
    const prepared = executionCache()
    prepared.package.vehiclesEnabled = true
    prepared.package.vehicles = [{ id: plateId, placa: 'ABC123', activo: true }]
    prepared.package.attendedVehicleIds = null
    return prepared
  }

  it('persists each tap locally and confirms one selection operation, not one request per vehicle', async () => {
    const prepared = fleetCache()
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    const store = useTechnicianServicesStore()
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    await store.ensurePackage(serviceId)
    await store.applyVehicleDraft(serviceId, [plateId])
    expect(store.currentPackage?.vehicleDraftIds).toEqual([plateId])
    expect(mutationRecords).toHaveLength(0)
    expect(await store.confirmVehicleSelection(serviceId)).toBe('pending')
    expect(store.currentPackage?.attendedVehicleIds).toEqual([plateId])
    expect(mutationRecords).toMatchObject([{ kind: 'VEHICLE_SELECTION', status: 'PENDING', selectedIds: [plateId] }])
    expect(api.saveTechnicianVehicleSelection).not.toHaveBeenCalled()

    vi.mocked(api.saveTechnicianVehicleSelection).mockResolvedValue({ attendedVehicleIds: [plateId] })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(api.saveTechnicianVehicleSelection).toHaveBeenCalledTimes(1)
    expect(store.currentPackage?.attendedVehicleIds).toEqual([plateId])
    expect(mutationRecords).toHaveLength(0)
  })

  it('remaps an offline provisional plate to the existing site record before syncing its selection', async () => {
    const prepared = fleetCache()
    prepared.package.vehicles = []
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyVehicleCreation(serviceId, 'abc123')).toBe('pending')
    const provisional = store.currentPackage!.vehicles[0]!.id
    expect(store.currentPackage?.vehicleDraftIds).toEqual([provisional])
    expect(await store.confirmVehicleSelection(serviceId)).toBe('pending')
    expect(mutationRecords.map(item => item.kind)).toEqual(['VEHICLE_CREATE', 'VEHICLE_SELECTION'])

    vi.mocked(api.createTechnicianVehicle).mockResolvedValue({
      vehicle: { id: serverId, placa: 'ABC123', activo: true }, created: false,
    })
    vi.mocked(api.saveTechnicianVehicleSelection).mockResolvedValue({ attendedVehicleIds: [serverId] })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(api.saveTechnicianVehicleSelection).toHaveBeenCalledWith(
      serviceId, expect.any(String), deviceId, lockToken, [serverId],
    )
    expect(store.currentPackage?.vehicles).toEqual([{ id: serverId, placa: 'ABC123', activo: true }])
    expect(store.currentPackage?.attendedVehicleIds).toEqual([serverId])
    expect(mutationRecords).toHaveLength(0)
  })
})

describe('technician services state', () => {
  it('loads assigned services from the dedicated technician API', async () => {
    vi.mocked(api.fetchTechnicianServices).mockResolvedValue([summary()])
    const store = useTechnicianServicesStore()
    await store.loadServices()
    expect(store.records).toHaveLength(1)
    expect(store.usingCachedServices).toBe(false)
  })

  it('uses only prepared packages when the phone is offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([cache()])
    const store = useTechnicianServicesStore()
    await store.loadServices()
    expect(store.records[0]?.id).toBe(serviceId)
    expect(store.usingCachedServices).toBe(true)
    expect(api.fetchTechnicianServices).not.toHaveBeenCalled()
  })

  it('persists the idempotent start before calling the server and replaces it with the execution lock', async () => {
    vi.mocked(api.fetchTechnicianPackage).mockResolvedValue(servicePackage())
    const session: TechnicianExecutionSession = {
      package: servicePackage('EN_PROCESO'),
      lock: { token: '10000000-0000-4000-8000-000000000004', deviceId, acquiredAt: '2026-10-07T13:30:00Z' },
    }
    vi.mocked(api.startTechnicianService).mockResolvedValue(session)
    const store = useTechnicianServicesStore()
    await store.prepare(serviceId)
    await store.start(serviceId)
    const saved = vi.mocked(cacheService.saveTechnicianPackageCache).mock.calls.map(call => call[0])
    expect(saved.some(item => item.pendingOperation?.kind === 'START')).toBe(true)
    expect(saved[saved.length - 1]).toMatchObject({ lock: session.lock, pendingOperation: null })
    expect(store.currentPackage?.service.estado).toBe('EN_PROCESO')
  })

  it('recovers an execution lock when returning on the original phone', async () => {
    const prepared = { ...executionCache(), lock: null }
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    vi.mocked(cacheService.getTechnicianDeviceId).mockReturnValue('10000000-0000-4000-8000-000000000099')
    vi.mocked(api.fetchTechnicianPackage).mockResolvedValue(servicePackage('EN_PROCESO'))
    const session: TechnicianExecutionSession = {
      package: servicePackage('EN_PROCESO'),
      lock: { token: lockToken, deviceId, acquiredAt: '2026-10-07T13:30:00Z' },
    }
    vi.mocked(api.claimTechnicianService).mockResolvedValue(session)

    const store = useTechnicianServicesStore()
    await store.loadPackage(serviceId)

    expect(cacheService.restoreTechnicianDeviceIdFromCaches).toHaveBeenCalledWith([prepared])
    expect(api.claimTechnicianService).toHaveBeenCalledWith(serviceId, expect.any(String), deviceId)
    expect(store.currentCache).toMatchObject({ deviceId, lock: session.lock, pendingOperation: null })
    expect(vi.mocked(cacheService.saveTechnicianPackageCache).mock.lastCall?.[0].deviceId).toBe(deviceId)
  })

  it('retains a saved lock on refresh without trying to acquire a new one', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.fetchTechnicianPackage).mockResolvedValue(servicePackage('EN_PROCESO'))
    const store = useTechnicianServicesStore()

    await store.loadPackage(serviceId)

    expect(store.currentCache?.lock).toMatchObject({ token: lockToken, deviceId })
    expect(api.claimTechnicianService).not.toHaveBeenCalled()
  })

  it('does not replace another device lock during automatic recovery', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([{ ...executionCache(), lock: null }])
    vi.mocked(api.fetchTechnicianPackage).mockResolvedValue(servicePackage('EN_PROCESO'))
    vi.mocked(api.claimTechnicianService).mockRejectedValue(new ApiClientError('Servicio ocupado', 409, 'SERVICE_LOCKED'))
    const store = useTechnicianServicesStore()

    await store.loadPackage(serviceId)

    expect(store.currentCache?.lock).toBeNull()
    expect(store.packageError).toContain('No pudimos confirmar el acceso')
    expect(store.currentPackage?.service.estado).toBe('EN_PROCESO')
  })

  it('only recovers automatically when there was prior local execution', async () => {
    vi.mocked(api.fetchTechnicianPackage).mockResolvedValue(servicePackage('EN_PROCESO'))
    const store = useTechnicianServicesStore()

    await store.loadPackage(serviceId)

    expect(api.claimTechnicianService).not.toHaveBeenCalled()
    expect(store.currentCache?.lock).toBeNull()
  })

  it('creates an Area belonging to the Sede offline and syncs before evaluating it', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const created = await store.applySiteAreaCreation(serviceId, { nombre: 'Almacén', esExterna: false })
    expect(created.status).toBe('pending')
    const siteAreaCreation = mutationRecords.find(
      (item): item is Extract<TechnicianMutation, { kind: 'AREA_CREATE' }> => item.kind === 'AREA_CREATE')!
    expect(siteAreaCreation.areaId).not.toBe(created.serviceAreaId)
    expect(siteAreaCreation).toMatchObject({ nombre: 'Almacén', esExterna: false, status: 'PENDING' })
    const area = store.currentPackage!.areas.find(item => item.id === created.serviceAreaId)!
    expect(area).toMatchObject({
      areaId: siteAreaCreation.areaId, nombre: 'Almacén', creacionPendiente: true,
      criterios: [{ criterioId: criterionId, nombre: 'Orden y aseo', evaluacion: null }],
    })
    await store.applyCriterionEvaluation(serviceId, area.id, area.criterios[0]!.id, 'NC', 'Se requiere limpieza.')
    expect(mutationRecords.map(item => item.kind)).toEqual(['AREA_CREATE', 'CRITERION_EVALUATION'])
    expect(api.createTechnicianSiteArea).not.toHaveBeenCalled()
    vi.mocked(api.createTechnicianSiteArea).mockImplementation(async () => ({
      area: { ...area, creacionPendiente: false },
    }))
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockResolvedValue({
      criterion: { ...area.criterios[0]!, evaluacion: 'NC', observacion: 'Se requiere limpieza.', version: 2 },
      removedEvidenceStoragePaths: [],
    })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(api.createTechnicianSiteArea).toHaveBeenCalledWith(serviceId,
      siteAreaCreation.requestId, deviceId, lockToken, siteAreaCreation.areaId,
      created.serviceAreaId, { nombre: 'Almacén', esExterna: false },
      [{ id: area.criterios[0]!.id, criterioId: criterionId }])
    expect(api.saveTechnicianCriterionEvaluation).toHaveBeenCalledWith(serviceId,
      expect.any(String), deviceId, lockToken, area.criterios[0]!.id, 1, 'NC', 'Se requiere limpieza.', [])
    expect(store.currentPackage!.areas.find(item => item.id === created.serviceAreaId))
      .toMatchObject({ creacionPendiente: false, criterios: [{ evaluacion: 'NC', version: 2 }] })
    expect(store.pendingSyncCount).toBe(0)
  })

  it('rejects another Area with an existing name in the prepared Sede visit', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    await expect(store.applySiteAreaCreation(serviceId, { nombre: 'cocina', esExterna: false }))
      .rejects.toThrow('ya está en el recorrido')
  })

  it('keeps duplicate-name creation conflicts local and allows discarding without altering the Sede', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.createTechnicianSiteArea).mockRejectedValue(
      new ApiClientError('Esta Área ya existe en la Sede.', 409, 'SITE_AREA_EXISTS'))
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const created = await store.applySiteAreaCreation(serviceId, { nombre: 'Nuevo patio', esExterna: true })
    expect(created.status).toBe('conflict')
    const newArea = store.currentPackage!.areas.find(item => item.id === created.serviceAreaId)!
    expect(newArea.criterios).toHaveLength(2)
    expect(mutationRecords[0]).toMatchObject({ kind: 'AREA_CREATE', status: 'CONFLICT' })
    await store.discardSiteAreaCreationConflict(serviceId, created.serviceAreaId)
    expect(store.currentPackage!.areas.map(area => area.id)).toEqual(areaIds)
    expect(mutationRecords).toHaveLength(0)
  })

  it('applies an offline area order durably without calling the API', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyAreaOrder(serviceId, [...areaIds].reverse())).toBe('pending')
    expect(store.currentPackage?.areas.map(area => area.id)).toEqual([...areaIds].reverse())
    expect(store.pendingSyncCount).toBe(1)
    expect(api.saveTechnicianAreaOrder).not.toHaveBeenCalled()
  })

  it('synchronizes the queued order and applies definitive versions', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.saveTechnicianAreaOrder).mockResolvedValue({ areas: [
      { id: areaIds[1]!, posicionRecorrido: 0, version: 2 },
      { id: areaIds[0]!, posicionRecorrido: 1, version: 2 },
    ] })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyAreaOrder(serviceId, [...areaIds].reverse())).toBe('synced')
    expect(store.pendingSyncCount).toBe(0)
    expect(store.currentPackage?.areas.map(area => [area.id, area.version])).toEqual([[areaIds[1], 2], [areaIds[0], 2]])
  })

  it('persists a criterion evaluation offline and synchronizes its definitive version', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockResolvedValue({ criterion: {
      id: criterionId, criterioId: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false, evaluacion: 'CP', observacion: 'Mejora pendiente', evidenciasStoragePaths: [], version: 2,
    }, removedEvidenceStoragePaths: [] })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'CP', 'Mejora pendiente')).toBe('synced')
    expect(store.currentPackage?.areas[0]?.criterios[0]).toMatchObject({ evaluacion: 'CP', observacion: 'Mejora pendiente', version: 2 })
    expect(store.pendingSyncCount).toBe(0)
    expect(api.saveTechnicianCriterionEvaluation).toHaveBeenCalledWith(serviceId, expect.any(String), deviceId, lockToken, criterionId, 1, 'CP', 'Mejora pendiente', [])
  })

  it('replays an unconfirmed criterion write with the same request ID when the network recovers', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockRejectedValueOnce(
      new ApiClientError('No pudimos confirmar si se guardó la operación.', 0, 'MUTATION_UNCONFIRMED'))
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'NC', 'Limpieza requerida')).toBe('pending')
    const requestId = mutationRecords[0]!.requestId
    expect(mutationRecords[0]).toMatchObject({ status: 'SENDING', requestId })
    expect(store.pendingSyncCount).toBe(1)
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockResolvedValue({ criterion: {
      id: criterionId, criterioId: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false,
      evaluacion: 'NC', observacion: 'Limpieza requerida', evidenciasStoragePaths: [], version: 2,
    }, removedEvidenceStoragePaths: [] })
    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(vi.mocked(api.saveTechnicianCriterionEvaluation).mock.calls.map(call => call[1])).toEqual([requestId, requestId])
    expect(mutationRecords).toHaveLength(0)
    expect(store.currentPackage?.areas[0]?.criterios[0]).toMatchObject({ evaluacion: 'NC', version: 2 })
  })

  it('keeps a criterion response in the shared queue while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'NC', 'Limpieza requerida')).toBe('pending')
    expect(store.currentPackage?.areas[0]?.criterios[0]).toMatchObject({ evaluacion: 'NC', observacion: 'Limpieza requerida' })
    expect(mutationRecords[0]).toMatchObject({ kind: 'CRITERION_EVALUATION', criterionId, status: 'PENDING' })
    expect(api.saveTechnicianCriterionEvaluation).not.toHaveBeenCalled()
  })

  it('keeps criterion evidence offline and uploads it when connection returns', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const photo = new File(['photo'], 'criterio.jpg', { type: 'image/jpeg' })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'NC', 'Evidencia', [photo])).toBe('pending')
    expect(mediaService.saveTechnicianMedia).toHaveBeenCalledWith(expect.objectContaining({ serviceId, areaId: areaIds[0], criterionId, file: photo }))
    expect(mutationRecords[0]).toMatchObject({ kind: 'CRITERION_EVALUATION', evidences: [{ storagePath: null }] })

    const mediaId = (mutationRecords[0] as Extract<TechnicianMutation, { kind: 'CRITERION_EVALUATION' }>).evidences[0]!.mediaId
    vi.mocked(mediaService.loadTechnicianMedia).mockResolvedValue({
      schemaVersion: 1, id: mediaId, actorId, serviceId, areaId: areaIds[0], criterionId,
      fileName: photo.name, contentType: photo.type, size: photo.size, lastModified: photo.lastModified, file: photo, savedAt: '2026-10-07T13:30:00Z',
    })
    const storagePath = `services/${serviceId}/criteria/${criterionId}/evidence/photo.jpg`
    vi.mocked(serviceMedia.uploadTechnicianCriterionEvidence).mockResolvedValue(storagePath)
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockResolvedValue({ criterion: {
      id: criterionId, criterioId: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false, evaluacion: 'NC', observacion: 'Evidencia', evidenciasStoragePaths: [storagePath], version: 2,
    }, removedEvidenceStoragePaths: [] })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })

    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(serviceMedia.uploadTechnicianCriterionEvidence).toHaveBeenCalledWith(serviceId, criterionId, deviceId, lockToken, photo)
    expect(api.saveTechnicianCriterionEvaluation).toHaveBeenCalledWith(serviceId, expect.any(String), deviceId, lockToken, criterionId, 1, 'NC', 'Evidencia', [storagePath])
    expect(mediaService.deleteTechnicianMedia).toHaveBeenCalledWith(actorId, mediaId)
    expect(store.currentPackage?.areas[0]?.criterios[0]?.evidenciasStoragePaths).toEqual([storagePath])
  })

  it('preserves an area access exception and its photo while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const photo = new File(['photo'], 'sin-acceso.jpg', { type: 'image/jpeg' })
    expect(await store.applyAreaAccess(serviceId, areaIds[0]!, true, 'Puerta cerrada', photo)).toBe('pending')
    expect(mutationRecords[0]).toMatchObject({ kind: 'AREA_ACCESS', areaId: areaIds[0], withoutAccess: true, description: 'Puerta cerrada', status: 'PENDING' })
    expect(mediaService.saveTechnicianMedia).toHaveBeenCalledWith(expect.objectContaining({ serviceId, areaId: areaIds[0], file: photo }))
    expect(store.currentPackage?.areas[0]).toMatchObject({ sinAcceso: true, sinAccesoDescripcion: 'Puerta cerrada' })
    expect(store.currentPackage?.areas[0]?.sinAccesoFotoLocalId).toEqual(expect.any(String))
    expect(api.saveTechnicianAreaAccess).not.toHaveBeenCalled()
  })

  it('keeps two no-access photos offline and syncs both without losing either', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const photos = [new File(['first'], 'puerta.jpg', { type: 'image/jpeg' }), new File(['second'], 'cerradura.jpg', { type: 'image/jpeg' })]
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyAreaAccess(serviceId, areaIds[0]!, true, 'Acceso cerrado', photos)).toBe('pending')
    expect(store.currentPackage?.areas[0]?.sinAccesoEvidenciasLocalIds).toHaveLength(2)
    const localIds = store.currentPackage?.areas[0]?.sinAccesoEvidenciasLocalIds ?? []
    expect(new Set(localIds).size).toBe(2)
    expect(mediaService.saveTechnicianMedia).toHaveBeenCalledTimes(2)

    vi.mocked(mediaService.loadTechnicianMedia).mockImplementation(async (_actor, mediaId) => {
      const position = localIds.indexOf(mediaId)
      const file = photos[position]!
      return { schemaVersion: 1, id: mediaId, actorId, serviceId, areaId: areaIds[0]!,
        fileName: file.name, contentType: file.type, size: file.size,
        lastModified: file.lastModified, file, savedAt: '2026-10-07T13:30:00Z' }
    })
    const paths = photos.map((_, index) => `services/${serviceId}/areas/${areaIds[0]}/no-access/photo-${index}.jpg`)
    vi.mocked(serviceMedia.uploadTechnicianAreaPhoto).mockResolvedValueOnce(paths[0]!).mockResolvedValueOnce(paths[1]!)
    vi.mocked(api.saveTechnicianAreaAccess).mockResolvedValue({ area: {
      id: areaIds[0]!, sinAcceso: true, sinAccesoDescripcion: 'Acceso cerrado',
      sinAccesoFotoStoragePath: paths[0]!, sinAccesoEvidenciasStoragePaths: paths, version: 2,
    } })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(api.saveTechnicianAreaAccess).toHaveBeenCalledWith(serviceId, areaIds[0], expect.any(String),
      deviceId, lockToken, 1, true, 'Acceso cerrado', paths[0], paths)
    expect(store.currentPackage?.areas[0]?.sinAccesoEvidenciasStoragePaths).toEqual(paths)
    expect(store.currentPackage?.areas[0]?.sinAccesoEvidenciasLocalIds).toEqual([])
    expect(mediaService.deleteTechnicianMedia).toHaveBeenCalledTimes(2)
  })

  it('uploads and synchronizes an area access photo before saving the exception', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const photo = new File(['photo'], 'sin-acceso.jpg', { type: 'image/jpeg' })
    vi.mocked(mediaService.loadTechnicianMedia).mockImplementation(async (_actor, mediaId) => ({
      schemaVersion: 1, id: mediaId, actorId, serviceId, areaId: areaIds[0]!, fileName: photo.name, contentType: photo.type,
      size: photo.size, lastModified: photo.lastModified, file: photo, savedAt: '2026-10-07T13:30:00Z',
    }))
    const storagePath = `services/${serviceId}/areas/${areaIds[0]}/no-access/photo.jpg`
    vi.mocked(serviceMedia.uploadTechnicianAreaPhoto).mockResolvedValue(storagePath)
    vi.mocked(api.saveTechnicianAreaAccess).mockResolvedValue({ area: {
      id: areaIds[0]!, sinAcceso: true, sinAccesoDescripcion: 'Puerta cerrada', sinAccesoFotoStoragePath: storagePath, version: 2,
    } })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyAreaAccess(serviceId, areaIds[0]!, true, 'Puerta cerrada', photo)).toBe('synced')
    expect(serviceMedia.uploadTechnicianAreaPhoto).toHaveBeenCalledWith(serviceId, areaIds[0], deviceId, lockToken, photo)
    expect(api.saveTechnicianAreaAccess).toHaveBeenCalledWith(serviceId, areaIds[0], expect.any(String), deviceId, lockToken, 1, true, 'Puerta cerrada', storagePath, [storagePath])
    expect(mediaService.deleteTechnicianMedia).toHaveBeenCalled()
    expect(store.currentPackage?.areas[0]).toMatchObject({ sinAcceso: true, sinAccesoFotoStoragePath: storagePath, sinAccesoFotoLocalId: null, version: 2 })
    expect(store.pendingSyncCount).toBe(0)
  })

  it('preserves a device review and its condition photo while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const photo = new File(['photo'], 'dano.jpg', { type: 'image/jpeg' })
    expect(await store.applyDeviceReview(serviceId, areaIds[0]!, serviceDeviceId, {
      estadoObservado: 'DANADO', capturas: [{ plagaCodigo: 'CUCARACHA', cantidad: 2 }],
      consumo: 'Parcial', productoQuimico: '', antidoto: '', observaciones: 'Base desprendida',
    }, photo)).toBe('pending')
    expect(mutationRecords[0]).toMatchObject({ kind: 'DEVICE_REVIEW', serviceDeviceId, estadoObservado: 'DANADO', version: 0, status: 'PENDING' })
    expect(mediaService.saveTechnicianMedia).toHaveBeenCalledWith(expect.objectContaining({ serviceId, areaId: areaIds[0], serviceDeviceId, file: photo }))
    expect(store.currentPackage?.areas[0]?.dispositivos[0]).toMatchObject({ revisado: true, revision: { estadoObservado: 'DANADO' } })
    expect(api.saveTechnicianDeviceReview).not.toHaveBeenCalled()
  })

  it('keeps an optional monitoring-point photo even when the trap state does not require evidence', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const photo = new File(['photo'], 'puesto.jpg', { type: 'image/jpeg' })
    expect(await store.applyDeviceReview(serviceId, areaIds[0]!, serviceDeviceId, {
      estadoObservado: 'ACTIVO', capturas: [], consumo: '', productoQuimico: '', antidoto: '', observaciones: '',
    }, photo)).toBe('pending')
    expect(mutationRecords[0]).toMatchObject({ kind: 'DEVICE_REVIEW', serviceDeviceId, photoMediaId: expect.any(String) })
    expect(mediaService.saveTechnicianMedia).toHaveBeenCalledWith(expect.objectContaining({ serviceId, areaId: areaIds[0], serviceDeviceId, file: photo }))
    expect(store.currentPackage?.areas[0]?.dispositivos[0]?.revision?.fotoLocalId).toEqual(expect.any(String))
  })

  it('creates a permanent device locally while offline and queues it before its review', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyDeviceCreation(serviceId, areaIds[0]!, {
      tipoCodigo: 'TRAMPA', ubicacion: '',
    })).toBe('pending')
    expect(mutationRecords[0]).toMatchObject({ kind: 'DEVICE_CREATE', areaId: areaIds[0], ubicacion: '', status: 'PENDING' })
    expect(mutationRecords[0]).not.toHaveProperty('numero')
    expect(store.currentPackage?.areas[0]?.dispositivos[1]).toMatchObject({
      numero: '', tipoNombre: 'Trampa', creadoDuranteServicio: true, creacionPendiente: true,
    })
    expect(api.createTechnicianDevice).not.toHaveBeenCalled()
  })

  it('preserves a new finding and all its evidence while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const files = [
      new File(['photo-1'], 'hallazgo-1.jpg', { type: 'image/jpeg' }),
      new File(['photo-2'], 'hallazgo-2.png', { type: 'image/png' }),
    ]
    const input = {
      descripcion: 'Abertura junto al muro', recomendacionAccion: 'Sellar el paso',
    }
    await expect(store.applyFindingCreate(serviceId, areaIds[0]!, input, [])).rejects.toThrow('Adjunta una foto')
    expect(mutationRecords).toHaveLength(0)
    expect(await store.applyFindingCreate(serviceId, areaIds[0]!, input, files)).toBe('pending')
    expect(mutationRecords[0]).toMatchObject({ kind: 'FINDING_CREATE', areaId: areaIds[0], status: 'PENDING', evidences: [{ storagePath: null }, { storagePath: null }] })
    expect(mutationRecords[0]).not.toHaveProperty('responsableNombre')
    expect(mutationRecords[0]).not.toHaveProperty('responsableCorreo')
    expect(mediaService.saveTechnicianMedia).toHaveBeenCalledTimes(2)
    expect(store.currentPackage?.areas[0]?.hallazgos[0]).toMatchObject({
      descripcion: 'Abertura junto al muro', estado: 'ABIERTO',
      responsableNombre: 'Contacto real de la sede', responsableCorreo: 'contacto@example.invalid',
      evidenciasAperturaLocalIds: [expect.any(String), expect.any(String)],
    })
    expect(api.createTechnicianFinding).not.toHaveBeenCalled()
  })

  it('queues a later-service finding closure with mandatory evidence while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    const prepared = executionCache()
    const findingId = '10000000-0000-4000-8000-000000000011'
    prepared.package.areas[0]!.hallazgos = [{
      id: findingId, servicioAperturaId: '10000000-0000-4000-8000-000000000012', fechaApertura: '2026-09-07T14:00:00Z',
      descripcion: 'Abertura junto al muro', recomendacionAccion: 'Sellar el paso', evidenciasAperturaStoragePaths: [],
      estado: 'EN_PROCESO', responsableNombre: 'Mantenimiento', responsableCorreo: null, servicioCierreId: null,
      fechaCierre: null, evidenciasCierreStoragePaths: [], observacionCierre: null, version: 2,
    }]
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    await expect(store.applyFindingStatus(serviceId, areaIds[0]!, findingId, { estado: 'CERRADO', observacionCierre: 'Paso sellado' }, [])).rejects.toThrow('evidencia')
    const photo = new File(['closed'], 'cierre.jpg', { type: 'image/jpeg' })
    expect(await store.applyFindingStatus(serviceId, areaIds[0]!, findingId, { estado: 'CERRADO', observacionCierre: 'Paso sellado' }, [photo])).toBe('pending')
    expect(mutationRecords[0]).toMatchObject({ kind: 'FINDING_STATUS', findingId, estado: 'CERRADO', version: 2, status: 'PENDING' })
    expect(store.currentPackage?.areas[0]?.hallazgos[0]).toMatchObject({ estado: 'CERRADO', servicioCierreId: serviceId, observacionCierre: 'Paso sellado' })
  })

  it('uploads and synchronizes a device condition photo before saving the review', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const photo = new File(['photo'], 'dano.jpg', { type: 'image/jpeg' })
    vi.mocked(mediaService.loadTechnicianMedia).mockImplementation(async (_actor, mediaId) => ({
      schemaVersion: 1, id: mediaId, actorId, serviceId, areaId: areaIds[0]!, serviceDeviceId,
      fileName: photo.name, contentType: photo.type, size: photo.size, lastModified: photo.lastModified,
      file: photo, savedAt: '2026-10-07T13:30:00Z',
    }))
    const storagePath = `services/${serviceId}/devices/${serviceDeviceId}/review/photo.jpg`
    vi.mocked(serviceMedia.uploadTechnicianDevicePhoto).mockResolvedValue(storagePath)
    vi.mocked(api.saveTechnicianDeviceReview).mockResolvedValue({ review: {
      id: '10000000-0000-4000-8000-000000000010', estadoObservado: 'DANADO',
      capturas: [{ plagaCodigo: 'CUCARACHA', plagaNombreSnapshot: 'Cucaracha', cantidad: 2 }],
      consumo: '', productoQuimico: '', antidoto: '', observaciones: 'Base desprendida',
      fotoStoragePath: storagePath, version: 1,
    } })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyDeviceReview(serviceId, areaIds[0]!, serviceDeviceId, {
      estadoObservado: 'DANADO', capturas: [{ plagaCodigo: 'CUCARACHA', cantidad: 2 }],
      consumo: '', productoQuimico: '', antidoto: '', observaciones: 'Base desprendida',
    }, photo)).toBe('synced')
    expect(serviceMedia.uploadTechnicianDevicePhoto).toHaveBeenCalledWith(serviceId, serviceDeviceId, deviceId, lockToken, photo)
    expect(api.saveTechnicianDeviceReview).toHaveBeenCalledWith(serviceId, serviceDeviceId, expect.any(String), deviceId, lockToken,
      expect.any(String), 0, expect.objectContaining({ estadoObservado: 'DANADO' }), storagePath)
    expect(store.currentPackage?.areas[0]?.dispositivos[0]?.revision).toMatchObject({ fotoStoragePath: storagePath, version: 1 })
    expect(store.pendingSyncCount).toBe(0)
  })

  it('keeps both accepted signatures and the closure intention while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    const prepared = executionCache()
    for (const area of prepared.package.areas) {
      if (!area.criterios.length) area.criterios.push({ id: crypto.randomUUID(), criterioId: crypto.randomUUID(), nombre: 'Criterio', soloAreaExterna: false, evaluacion: 'C', observacion: null, evidenciasStoragePaths: [], version: 1 })
      for (const criterion of area.criterios) criterion.evaluacion = 'C'
      for (const device of area.dispositivos) device.revisado = true
    }
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    await store.saveSignature(serviceId, 'TECHNICIAN', new File(['tech'], 'firma.png', { type: 'image/png' }))
    await store.saveSignature(serviceId, 'CLIENT', new File(['client'], 'firma.png', { type: 'image/png' }))
    expect(await store.finalizeService(serviceId, 'Responsable local', [' Primera nota ', ' ', 'Segunda nota'])).toBe('pending')
    expect(mutationRecords[0]).toMatchObject({ kind: 'SERVICE_FINALIZE', clientName: 'Responsable local', status: 'PENDING',
      closureNotes: ['Primera nota', 'Segunda nota'] })
    expect(store.currentPackage?.service.estado).toBe('EN_PROCESO')
  })

  it('uploads both signatures before the server confirms finalization', async () => {
    const prepared = executionCache()
    for (const area of prepared.package.areas) {
      if (!area.criterios.length) area.criterios.push({ id: crypto.randomUUID(), criterioId: crypto.randomUUID(), nombre: 'Criterio', soloAreaExterna: false, evaluacion: 'C', observacion: null, evidenciasStoragePaths: [], version: 1 })
      for (const criterion of area.criterios) criterion.evaluacion = 'C'
      for (const device of area.dispositivos) device.revisado = true
    }
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    const file = new File(['signature'], 'firma.png', { type: 'image/png' })
    vi.mocked(mediaService.loadTechnicianMedia).mockImplementation(async (_actor, mediaId) => ({
      schemaVersion: 1, id: mediaId, actorId, serviceId, fileName: file.name, contentType: file.type,
      size: file.size, lastModified: file.lastModified, file, savedAt: '2026-10-07T13:30:00Z',
    }))
    vi.mocked(serviceMedia.uploadTechnicianSignature)
      .mockResolvedValueOnce(`services/${serviceId}/signatures/technician/tech.png`)
      .mockResolvedValueOnce(`services/${serviceId}/signatures/client/client.png`)
    const finalized = servicePackage('FINALIZADO')
    finalized.signatures = { technicianStoragePath: 'tech.png', technicianUserId: actorId,
      clientStoragePath: 'client.png', clientName: 'Responsable', clientSignedAt: '2026-10-07T15:00:00Z' }
    vi.mocked(api.finalizeTechnicianService).mockResolvedValue({ package: finalized })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    await store.saveSignature(serviceId, 'TECHNICIAN', file)
    await store.saveSignature(serviceId, 'CLIENT', file)
    expect(await store.finalizeService(serviceId, 'Responsable')).toBe('synced')
    expect(serviceMedia.uploadTechnicianSignature).toHaveBeenCalledTimes(2)
    expect(api.finalizeTechnicianService).toHaveBeenCalledWith(serviceId, expect.any(String), deviceId, lockToken,
      expect.stringContaining('/technician/'), expect.stringContaining('/client/'), 'Responsable', undefined)
    expect(store.currentPackage?.service.estado).toBe('FINALIZADO')
  })

  it('retries a failed signature upload without losing saved signatures or duplicating the closure', async () => {
    const prepared = executionCache()
    for (const area of prepared.package.areas) {
      if (!area.criterios.length) area.criterios.push({ id: crypto.randomUUID(), criterioId: crypto.randomUUID(), nombre: 'Criterio', soloAreaExterna: false, evaluacion: 'C', observacion: null, evidenciasStoragePaths: [], version: 1 })
      for (const criterion of area.criterios) criterion.evaluacion = 'C'
      for (const device of area.dispositivos) device.revisado = true
    }
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    const file = new File(['signature'], 'firma.png', { type: 'image/png' })
    vi.mocked(mediaService.loadTechnicianMedia).mockImplementation(async (_actor, mediaId) => ({
      schemaVersion: 1, id: mediaId, actorId, serviceId, fileName: file.name, contentType: file.type,
      size: file.size, lastModified: file.lastModified, file, savedAt: '2026-10-07T13:30:00Z',
    }))
    vi.mocked(serviceMedia.uploadTechnicianSignature)
      .mockRejectedValueOnce(new ApiClientError('No se pudo subir la firma.', 503, 'SIGNATURE_UPLOAD_UNAVAILABLE'))
      .mockResolvedValueOnce(`services/${serviceId}/signatures/technician/tech.png`)
      .mockResolvedValueOnce(`services/${serviceId}/signatures/client/client.png`)
    const finalized = servicePackage('FINALIZADO')
    vi.mocked(api.finalizeTechnicianService).mockResolvedValue({ package: finalized })
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    await store.saveSignature(serviceId, 'TECHNICIAN', file)
    await store.saveSignature(serviceId, 'CLIENT', file)

    expect(await store.finalizeService(serviceId, 'Responsable', ['Revisar la puerta.'])).toBe('pending')
    const original = mutationRecords.find(item => item.kind === 'SERVICE_FINALIZE')
    expect(original).toMatchObject({ status: 'SENDING', error: 'No se pudo subir la firma.' })
    expect(store.currentPackage?.service.estado).toBe('EN_PROCESO')
    expect(api.finalizeTechnicianService).not.toHaveBeenCalled()
    expect(mediaService.deleteTechnicianMedia).not.toHaveBeenCalled()

    expect(await store.retryFinalize(serviceId)).toBe('synced')
    expect(mutationRecords).toHaveLength(0)
    expect(store.currentPackage?.service.estado).toBe('FINALIZADO')
    expect(serviceMedia.uploadTechnicianSignature).toHaveBeenCalledTimes(3)
    expect(api.finalizeTechnicianService).toHaveBeenCalledTimes(1)
    expect(api.finalizeTechnicianService).toHaveBeenCalledWith(serviceId, original?.requestId, deviceId, lockToken,
      expect.stringContaining('/technician/'), expect.stringContaining('/client/'), 'Responsable', ['Revisar la puerta.'])
  })

  it('retries a failed edit created after the queued closure before finalizing with the same IDs', async () => {
    const prepared = executionCache()
    for (const area of prepared.package.areas) {
      if (!area.criterios.length) area.criterios.push({ id: crypto.randomUUID(), criterioId: crypto.randomUUID(), nombre: 'Criterio', soloAreaExterna: false, evaluacion: 'C', observacion: null, evidenciasStoragePaths: [], version: 1 })
      for (const criterion of area.criterios) criterion.evaluacion = 'C'
      for (const device of area.dispositivos) device.revisado = true
    }
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    vi.mocked(mutationService.listTechnicianMutations).mockImplementation(async (_actor, selected) =>
      mutationRecords.filter(item => !selected || item.serviceId === selected)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const file = new File(['firma'], 'firma.png', { type: 'image/png' })
    await store.saveSignature(serviceId, 'TECHNICIAN', file)
    await store.saveSignature(serviceId, 'CLIENT', file)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    expect(await store.finalizeService(serviceId, 'Responsable')).toBe('pending')
    const closure = mutationRecords.find(item => item.kind === 'SERVICE_FINALIZE')!
    const failedAt = new Date(Date.parse(closure.createdAt) + 1000).toISOString()
    const earlier: TechnicianMutation = {
      schemaVersion: 1, kind: 'CRITERION_EVALUATION',
      requestId: crypto.randomUUID(), actorId, serviceId, deviceId, lockToken,
      createdAt: failedAt, updatedAt: failedAt,
      status: 'CONFLICT', error: 'La autorización anterior expiró.', conflict: null,
      areaId: areaIds[0]!, criterionId, evaluation: 'C', observation: '',
      evidences: [], retainedEvidenceStoragePaths: [], version: 1,
    }
    mutationRecords.push(earlier)
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockResolvedValue({ criterion: {
      id: criterionId, criterioId: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false,
      evaluacion: 'C', observacion: null, evidenciasStoragePaths: [], version: 2,
    }, removedEvidenceStoragePaths: [] })
    vi.mocked(mediaService.loadTechnicianMedia).mockImplementation(async (_actor, mediaId) => ({
      schemaVersion: 1, id: mediaId, actorId, serviceId, fileName: file.name, contentType: file.type,
      size: file.size, lastModified: file.lastModified, file, savedAt: '2026-10-07T13:30:00Z',
    }))
    vi.mocked(serviceMedia.uploadTechnicianSignature)
      .mockResolvedValueOnce(`services/${serviceId}/signatures/technician/tech.png`)
      .mockResolvedValueOnce(`services/${serviceId}/signatures/client/client.png`)
    vi.mocked(api.finalizeTechnicianService).mockResolvedValue({ package: servicePackage('FINALIZADO') })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })

    expect(await store.retryFinalize(serviceId)).toBe('synced')
    expect(api.saveTechnicianCriterionEvaluation).toHaveBeenCalledWith(serviceId, earlier.requestId, deviceId, lockToken,
      criterionId, 1, 'C', '', [])
    expect(api.finalizeTechnicianService).toHaveBeenCalledWith(serviceId, closure.requestId, deviceId, lockToken,
      expect.any(String), expect.any(String), 'Responsable', undefined)
    expect(api.finalizeTechnicianService).toHaveBeenCalledTimes(1)
    expect(mutationRecords).toHaveLength(0)
  })

  it('does not overwrite an earlier genuine version conflict when retrying closure', async () => {
    const prepared = executionCache()
    for (const area of prepared.package.areas) {
      if (!area.criterios.length) area.criterios.push({ id: crypto.randomUUID(), criterioId: crypto.randomUUID(), nombre: 'Criterio', soloAreaExterna: false, evaluacion: 'C', observacion: null, evidenciasStoragePaths: [], version: 1 })
      for (const criterion of area.criterios) criterion.evaluacion = 'C'
      for (const device of area.dispositivos) device.revisado = true
    }
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([prepared])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const file = new File(['firma'], 'firma.png', { type: 'image/png' })
    await store.saveSignature(serviceId, 'TECHNICIAN', file)
    await store.saveSignature(serviceId, 'CLIENT', file)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    expect(await store.finalizeService(serviceId, 'Responsable')).toBe('pending')
    const earlier: TechnicianMutation = {
      schemaVersion: 1, kind: 'CRITERION_EVALUATION',
      requestId: crypto.randomUUID(), actorId, serviceId, deviceId, lockToken,
      createdAt: '2026-10-06T09:00:00.000Z', updatedAt: '2026-10-06T09:01:00.000Z',
      status: 'CONFLICT', error: 'El criterio fue modificado en otro dispositivo.',
      areaId: areaIds[0]!, criterionId, evaluation: 'C', observation: '',
      evidences: [], retainedEvidenceStoragePaths: [], version: 1,
      conflict: { id: criterionId, criterioId: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false,
        evaluacion: 'NC', observacion: 'Cambió', evidenciasStoragePaths: [], version: 2 },
    }
    mutationRecords.unshift(earlier)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })

    expect(await store.retryFinalize(serviceId)).toBe('conflict')
    expect(mutationRecords.find(item => item.requestId === earlier.requestId)).toMatchObject({
      status: 'CONFLICT', conflict: { version: 2 },
    })
    expect(api.saveTechnicianCriterionEvaluation).not.toHaveBeenCalled()
    expect(api.finalizeTechnicianService).not.toHaveBeenCalled()
  })

  it('keeps a local criterion answer until the technician resolves a version conflict', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockRejectedValue(new ApiClientError(
      'El criterio cambió.',
      409,
      'VERSION_CONFLICT',
      { remote: { id: criterionId, criterioId: criterionId, nombre: 'Orden y aseo', soloAreaExterna: false,
        evaluacion: 'C', observacion: 'Respuesta remota', evidenciasStoragePaths: [], version: 2 } },
    ))
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'NC', 'Respuesta local')).toBe('conflict')
    expect(store.currentPackage?.areas[0]?.criterios[0]).toMatchObject({ evaluacion: 'NC', observacion: 'Respuesta local' })
    expect(store.criterionConflict(criterionId)?.conflict).toMatchObject({ evaluacion: 'C', version: 2 })
    await store.discardCriterionEvaluationConflict(serviceId, criterionId)
    expect(store.currentPackage?.areas[0]?.criterios[0]).toMatchObject({ evaluacion: 'C', observacion: 'Respuesta remota', version: 2 })
    expect(store.criterionConflict(criterionId)).toBeNull()
  })

  it('keeps the local proposal until the technician resolves a version conflict', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.saveTechnicianAreaOrder).mockRejectedValue(new ApiClientError(
      'El recorrido cambió.',
      409,
      'VERSION_CONFLICT',
      { remote: { areaIds, versions: areaIds.map(id => ({ id, version: 2 })) } },
    ))
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyAreaOrder(serviceId, [...areaIds].reverse())).toBe('conflict')
    expect(store.currentPackage?.areas.map(area => area.id)).toEqual([...areaIds].reverse())
    expect(store.currentConflict?.conflict?.areaIds).toEqual(areaIds)
    await store.discardAreaOrderConflict(serviceId)
    expect(store.currentPackage?.areas.map(area => area.id)).toEqual(areaIds)
    expect(store.currentConflict).toBeNull()
  })

  it('does not reuse an idempotency key after an uncertain network response', async () => {
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    vi.mocked(api.saveTechnicianAreaOrder).mockRejectedValueOnce(new TypeError('Network error'))
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    expect(await store.applyAreaOrder(serviceId, [...areaIds].reverse())).toBe('pending')
    expect(mutationRecords).toHaveLength(1)
    expect(mutationRecords[0]?.status).toBe('SENDING')
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    expect(await store.applyAreaOrder(serviceId, areaIds)).toBe('pending')
    expect(mutationRecords).toHaveLength(2)
    expect(new Set(mutationRecords.map(item => item.requestId)).size).toBe(2)
  })
})


describe('criterion findings share physical evidence', () => {
  async function prepareSharedPhoto() {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const photo = new File(['shared'], 'shared.jpg', { type: 'image/jpeg' })
    await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'NC', 'Grieta', [photo])
    const source = mutationRecords.find(item => item.kind === 'CRITERION_EVALUATION')!
    if (source.kind !== 'CRITERION_EVALUATION') throw new Error('Missing source')
    const mediaId = source.evidences[0]!.mediaId
    const storagePath = `services/${serviceId}/criteria/${criterionId}/evidence/shared.jpg`
    vi.mocked(mediaService.loadTechnicianMedia).mockResolvedValue({ schemaVersion: 1, id: mediaId, actorId, serviceId,
      areaId: areaIds[0], criterionId, fileName: photo.name, contentType: photo.type, size: photo.size,
      lastModified: photo.lastModified, savedAt: new Date().toISOString(), file: photo })
    vi.mocked(serviceMedia.uploadTechnicianCriterionEvidence).mockResolvedValue(storagePath)
    const criterion = { ...store.currentPackage!.areas[0]!.criterios[0]!, evidenciasStoragePaths: [storagePath], evidenciasLocalIds: [], version: 2 }
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockResolvedValue({ criterion, removedEvidenceStoragePaths: [] })
    vi.mocked(api.createTechnicianFinding).mockImplementation(async (_service, _area, _request, _device, _lock, findingId) => ({
      finding: { ...store.currentPackage!.areas[0]!.hallazgos.find(item => item.id === findingId)!,
        evidenciasAperturaStoragePaths: [storagePath], evidenciasAperturaLocalIds: [], version: 1 },
    }))
    return { store, source, storagePath, criterion, mediaId }
  }

  it('preserves shared media when a finding and another answer are saved during an in-flight source request', async () => {
    const { store, storagePath, criterion } = await prepareSharedPhoto()
    let complete!: (value: Awaited<ReturnType<typeof api.saveTechnicianCriterionEvaluation>>) => void
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    const syncing = store.syncPending(serviceId)
    await vi.waitFor(() => expect(api.saveTechnicianCriterionEvaluation).toHaveBeenCalledTimes(1))
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'CP', 'Reparación parcial')
    await store.applyFindingCreate(serviceId, areaIds[0]!, { criterionId, useCriterionEvidence: true,
      descripcion: 'Reparación parcial', recomendacionAccion: 'Completar' }, [])
    complete({ criterion, removedEvidenceStoragePaths: [] })
    expect(await syncing).toBe('synced')
    expect(serviceMedia.uploadTechnicianCriterionEvidence).toHaveBeenCalledTimes(1)
    expect(serviceMedia.uploadTechnicianFindingEvidence).not.toHaveBeenCalled()
    expect(api.saveTechnicianCriterionEvaluation).toHaveBeenCalledTimes(2)
    expect(vi.mocked(api.saveTechnicianCriterionEvaluation).mock.calls[1]?.[8]).toEqual([storagePath])
    expect(vi.mocked(api.createTechnicianFinding).mock.calls[0]?.[7]).toEqual([storagePath])
    expect(mutationRecords).toHaveLength(0)
  })

  it('keeps the original request and bytes if persisting the acknowledged criterion fails', async () => {
    const { store, source, mediaId } = await prepareSharedPhoto()
    vi.mocked(cacheService.saveTechnicianPackageCache).mockRejectedValueOnce(new Error('IndexedDB write failed'))
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    expect(await store.syncPending(serviceId)).toBe('pending')
    expect(mutationRecords).toEqual([expect.objectContaining({ requestId: source.requestId, status: 'SENDING' })])
    expect(mediaService.deleteTechnicianMedia).not.toHaveBeenCalledWith(actorId, mediaId)
    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(vi.mocked(api.saveTechnicianCriterionEvaluation).mock.calls.map(call => call[1])).toEqual([source.requestId, source.requestId])
    expect(serviceMedia.uploadTechnicianCriterionEvidence).toHaveBeenCalledTimes(1)
  })

  it('atomically replaces a conflicted creation instead of leaving a blocker in the queue', async () => {
    const { store } = await prepareSharedPhoto()
    await store.applyFindingCreate(serviceId, areaIds[0]!, { criterionId, useCriterionEvidence: true, descripcion: 'Grieta', recomendacionAccion: 'Reparar' }, [])
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    vi.mocked(api.createTechnicianFinding).mockRejectedValueOnce(new ApiClientError('Contacto inválido', 409, 'SITE_CONTACT_INVALID'))
    expect(await store.syncPending(serviceId)).toBe('conflict')
    const old = mutationRecords.find(item => item.kind === 'FINDING_CREATE')!
    expect(await store.retryFindingConflict(serviceId, old.kind === 'FINDING_CREATE' ? old.findingId : '')).toBe('synced')
    expect(mutationRecords).toHaveLength(0)
    expect(vi.mocked(api.createTechnicianFinding).mock.calls[0]?.[2]).not.toBe(vi.mocked(api.createTechnicianFinding).mock.calls[1]?.[2])
  })

  it('refuses to unlink a remote photo still borrowed by a queued finding', async () => {
    const { store, criterion, storagePath } = await prepareSharedPhoto()
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    expect(await store.syncPending(serviceId)).toBe('synced')
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    await store.applyFindingCreate(serviceId, areaIds[0]!, { criterionId, useCriterionEvidence: true, descripcion: 'Grieta', recomendacionAccion: 'Reparar' }, [])
    await expect(store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'C', '', [], [])).rejects.toThrow('hallazgo pendiente')
    expect(store.currentPackage?.areas[0]?.criterios[0]).toMatchObject({ version: criterion.version, evidenciasStoragePaths: [storagePath] })
  })

  it('rolls back a local creation when the package cannot be saved, preserving the borrowed source photo', async () => {
    const {store,source,mediaId} = await prepareSharedPhoto()
    const input={criterionId,useCriterionEvidence:true,descripcion:'Grieta',recomendacionAccion:'Sellar'}
    const photo=new File(['extra'],'extra.jpg',{type:'image/jpeg'})
    vi.mocked(cacheService.saveTechnicianPackageCache).mockRejectedValueOnce(new Error('Local quota exceeded'))
    await expect(store.applyFindingCreate(serviceId,areaIds[0]!,input,[photo])).rejects.toThrow('Local quota exceeded')
    expect(mutationRecords).toEqual([source])
    expect(store.currentPackage?.areas[0]?.hallazgos).toHaveLength(0)
    expect(mediaService.deleteTechnicianMedia).toHaveBeenCalledTimes(1)
    expect(mediaService.deleteTechnicianMedia).not.toHaveBeenCalledWith(actorId,mediaId)
    expect(await store.applyFindingCreate(serviceId,areaIds[0]!,input,[photo])).toBe('pending')
    expect(mutationRecords.filter(item=>item.kind==='FINDING_CREATE')).toHaveLength(1)
    expect(store.currentPackage?.areas[0]?.hallazgos).toHaveLength(1)
  })

  it('cleans only newly copied files if a criterion photo batch fails midway', async () => {
    const {store,source,mediaId} = await prepareSharedPhoto()
    vi.mocked(mediaService.saveTechnicianMedia).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Disk write failed'))
    const files=[new File(['one'],'one.jpg',{type:'image/jpeg'}),new File(['two'],'two.jpg',{type:'image/jpeg'})]
    await expect(store.applyCriterionEvaluation(serviceId,areaIds[0]!,criterionId,'NC','Grieta',files)).rejects.toThrow('Disk write failed')
    expect(mutationRecords).toEqual([source])
    expect(mediaService.deleteTechnicianMedia).toHaveBeenCalledTimes(1)
    expect(mediaService.deleteTechnicianMedia).not.toHaveBeenCalledWith(actorId,mediaId)
  })

  it('uploads a criterion photo only once when two offline findings reuse it', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    vi.mocked(cacheService.listTechnicianPackageCaches).mockResolvedValue([executionCache()])
    const store = useTechnicianServicesStore()
    await store.ensurePackage(serviceId)
    const photo = new File(['shared'], 'shared.jpg', { type: 'image/jpeg' })
    await store.applyCriterionEvaluation(serviceId, areaIds[0]!, criterionId, 'NC', 'Grieta', [photo])
    const source = mutationRecords.find(item => item.kind === 'CRITERION_EVALUATION')!
    if (source.kind !== 'CRITERION_EVALUATION') throw new Error('Missing source')
    const mediaId = source.evidences[0]!.mediaId
    for (const description of ['Grieta', 'Filtración']) await store.applyFindingCreate(serviceId, areaIds[0]!, {
      criterionId, useCriterionEvidence: true, descripcion: description, recomendacionAccion: 'Reparar',
    }, [])
    expect(mediaService.saveTechnicianMedia).toHaveBeenCalledTimes(1)
    const findings = mutationRecords.filter(item => item.kind === 'FINDING_CREATE')
    expect(findings).toHaveLength(2)
    expect(findings.every(item => item.evidences[0]?.mediaId === mediaId)).toBe(true)
    const storagePath = `services/${serviceId}/criteria/${criterionId}/evidence/shared.jpg`
    vi.mocked(mediaService.loadTechnicianMedia).mockResolvedValue({ schemaVersion: 1, id: mediaId, actorId, serviceId,
      areaId: areaIds[0], criterionId, fileName: photo.name, contentType: photo.type, size: photo.size,
      lastModified: photo.lastModified, savedAt: new Date().toISOString(), file: photo })
    vi.mocked(serviceMedia.uploadTechnicianCriterionEvidence).mockResolvedValue(storagePath)
    vi.mocked(api.saveTechnicianCriterionEvaluation).mockResolvedValue({ criterion: {
      ...store.currentPackage!.areas[0]!.criterios[0]!, evidenciasStoragePaths: [storagePath], evidenciasLocalIds: [], version: 2,
    }, removedEvidenceStoragePaths: [] })
    vi.mocked(api.createTechnicianFinding).mockImplementation(async (_service, _area, _request, _device, _lock, findingId) => ({
      finding: { ...store.currentPackage!.areas[0]!.hallazgos.find(item => item.id === findingId)!,
        evidenciasAperturaStoragePaths: [storagePath], evidenciasAperturaLocalIds: [], version: 1 },
    }))
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    expect(await store.syncPending(serviceId)).toBe('synced')
    expect(serviceMedia.uploadTechnicianCriterionEvidence).toHaveBeenCalledTimes(1)
    expect(serviceMedia.uploadTechnicianFindingEvidence).not.toHaveBeenCalled()
    expect(api.createTechnicianFinding).toHaveBeenCalledTimes(2)
    expect(vi.mocked(api.createTechnicianFinding).mock.calls.every(call => JSON.stringify(call[7]) === JSON.stringify([storagePath]))).toBe(true)
    expect(store.pendingSyncCount).toBe(0)
  })
})
