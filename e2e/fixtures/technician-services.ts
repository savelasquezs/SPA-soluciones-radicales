import type { Page, Route } from '@playwright/test'
import type { TechnicianExecutionSession, TechnicianServicePackage, TechnicianServiceSummary } from '../../src/types/technicianServices'

export const uid = (value: number) => `20000000-0000-4000-8000-${String(value).padStart(12, '0')}`
export const ids = { actor: uid(1), service: uid(2), product: uid(3), area: uid(4), criterion: uid(5), device: uid(6), lock: uid(7), area2: uid(8), criterion2: uid(9), finding: uid(10), priorService: uid(11) }
export const fleet = Array.from({ length: 150 }, (_, index) => ({
  id: uid(100 + index), placa: `ABC${String(index + 1).padStart(3, '0')}`, activo: true,
}))
export const summary = (state: TechnicianServiceSummary['estado'] = 'PROGRAMADO'): TechnicianServiceSummary => ({
  id: ids.service,
  solicitud: 'SR-0201',
  tipoServicio: 'PRINCIPAL',
  estado: state,
  version: state === 'PROGRAMADO' ? 1 : 2,
  inicioProgramado: '2026-10-07T16:00:00Z',
  finProgramado: '2026-10-07T17:30:00Z',
  inicioReal: state === 'PROGRAMADO' ? null : '2026-10-07T15:30:00Z',
  clienteNombre: 'Casa Verde',
  sedeNombre: 'Laureles',
  contactoPrincipalNombre: 'Contacto Laureles',
  contactoPrincipalCorreo: 'contacto@example.invalid',
  contactoPrincipalCelular: '+573001112233',
  contactEmails: ['contacto@example.invalid','gerencia@example.invalid'],
  direccion: 'Calle 10 # 20-30, Medellín',
  autoPrepareEligible: true,
})
export const servicePackage = (state: TechnicianServiceSummary['estado'] = 'PROGRAMADO', withPriorFinding = false): TechnicianServicePackage => ({
  service: summary(state),
  frozen: state !== 'PROGRAMADO',
  serverNow: '2026-10-07T15:30:00Z',
  canStart: state === 'PROGRAMADO',
  startAvailableAt: '2026-10-07T15:00:00Z',
  products: [{
    id: ids.product,
    nombre: 'Gel insecticida',
    principioActivo: 'Fipronil 0,05 %',
    registroSanitario: 'RS-123',
    dosisReferencia: '1 gota/m²',
    lote: 'L-2026-10',
    fechaFabricacion: '2026-01-10',
    fechaVencimiento: '2028-01-10',
    dosis: '1 gota/m²',
    metodoAplicacion: 'Aplicación de gel',
    fichaTecnicaDisponible: true,
  }],
  deviceTypes: [{ codigo: 'TRAMPA_ADHESIVA', nombre: 'Trampa adhesiva', clasificacion: 'RASTREROS', plagas: [{ codigo: 'CUCARACHA', nombre: 'Cucaracha' }] }],
  vehiclesEnabled: false,
  vehicles: [],
  attendedVehicleIds: null,
  areas: [{
    id: ids.area,
    areaId: ids.area,
    nombre: 'Cocina',
    esExterna: false,
    posicionInicial: 0,
    posicionRecorrido: 0,
    sinAcceso: false,
    sinAccesoDescripcion: null,
    sinAccesoFotoStoragePath: null,
    version: 1,
    criterios: [{ id: ids.criterion, criterioId: ids.criterion, nombre: 'Mantenimiento higiénico', soloAreaExterna: false, evaluacion: null, observacion: null, evidenciasStoragePaths: [], version: 1 }],
    dispositivos: [{
      id: ids.device, dispositivoId: ids.device, numero: 'D-01', ubicacion: 'Bajo mesón', tipoCodigo: 'TRAMPA_ADHESIVA',
      tipoNombre: 'Trampa adhesiva', clasificacion: 'RASTREROS', plagas: [{ codigo: 'CUCARACHA', nombre: 'Cucaracha' }],
      estadoAnterior: 'ACTIVO', creadoDuranteServicio: false, revisado: false, revision: null,
    }],
    hallazgos: withPriorFinding ? [{
      id: ids.finding, servicioAperturaId: ids.priorService, fechaApertura: '2026-09-07T14:00:00Z',
      descripcion: 'Abertura junto al muro', recomendacionAccion: 'Sellar el paso', criterioId: ids.criterion,
      evidenciasAperturaStoragePaths: [`services/${ids.priorService}/findings/${ids.finding}/opening/photo.jpg`],
      estado: 'ABIERTO', responsableNombre: 'Mantenimiento', responsableCorreo: null, servicioCierreId: null,
      fechaCierre: null, evidenciasCierreStoragePaths: [], observacionCierre: null, version: 1,
      historialSeguimientos: [{
        id: uid(12), servicioId: uid(13), solicitud: 'SR-0001',
        fecha: '2026-09-08T14:00:00Z', resultado: 'SIN_CAMBIOS',
        observacion: 'Sin novedades', evidenciasStoragePaths: [`services/${uid(13)}/findings/${ids.finding}/followup/revision.jpg`],
      }],
    }] : [],
  }, {
    id: ids.area2,
    areaId: ids.area2,
    nombre: 'Bodega',
    esExterna: false,
    posicionInicial: 1,
    posicionRecorrido: 1,
    sinAcceso: false,
    sinAccesoDescripcion: null,
    sinAccesoFotoStoragePath: null,
    version: 1,
    criterios: [{ id: ids.criterion2, criterioId: ids.criterion2, nombre: 'Disposición de residuos', soloAreaExterna: false, evaluacion: null, observacion: null, evidenciasStoragePaths: [], version: 1 }],
    dispositivos: [],
    hallazgos: [],
  }],
  signatures: { technicianStoragePath: null, technicianUserId: null, clientStoragePath: null, clientName: null, clientSignedAt: null },
})

export async function setup(page: Page, withPriorFinding = false, failFirstPackage: boolean | number = false, initialState: TechnicianServiceSummary['estado'] = 'PROGRAMADO', kind: 'PRINCIPAL' | 'REFUERZO' = 'PRINCIPAL', vehicleMode = false, residential = false, afterStart: (value: TechnicianServicePackage) => TechnicianServicePackage = value => value) {
  const asVisit = (value: TechnicianServicePackage): TechnicianServicePackage => kind === 'REFUERZO' || residential
    ? { ...value, service: { ...value.service, tipoServicio: kind, tipoSede: residential ? 'RESIDENCIAL' : 'NEGOCIO' }, areas: [], deviceTypes: [] }
    : vehicleMode ? { ...value, vehiclesEnabled: true, vehicles: fleet, attendedVehicleIds: null } : value
  let current = asVisit(servicePackage(initialState, withPriorFinding))
  let packageReads = 0
  const starts: Array<Record<string, unknown>> = []
  const orders: Array<Record<string, unknown>> = []
  const evaluations: Array<Record<string, unknown>> = []
  const deviceCreations: Array<Record<string, unknown>> = []
  const areaCreations: Array<{ criteria: Array<{ id: string; criterioId: string }> }> = []
  const closures: Array<{ closureNotes?: string[] }> = []
  const reportSends: Array<Record<string, unknown>> = []
  const vehicleCreations: Array<Record<string, unknown>> = []
  const vehicleSelections: Array<string[]> = []
  await page.route('**/get-session', route => route.fulfill({ json: {
    session: { id: 'session', userId: 'auth-tech', token: 'e2e-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' },
    user: { id: 'auth-tech', name: 'Técnico de prueba', email: 'tecnico@example.test', emailVerified: true, createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' },
  } }))
  const json = (route: Route, value: unknown, status = 200) => route.fulfill({ status, json: value })
  await page.route('https://api.example.test/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    if (path === '/api/session') {
      await json(route, { id: ids.actor, nombreCompleto: 'Técnico de prueba', correoGoogle: 'tecnico@example.test', esAdmin: false, esTecnico: true, rolActivo: 'TECNICO', requiereSeleccionRol: false })
      return
    }
    if (path.startsWith('/api/technician/services/' + ids.service + '/photos/')) {
      await json(route, { status: 'EXPIRED', url: null, expiresAt: null })
      return
    }
    if (path === '/api/technician/services/' + ids.service + '/products/' + ids.product + '/technical-sheet') {
      await json(route,{url:'https://r2.example.test/producto.pdf'})
      return
    }
    if (path === '/api/technician/services/' + ids.service + '/report-sharing' && request.method() === 'GET') {
      await json(route,{registeredEmails:['contacto@example.invalid','gerencia@example.invalid'],
        certificates:[],activeLinks:0,lastSharedAt:null,gmailConnected:true})
      return
    }
    if (path === '/api/technician/services/' + ids.service + '/report-sharing/send') {
      const input = request.postDataJSON() as Record<string, unknown>
      reportSends.push(input)
      if (current.service.estado !== 'FINALIZADO') { await json(route,{error:'Servicio no finalizado'},409); return }
      await json(route,{sent:true,linkExpiresAt:'2027-01-09T15:00:00.000Z',attachmentCount:0})
      return
    }
    if (path === '/api/technician/services' && request.method() === 'GET') { await json(route, [current.service]); return }
    if (path === `/api/technician/services/${ids.service}/package`) {
      packageReads++
      if (packageReads <= Number(failFirstPackage)) await json(route, { error: 'Falla sintética de descarga' }, 503)
      else await json(route, current)
      return
    }
    if (path === `/api/technician/services/${ids.service}/start`) {
      starts.push(request.postDataJSON() as Record<string, unknown>)
      current = afterStart(asVisit(servicePackage('EN_PROCESO', withPriorFinding)))
      const body = request.postDataJSON() as { deviceId: string }
      const session: TechnicianExecutionSession = { package: current, lock: { token: ids.lock, deviceId: body.deviceId, acquiredAt: current.serverNow } }
      await json(route, session)
      return
    }
    if (path === `/api/technician/services/${ids.service}/signatures/upload-url`) {
      const { role, contentType } = request.postDataJSON() as { role: string; contentType: string }
      const storagePath = `services/${ids.service}/signatures/${role.toLowerCase()}/firma.png`
      await json(route, { storagePath, contentType, url: `https://r2.example.test/${storagePath}` })
      return
    }
    if (path === `/api/technician/services/${ids.service}/finalize`) {
      const body = request.postDataJSON() as { closureNotes?: string[]; clientName: string; clientStoragePath: string; technicianStoragePath: string }
      closures.push(body)
      current = { ...current, service: { ...current.service, estado: 'FINALIZADO' }, closureNotes: body.closureNotes,
        signatures: { technicianStoragePath: body.technicianStoragePath, technicianUserId: ids.actor,
          clientStoragePath: body.clientStoragePath, clientName: body.clientName, clientSignedAt: current.serverNow } }
      await json(route, { package: current })
      return
    }
    if (path === `/api/technician/services/${ids.service}/vehicles` && request.method() === 'POST') {
      const body = request.postDataJSON() as { vehicleId: string; placa: string }
      vehicleCreations.push(body as unknown as Record<string, unknown>)
      const existing = current.vehicles.find(vehicle => vehicle.placa === body.placa)
      const vehicle = existing ?? { id: body.vehicleId, placa: body.placa, activo: true }
      if (!existing) current = { ...current, vehicles: [...current.vehicles, vehicle] }
      await json(route, { vehicle, created: !existing })
      return
    }
    if (path === `/api/technician/services/${ids.service}/vehicles/selection` && request.method() === 'POST') {
      const body = request.postDataJSON() as { selectedIds: string[] }
      vehicleSelections.push(body.selectedIds)
      current = { ...current, attendedVehicleIds: body.selectedIds }
      await json(route, { attendedVehicleIds: body.selectedIds })
      return
    }
    if (path === `/api/technician/services/${ids.service}/areas` && request.method() === 'POST') {
      const body = request.postDataJSON() as { serviceAreaId: string; areaId: string; nombre: string; esExterna: boolean;
        criteria: Array<{ id: string; criterioId: string }> }
      areaCreations.push(body)
      const areaCriteriaCatalog = [
        { id: ids.criterion, nombre: 'Mantenimiento higiénico', soloAreaExterna: false },
        { id: uid(71), nombre: 'Mantenimiento de zonas verdes', soloAreaExterna: true },
      ]
      const area: TechnicianServicePackage['areas'][number] = {
        id: body.serviceAreaId, areaId: body.areaId, nombre: body.nombre, esExterna: body.esExterna,
        posicionInicial: current.areas.length, posicionRecorrido: current.areas.length, version: 1,
        sinAcceso: false, sinAccesoDescripcion: null, sinAccesoFotoStoragePath: null, dispositivos: [], hallazgos: [],
        criterios: areaCriteriaCatalog.filter(item => !item.soloAreaExterna || body.esExterna)
          .map(item => ({ ...item, criterioId: item.id, id: body.criteria.find(criterion => criterion.criterioId === item.id)?.id ?? crypto.randomUUID(),
            evaluacion: null, observacion: null, evidenciasStoragePaths: [], version: 1 })),
      }
      current = { ...current, areaCriteriaCatalog, areas: [...current.areas, area] }
      await json(route, { area, areaCriteriaCatalog })
      return
    }
    if (path === `/api/technician/services/${ids.service}/areas/order`) {
      const body = request.postDataJSON() as { areaIds: string[] }
      orders.push(request.postDataJSON() as Record<string, unknown>)
      current = { ...current, areas: body.areaIds.map((id, posicionRecorrido) => ({ ...current.areas.find(area => area.id === id)!, posicionRecorrido, version: 2 })) }
      await json(route, { areas: current.areas.map(area => ({ id: area.id, posicionRecorrido: area.posicionRecorrido, version: area.version })) })
      return
    }
    if ([ids.criterion, ids.criterion2].some(criterionId => path === `/api/technician/services/${ids.service}/criteria/${criterionId}`)) {
      const body = request.postDataJSON() as { evaluation: 'C' | 'CP' | 'NC' | 'NA'; observation: string }
      evaluations.push(body)
      const selectedCriterionId = path.endsWith(ids.criterion2) ? ids.criterion2 : ids.criterion
      const selectedAreaId = selectedCriterionId === ids.criterion2 ? ids.area2 : ids.area
      const area = current.areas.find(item => item.id === selectedAreaId)!
      const criterion = { ...area.criterios[0]!, evaluacion: body.evaluation, observacion: body.observation || null, version: area.criterios[0]!.version + 1 }
      current = { ...current, areas: current.areas.map(item => item.id === selectedAreaId ? { ...item, criterios: [criterion] } : item) }
      await json(route, { criterion, removedEvidenceStoragePaths: [] })
      return
    }
    if (path === `/api/technician/services/${ids.service}/devices/${ids.device}/review`) {
      const body = request.postDataJSON() as Record<string, unknown>
      const review = { id: body.reviewId as string, estadoObservado: body.estadoObservado as 'ACTIVO', capturas: [],
        consumo: '', productoQuimico: '', antidoto: '', observaciones: '', fotoStoragePath: null, version: 1 }
      current = { ...current, areas: current.areas.map(item => item.id === ids.area
        ? { ...item, dispositivos: item.dispositivos.map(device => device.id === ids.device ? { ...device, revisado: true, revision: review } : device) }
        : item) }
      await json(route, { review })
      return
    }
    if (path === `/api/technician/services/${ids.service}/areas/${ids.area}/devices`) {
      const body = request.postDataJSON() as Record<string, string>
      deviceCreations.push(body)
      const type = current.deviceTypes.find(item => item.codigo === body.tipoCodigo)!
      const next = 1 + Math.max(0, ...current.areas.flatMap(area => area.dispositivos.map(device =>
        Number(/^(?:D-)?(\d+)$/i.exec(device.numero)?.[1] ?? 0))))
      const device = {
        id: body.serviceDeviceId!, dispositivoId: body.permanentDeviceId!, numero: body.numero ?? String(next), ubicacion: body.ubicacion ?? '',
        tipoCodigo: type.codigo, tipoNombre: type.nombre, clasificacion: type.clasificacion, plagas: type.plagas,
        estadoAnterior: 'ACTIVO' as const, creadoDuranteServicio: true, revisado: false, revision: null,
      }
      current = { ...current, areas: current.areas.map(item => item.id === ids.area
        ? { ...item, dispositivos: [...item.dispositivos, device] }
        : item) }
      await json(route, { device })
      return
    }
    await json(route, { error: `Unexpected technician endpoint: ${path}` }, 404)
  })
  return { starts, orders, evaluations, deviceCreations, areaCreations, reportSends, vehicleCreations, vehicleSelections, closures,
    get packageReads() { return packageReads } }
}

async function selectArea(page: Page, name: 'Cocina' | 'Bodega') {
  await page.getByRole('button', { name: /^Cambiar área/ }).click()
  await page.getByRole('dialog', { name: 'Cambiar de área' }).getByRole('button', { name: new RegExp(name) }).click()
}

async function openCriterionDetails(criterion: ReturnType<Page['locator']>) {
  const toggle = criterion.getByRole('button', { name: 'Fotos y observación', exact: true })
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click()
}
