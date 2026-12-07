import { expect, test, type Page, type Route } from '@playwright/test'
import type { TechnicianExecutionSession, TechnicianServicePackage, TechnicianServiceSummary } from '../src/types/technicianServices'

const uid = (value: number) => `20000000-0000-4000-8000-${String(value).padStart(12, '0')}`
const ids = { actor: uid(1), service: uid(2), product: uid(3), area: uid(4), criterion: uid(5), device: uid(6), lock: uid(7), area2: uid(8), criterion2: uid(9), finding: uid(10), priorService: uid(11) }
const fleet = Array.from({ length: 150 }, (_, index) => ({
  id: uid(100 + index), placa: `ABC${String(index + 1).padStart(3, '0')}`, activo: true,
}))
const summary = (state: TechnicianServiceSummary['estado'] = 'PROGRAMADO'): TechnicianServiceSummary => ({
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
const servicePackage = (state: TechnicianServiceSummary['estado'] = 'PROGRAMADO', withPriorFinding = false): TechnicianServicePackage => ({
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

async function setup(page: Page, withPriorFinding = false, failFirstPackage: boolean | number = false, initialState: TechnicianServiceSummary['estado'] = 'PROGRAMADO', kind: 'PRINCIPAL' | 'REFUERZO' = 'PRINCIPAL', vehicleMode = false, residential = false) {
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
    user: { id: 'auth-tech', name: 'Técnico de prueba', email: 'santyvan974@gmail.com', emailVerified: true, createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' },
  } }))
  const json = (route: Route, value: unknown, status = 200) => route.fulfill({ status, json: value })
  await page.route('https://api.example.test/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    if (path === '/api/session') {
      await json(route, { id: ids.actor, nombreCompleto: 'Técnico de prueba', correoGoogle: 'santyvan974@gmail.com', esAdmin: false, esTecnico: true, rolActivo: 'TECNICO', requiereSeleccionRol: false })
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
      current = asVisit(servicePackage('EN_PROCESO', withPriorFinding))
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

test('technician can open and start a reinforcement without a full MIP route or report', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page, false, false, 'PROGRAMADO', 'REFUERZO')
  await page.goto('/servicios')
  await expect(page.getByText('Refuerzo')).toBeVisible()
  await page.getByRole('button', { name: 'Ver servicio' }).click()
  await expect(page.getByText('SR-0201 · Refuerzo')).toBeVisible()
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await expect(page.getByRole('heading', { name: 'Revisión y cierre' })).toBeVisible()
  await expect(page.getByText('Servicio de refuerzo')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Estado por Área' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Enviar informe' })).toHaveCount(0)
  expect(api.starts).toHaveLength(1)
})

for (const residential of [true, false]) {
  test(`el cierre ${residential ? 'residencial' : 'de refuerzo'} muestra solo las acciones disponibles`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const api = await setup(page, false, false, 'FINALIZADO', residential ? 'PRINCIPAL' : 'REFUERZO', false, residential)
    await page.goto('/servicios/' + ids.service + '/trabajo/revision')
    const completion = page.getByRole('region', { name: 'Trabajo completado' })
    await expect(completion).toBeVisible()
    await expect(completion.getByText('Firmas confirmadas', { exact: true })).toBeVisible()
    await expect(completion).not.toContainText(/certificados|documentos/i)
    await expect(page.getByRole('button', { name: 'Enviar informe' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Informe y certificados' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Reportar cobro' })).toHaveCount(residential ? 1 : 0)
    await expect(completion).toContainText(residential
      ? 'Ahora puedes reportar el cobro.' : 'El cierre y las firmas están confirmados.')
    await expect(page.getByRole('button', { name: 'Volver al servicio' })).toBeVisible()
    expect(api.reportSends).toHaveLength(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: `test-results/closure-${residential ? 'residential' : 'reinforcement'}-mobile.png`, fullPage: true })
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(completion).toBeVisible()
    await page.screenshot({ path: `test-results/closure-${residential ? 'residential' : 'reinforcement'}-desktop.png`, fullPage: true })
  })
}

test('technician prepares and starts the service from a mobile-first read-only surface', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto('/servicios')
  await expect(page.getByRole('heading', { name: 'Mis servicios' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Casa Verde' })).toBeVisible()
  await expect(page.locator('[aria-label="Preparado en este celular"]')).toBeVisible()
  await page.getByRole('button', { name: 'Ver servicio' }).click()
  await expect(page.getByText('Contacto Laureles')).toBeVisible()
  await expect(page.getByRole('link',{name:/Hablar por WhatsApp con/})).toHaveAttribute('href','https://wa.me/573001112233')
  await expect(page.getByRole('link',{name:'Llamar'})).toHaveAttribute('href','tel:+573001112233')
  await expect(page.getByRole('link',{name:'contacto@example.invalid'})).toHaveAttribute('href','mailto:contacto%40example.invalid')
  await expect(page.getByRole('button', { name: 'Abrir Área Cocina' })).toHaveCount(0)
  await page.getByText('Productos previstos (1)').click()
  await expect(page.getByRole('heading', { name: 'Productos a aplicar' })).toBeVisible()
  await expect(page.getByText('Gel insecticida')).toBeVisible()
  await expect(page.getByText('RS-123')).toBeVisible()
  await expect(page.locator('section[aria-labelledby="technician-products-title"] input')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toBeVisible()
  expect(api.starts).toHaveLength(1)
  expect(api.starts[0]).toMatchObject({ version: 1 })
  expect(api.starts[0]?.requestId).toMatch(/^[0-9a-f-]{36}$/)
  expect(api.starts[0]?.deviceId).toMatch(/^[0-9a-f-]{36}$/)
  await page.getByRole('button', { name: /^Cambiar área/ }).click()
  await page.getByRole('dialog', { name: 'Cambiar de área' }).getByRole('button', { name: /Ordenar áreas/i }).click()
  await expect(page.getByRole('heading', { name: 'Ordenar recorrido' })).toBeVisible()
  await page.getByRole('button', { name: 'Bajar Cocina' }).click()
  await page.getByRole('button', { name: 'Aplicar orden' }).click()
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toBeVisible()
  expect(api.orders).toHaveLength(1)
  expect(api.orders[0]).toMatchObject({ areaIds: [ids.area2, ids.area] })
  await selectArea(page, 'Bodega')
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toBeVisible()
  await page.getByRole('button', { name: /^Cambiar área/ }).click()
  await page.getByRole('dialog', { name: 'Cambiar de área' }).getByRole('button', { name: /Ordenar áreas/i }).click()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toBeVisible()
  await selectArea(page, 'Cocina')
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toBeVisible()
  await page.getByRole('button', { name: 'Fotos y observación', exact: true }).click()
  await page.getByLabel('Observación').fill('Limpieza parcial')
  await page.getByRole('button', { name: 'Cumple parcialmente' }).click()
  const details = page.getByRole('button', { name: 'Fotos y observación', exact: true }).first()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(details).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('[aria-label="Guardado"]')).toBeVisible()
  expect(api.evaluations).toHaveLength(1)
  expect(api.evaluations[0]).toMatchObject({ evaluation: 'CP', observation: 'Limpieza parcial', version: 1 })
  await details.click()
  await page.getByLabel('Observación').fill('Limpieza parcial actualizada')
  await selectArea(page, 'Bodega')
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toHaveAccessibleName('Cambiar área: Bodega')
  await expect.poll(() => api.evaluations.length).toBe(2)
  expect(api.evaluations[1]).toMatchObject({ evaluation: 'CP', observation: 'Limpieza parcial actualizada', version: 2 })
})

test('criterion controls remain touchable in one row at 320 px and the list scales to desktop', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  const controls = ['Cumple', 'Cumple parcialmente', 'No cumple', 'No aplica'].map(name => page.getByRole('button', { name, exact: true }))
  const boxes = await Promise.all(controls.map(control => control.boundingBox()))
  expect(boxes.every(box => box && box.height >= 44)).toBe(true)
  expect(new Set(boxes.map(box => Math.round(box!.y))).size).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/servicios')
  await expect(page.getByRole('heading', { name: 'Casa Verde' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('automatic preparation offers manual retry after both automatic attempts fail', async ({ page }) => {
  const api = await setup(page, false, 2)
  await page.goto('/servicios')
  await expect(page.getByRole('heading', { name: 'Casa Verde' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reintentar descarga' })).toBeVisible()
  expect(api.packageReads).toBe(2)
  await page.getByRole('button', { name: 'Reintentar descarga' }).click()
  await expect(page.locator('[aria-label="Preparado en este celular"]')).toBeVisible()
  expect(api.packageReads).toBe(3)
})

test('automatic preparation recovers a transient read failure without starting a service', async ({ page }) => {
  const api = await setup(page, false, true)
  await page.goto('/servicios')
  await expect(page.getByRole('heading', { name: 'Casa Verde' })).toBeVisible()
  await expect(page.locator('[aria-label="Preparado en este celular"]')).toBeVisible()
  expect(api.packageReads).toBe(2)
  await expect(page.getByRole('button', { name: 'Reintentar descarga' })).toHaveCount(0)
  expect(api.starts).toHaveLength(0)
})

test('a new area can be saved offline with an older package and receives criteria when it syncs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.getByRole('button', { name: /^Cambiar área/ }).click()
  await page.getByRole('dialog', { name: 'Cambiar de área' }).getByRole('button', { name: 'Nueva Área' }).click()
  const createArea = page.getByRole('dialog', { name: 'Nueva Área de la Sede' })
  await createArea.getByLabel('Nombre del Área').fill('Patio nuevo')
  await createArea.getByLabel('Zona exterior o perimetral').check()
  await createArea.getByRole('button', { name: 'Crear Área' }).click()
  await expect(page.getByRole('button', { name: 'Cambiar área: Patio nuevo' })).toBeVisible()
  await expect(page.getByText('Los criterios se cargarán al sincronizar.')).toBeVisible()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Cambiar área: Patio nuevo' })).toBeVisible()
  await expect(page.getByText('Los criterios se cargarán al sincronizar.')).toBeVisible()
  expect(api.areaCreations).toHaveLength(0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
    window.dispatchEvent(new Event('online'))
  })
  await expect(page.getByRole('heading', { name: 'Mantenimiento de zonas verdes', level: 3 })).toBeVisible()
  await expect(page.getByText('Los criterios se cargarán al sincronizar.')).toHaveCount(0)
  expect(api.areaCreations).toHaveLength(1)
  expect(api.areaCreations[0]?.criteria).toEqual([])
})

test('an offline route order survives reload and stays queued on the same phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toBeVisible()
  await page.getByRole('button', { name: /^Cambiar área/ }).click()
  await page.getByRole('dialog', { name: 'Cambiar de área' }).getByRole('button', { name: /Ordenar áreas/i }).click()
  await page.getByRole('button', { name: 'Bajar Cocina' }).click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.getByRole('button', { name: 'Aplicar orden' }).click()
  await expect(page.getByText('Orden guardado en este dispositivo.')).toBeVisible()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await page.getByRole('button', { name: /^Cambiar área/ }).click()
  const areas = page.getByRole('dialog', { name: 'Cambiar de área' })
  await expect(areas.getByRole('listitem').first()).toContainText('Bodega')
  expect(api.orders).toHaveLength(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('an offline criterion evaluation survives reload in the shared outbox', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.getByRole('button', { name: 'Fotos y observación', exact: true }).click()
  await page.getByLabel('Observación').fill('Requiere limpieza')
  const toggle = page.getByRole('button', { name: 'Fotos y observación', exact: true }).first()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'No cumple' }).click()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('Guardado local', { exact: true })).toBeVisible()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'No cumple' })).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(page.getByLabel('Observación')).toHaveValue('Requiere limpieza')
  expect(api.evaluations).toHaveLength(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('a no-access Area and its required photo survive an offline reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.getByRole('button', { name: 'Registrar área sin acceso' }).click()
  const dialog = page.getByRole('dialog', { name: 'No fue posible acceder al Área' })
  await expect(dialog.getByRole('button', { name: 'Habilitar Área' })).toBeVisible()
  await dialog.getByLabel('Motivo').fill('Puerta cerrada por el cliente')
  await dialog.locator('input[type="file"]:not([capture])').setInputFiles([
    { name: 'area-1.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('synthetic-1') },
    { name: 'area-2.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('synthetic-2') },
  ])
  await expect(dialog.getByRole('button', { name: 'Ver fotografía 1' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Ver fotografía 2' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Guardar Área sin acceso' }).click()
  await expect(page.getByRole('dialog', { name: 'Área registrada sin acceso' })).toBeVisible()
  await page.getByRole('button', { name: 'Permanecer en esta Área' }).click()
  await expect(page.getByText('Área sin acceso', { exact: true })).toBeVisible()
  await expect(page.getByText('2 fotografía(s) guardada(s)')).toBeVisible()
  await expect(page.locator('.area-tabs')).toBeHidden()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.getByText('Puerta cerrada por el cliente')).toBeVisible()
  await expect(page.getByText('2 fotografía(s) guardada(s)')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Habilitar acceso' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('a device review and its condition photo survive an offline reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.locator('.area-tabs').getByRole('button', { name: /Puestos/ }).click()
  await page.getByRole('button', { name: /D-01/ }).click()
  await page.getByLabel('Estado observado').selectOption('DANADO')
  const cockroach = page.getByRole('spinbutton', { name: 'Cantidad · Cucaracha' })
  const cockroachLabel = page.getByText('Cucaracha', { exact: true })
  const restingPosition = await cockroachLabel.evaluate(element => element.offsetTop)
  await cockroach.click()
  await expect(cockroach).toBeFocused()
  expect(await cockroachLabel.evaluate(element => element.offsetTop)).toBeLessThan(restingPosition)
  await cockroach.fill('4')
  await page.locator('details.device-notes > summary').click()
  await page.getByLabel('Observaciones del puesto').fill('Base desprendida')
  await page.locator('.workspace-panel[aria-labelledby="points-title"] input[type="file"]:not([capture])').setInputFiles({ name: 'dispositivo-danado.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('synthetic-device-photo') })
  await page.getByRole('button', { name: 'Guardar puesto de monitoreo' }).click()
  await expect(page.getByText('Guardado local', { exact: true })).toBeVisible()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await page.locator('.area-tabs').getByRole('button', { name: /Puestos/ }).click()
  await page.getByRole('button', { name: /D-01/ }).click()
  await expect(page.getByLabel('Estado observado')).toHaveValue('DANADO')
  await expect(cockroach).toHaveValue('4')
  expect(await cockroachLabel.evaluate(element => element.offsetTop)).toBeLessThan(restingPosition)
  await expect(page.getByText('Ya hay una fotografía guardada. Si eliges otra, la reemplazará.')).toBeVisible()
  await expect(page.getByText('Guardado local', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('new monitoring points without a location receive consecutive numbers after offline reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  const devices = page.locator('.workspace-panel[aria-labelledby="points-title"]')
  await page.locator('.area-tabs').getByRole('button', { name: /Puestos/ }).click()
  const addDevice = devices.locator('.workspace-panel__actions').getByRole('button', { name: 'Agregar puesto' })
  const form = devices.locator('form')
  await addDevice.click()
  await expect(form.getByLabel('Número')).toHaveCount(0)
  await expect(form.getByLabel('Ubicación (opcional)')).toHaveValue('')
  await form.getByRole('button', { name: 'Agregar puesto' }).click()
  await expect(form).toBeHidden()
  await addDevice.click()
  await form.getByRole('button', { name: 'Agregar puesto' }).click()
  await expect(devices.getByText('Creación local', { exact: true })).toHaveCount(2)
  await expect(devices.getByText('0 de 1 revisados', { exact: true })).toBeVisible()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await page.locator('.area-tabs').getByRole('button', { name: /Puestos/ }).click()
  await expect(devices.getByText('Creación local', { exact: true })).toHaveCount(2)
  expect(api.deviceCreations).toHaveLength(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
    window.dispatchEvent(new Event('online'))
  })
  await expect(devices.locator('.device-summary__copy strong')).toHaveText(['Puesto D-01', 'Puesto 2', 'Puesto 3'])
  await expect(devices.getByText('Instalado', { exact: true })).toHaveCount(2)
  await expect(devices.getByRole('button', { name: /Puesto [23]/ })).toHaveCount(0)
  await devices.getByRole('button', { name: /Puesto D-01/ }).click()
  await expect(devices.getByLabel('Cantidad · Cucaracha')).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(devices.getByText('Instalado', { exact: true }).first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(api.deviceCreations).toHaveLength(2)
  expect(api.deviceCreations[0]).toMatchObject({ ubicacion: '' })
  expect(api.deviceCreations[0]).not.toHaveProperty('numero')
})

test('criterion photos require an observation and survive offline reload before saving', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  const criterion = page.locator('.criterion-card').first()
  await criterion.getByRole('button', { name: 'No cumple', exact: true }).click()
  await expect(criterion.getByRole('status', { name: 'Guardado' })).toBeVisible()

  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await openCriterionDetails(criterion)
  const photo = await evidencePhoto(page)
  await criterion.locator('input[type="file"]:not([capture])').setInputFiles([photo, { ...photo, name: 'segunda.png' }])
  await expect(criterion.getByRole('textbox', { name: 'Observación', exact: true })).toBeVisible()
  await expect(criterion.getByText('Observación', { exact: true })).toHaveCount(1)
  await expect(criterion.locator('label').filter({ hasText: 'Fotos del criterio' })).toHaveCount(1)
  await expect(criterion.getByText('Escribe una observación para guardar las fotos.')).toBeVisible()
  await expect(criterion.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  expect(api.evaluations).toHaveLength(1)

  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(criterion.locator('.criterion-photo-count').filter({ hasText: '2/5' })).toBeVisible()
  await expect(criterion.getByText('Escribe una observación para guardar las fotos.')).toBeVisible()
  await criterion.getByRole('textbox', { name: 'Observación', exact: true }).fill('Abertura junto al muro')
  await criterion.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(criterion.getByText('Guardado local', { exact: true })).toBeVisible()
  await expect(criterion.getByRole('button', { name: 'Fotos y observación' })).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('button', { name: 'Ver hallazgo anterior' })).toHaveCount(0)
  await openCriterionDetails(criterion)
  await expect(criterion.locator('.criterion-photo-count')).toHaveText('2/5')
  await page.reload()
  await openCriterionDetails(criterion)
  await expect(criterion.getByRole('textbox', { name: 'Observación', exact: true })).toHaveValue('Abertura junto al muro')
  await expect(criterion.locator('.criterion-photo-count').filter({ hasText: '2/5' })).toBeVisible()
})

test('resolving a prior finding requires confirmation and removes it after an offline reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page, true)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  const review = page.getByRole('button', { name: 'Ver hallazgo anterior', exact: true })
  await review.click()
  const dialog = page.getByRole('dialog', { name: 'Hallazgo anterior' })
  await expect(dialog.getByText('Abertura junto al muro', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Resuelto', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: '¿Marcar como resuelto?' })
  await confirmation.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Resuelto', exact: true }).click()
  await confirmation.getByRole('button', { name: 'Confirmar resolución' }).click()
  await expect(review).toHaveCount(0)
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Criterios', exact: true })).toBeVisible()
  await expect(review).toHaveCount(0)
})

test('prepared package survives reload and remains available without connection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto('/servicios')
  await expect(page.locator('[aria-label="Preparado en este celular"]')).toBeVisible()
  await page.getByRole('button', { name: 'Ver servicio' }).click()
  await page.getByText('Productos previstos (1)').click()
  await expect(page.getByText('Gel insecticida')).toBeVisible()
  await expect.poll(() => api.packageReads).toBe(2)
  const readsBeforeReload = api.packageReads
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.getByText('Sin conexión · copia local')).toBeVisible()
  await page.getByText('Productos previstos (1)').click()
  await expect(page.getByText('Gel insecticida')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Iniciar servicio' })).toBeDisabled()
  expect(api.packageReads).toBe(readsBeforeReload)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('assigned service contact remains available from its offline prepared package', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await setup(page)
  await page.goto('/servicios')
  await expect(page.locator('[aria-label="Preparado en este celular"]')).toBeVisible()
  await page.getByRole('button',{name:'Ver servicio'}).click()
  await expect(page.getByRole('link',{name:'Llamar'})).toHaveAttribute('href','tel:+573001112233')
  await page.addInitScript(() => Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}))
  await page.reload()
  await expect(page.getByRole('link',{name:'Llamar'})).toHaveAttribute('href','tel:+573001112233')
  await expect(page.getByRole('link',{name:/Hablar por WhatsApp con/})).toHaveAttribute('href','https://wa.me/573001112233')
})

test('closure notes and signatures survive offline reload and synchronize together', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.route('https://r2.example.test/**', route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' } }))
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.getByRole('button', { name: 'Cumple', exact: true }).click()
  await expect(page.locator('[aria-label="Guardado"]')).toBeVisible()
  await page.locator('.area-tabs').getByRole('button', { name: /Puestos/ }).click()
  await page.getByRole('button', { name: /D-01/ }).click()
  await page.getByRole('button', { name: 'Guardar puesto de monitoreo' }).click()
  await selectArea(page, 'Bodega')
  await expect(page.getByRole('button', { name: /^Cambiar área/ })).toHaveAccessibleName('Cambiar área: Bodega')
  await page.locator('.area-tabs').getByRole('button', { name: /Criterios/ }).click()
  await page.getByRole('button', { name: 'Cumple', exact: true }).click()
  await expect(page.locator('[aria-label="Guardado"]')).toBeVisible()
  await page.getByRole('navigation', { name: 'Ruta de navegación' }).getByRole('link', { name: 'Cierre' }).click()
  const notes = page.getByRole('region', { name: 'Observaciones y recomendaciones' })
  const firstNote = 'Revisar el sello del muelle antes de la próxima visita.'
  const secondNote = 'Coordinar el ingreso con el supervisor.'
  await expect(notes.getByRole('textbox')).toHaveCount(0)
  await notes.getByRole('button', { name: 'Agregar nota' }).click()
  await expect(notes.getByLabel('Nota 1', { exact: true })).toBeFocused()
  await notes.getByLabel('Nota 1', { exact: true }).fill(firstNote)
  await notes.getByRole('button', { name: 'Agregar nota' }).click()
  await notes.getByLabel('Nota 2', { exact: true }).fill('Borrador que se elimina')
  await notes.getByRole('button', { name: 'Quitar nota 2' }).click()
  await notes.getByRole('button', { name: 'Agregar nota' }).click()
  await notes.getByLabel('Nota 2', { exact: true }).fill(secondNote)
  await page.reload()
  await expect(notes.getByLabel('Nota 1', { exact: true })).toHaveValue(firstNote)
  await expect(notes.getByLabel('Nota 2', { exact: true })).toHaveValue(secondNote)
  for (const label of ['Técnico', 'Responsable del cliente']) {
    await page.getByRole('article').filter({ hasText: label }).getByRole('button', { name: 'Firmar', exact: true }).click()
    await expect(page.getByRole('dialog', { name: `Firma del ${label}` })).toBeVisible()
    const canvas = page.getByLabel('Lienzo para firma')
    const box = await canvas.boundingBox()
    expect(box).not.toBeNull()
    const rect = box!
    await page.mouse.move(rect.x + 30, rect.y + 60)
    await page.mouse.down()
    await page.mouse.move(rect.x + rect.width - 40, rect.y + rect.height - 60, { steps: 5 })
    await page.mouse.up()
    await page.getByRole('button', { name: 'Aceptar' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await expect(page.getByLabel('Nombre de quien firma por el cliente')).toHaveValue('Contacto Laureles')
  await page.getByLabel('Nombre de quien firma por el cliente').fill('Responsable local')
  await expect(page.getByRole('button', { name: 'Finalizar servicio' })).toBeEnabled()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.getByRole('button', { name: 'Finalizar servicio' }).click()
  await expect(page.getByText('Cierre guardado. Se finalizará al recuperar conexión.')).toBeVisible()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.getByText('Firma guardada')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Cierre pendiente' })).toBeDisabled()
  await expect(notes.getByRole('listitem')).toHaveText([firstNote, secondNote])
  expect(api.closures).toHaveLength(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
    window.dispatchEvent(new Event('online'))
  })
  await expect(page.getByRole('heading', { name: 'Trabajo completado' })).toBeVisible()
  expect(api.closures).toHaveLength(1)
  expect(api.closures[0]?.closureNotes).toEqual([firstNote, secondNote])
  await expect(notes.getByRole('listitem')).toHaveText([firstNote, secondNote])
})


test('a technician can retry an unavailable balance and report a partial cash payment from closure', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page, false, false, 'FINALIZADO')
  const finance = `**/api/finance/technician/services/${ids.service}`
  let balanceAttempts = 0
  let available = 150_000
  const reports: Array<{ monto: number; metodo: string }> = []
  await page.route(finance + '/balance', route => {
    balanceAttempts++
    if (balanceAttempts === 1) return route.fulfill({ status: 404, json: { error: 'Unexpected technician endpoint' } })
    return route.fulfill({ json: { estado: 'FINALIZADO', disponible: available } })
  })
  await page.route(finance + '/payments', route => {
    const payment = route.request().postDataJSON() as { monto: number; metodo: string }
    reports.push(payment)
    available -= payment.monto
    return route.fulfill({ status: 201, json: { id: uid(81), estado: 'PENDIENTE' } })
  })

  await page.goto(`/servicios/${ids.service}/trabajo/revision`)
  await page.getByRole('button', { name: 'Reportar cobro' }).click()
  const dialog = page.getByRole('dialog', { name: 'Reportar cobro' })
  await expect(dialog.getByRole('alert')).toHaveText('No se pudo consultar el saldo del servicio.')
  await expect(dialog.getByText('Saldo aún cobrable')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Reportar pago' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Reintentar consulta' }).click()
  await expect(dialog.getByLabel('Monto (COP)')).toHaveValue('150000')
  await dialog.getByLabel('Monto (COP)').fill('50000')
  await dialog.getByRole('button', { name: 'Reportar pago' }).click()
  await expect(dialog).toHaveCount(0)
  expect(reports).toHaveLength(1)
  expect(reports[0]).toMatchObject({ monto: 50_000, metodo: 'EFECTIVO' })
  await page.getByRole('button', { name: 'Reportar cobro' }).click()
  await expect(dialog.getByLabel('Monto (COP)')).toHaveValue('100000')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('técnico guarda correo offline y lo envía una sola vez al reconectar', async ({ page }) => {
  await page.setViewportSize({ width:390, height:844 })
  const api = await setup(page,false,false,'FINALIZADO')
  await page.goto('/servicios/' + ids.service + '/trabajo/revision')
  await expect(page.getByRole('heading',{name:'Trabajo completado'})).toBeVisible()
  await expect(page.getByText('Certificados automáticos', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Trabajo completado' })).toContainText('Ahora puedes enviar los documentos y reportar el cobro.')
  await page.screenshot({path:'test-results/service-completed-mobile.png',fullPage:true})
  await expect(page.getByRole('button', { name:'Enviar informe' })).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(navigator,'onLine',{configurable:true,get:() => false})
    window.dispatchEvent(new Event('offline'))
  })
  await page.getByRole('button', { name:'Enviar informe' }).click()
  const dialog = page.getByRole('dialog',{name:'Enviar informe'})
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('gerencia@example.invalid')).toBeVisible()
  await dialog.getByLabel('contacto@example.invalid').check()
  await dialog.getByLabel('Agregar otro correo').fill('adicional@example.invalid')
  await dialog.getByRole('button',{name:'Añadir'}).click()
  await dialog.getByRole('button',{name:'Guardar envío'}).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Envío pendiente')).toBeVisible()
  expect(api.reportSends).toHaveLength(0)
  await page.addInitScript(() => Object.defineProperty(navigator,'onLine',{configurable:true,get:() => false}))
  await page.reload()
  await expect(page.getByText('Envío pendiente')).toBeVisible()
  expect(api.reportSends).toHaveLength(0)
  await page.evaluate(() => {
    Object.defineProperty(navigator,'onLine',{configurable:true,get:() => true})
    window.dispatchEvent(new Event('online'))
  })
  await expect.poll(() => api.reportSends.length).toBe(1)
  expect(api.reportSends[0]).toMatchObject({
    recipients:['adicional@example.invalid','contacto@example.invalid'],
    certificateIds:[],
  })
  expect(api.reportSends[0]?.requestId).toMatch(/^[0-9a-f-]{36}$/)
  await expect(page.getByText('Envío pendiente')).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => api.reportSends.length).toBe(1)
})


test('el técnico puede abrir la ficha técnica del producto asignado sin exponer su ruta R2',async({page})=>{
  await setup(page)
  await page.context().route('https://r2.example.test/**', route=>route.fulfill({status:200,contentType:'text/html',body:'Ficha técnica de prueba'}))
  await page.goto('/servicios/'+ids.service+'/trabajo')
  await page.getByText('Productos previstos (1)').click()
  const sheet=page.getByRole('button',{name:'Ver ficha técnica de Gel insecticida'})
  await expect(sheet).toBeVisible()
  const pending=page.waitForEvent('popup')
  await sheet.click()
  const popup=await pending
  await expect.poll(()=>popup.url()).toContain('r2.example.test/producto.pdf')
  await popup.close()
})

test('the mobile guided flow highlights pending criteria and points without restricting tabs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  const criteria = page.locator('.workspace-panel[aria-labelledby="criteria-title"]')
  await criteria.getByRole('button', { name: 'Fotos y observación', exact: true }).click()
  await criteria.getByLabel('Observación').fill('Requiere revisar')
  await criteria.getByRole('button', { name: 'Siguiente: Puestos' }).click()
  await expect(criteria.getByText('Debes evaluar este criterio para continuar.')).toBeVisible()
  await page.locator('.area-tabs').getByRole('button', { name: /Puestos/ }).click()
  const points = page.locator('.workspace-panel[aria-labelledby="points-title"]')
  await points.getByRole('button', { name: 'Siguiente área' }).click()
  await expect(points.getByText('Revisa este puesto antes de continuar.')).toBeVisible()
  await expect(points.getByRole('button', { name: /D-01/ })).toHaveAttribute('aria-expanded', 'true')
  await page.locator('.area-tabs').getByRole('button', { name: /Criterios/ }).click()
  await expect(criteria.getByLabel('Observación')).toHaveValue('Requiere revisar')
  await page.getByRole('button', { name: 'Marcar pendientes como Cumple' }).click()
  await expect.poll(() => api.evaluations.length).toBe(1)
  expect(api.evaluations[0]).toMatchObject({ evaluation: 'C', observation: 'Requiere revisar' })
  await criteria.getByRole('button', { name: 'Siguiente: Puestos' }).click()
  await expect(points.getByRole('button', { name: 'Anterior' })).toBeVisible()
  await points.getByRole('button', { name: 'Anterior' }).click()
  await expect(criteria.getByRole('button', { name: 'Siguiente: Puestos' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('a previous finding stays available for review and records temporary outcomes offline', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page, true)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  const link = page.getByRole('button', { name: 'Ver hallazgo anterior', exact: true })
  await link.click()
  const dialog = page.getByRole('dialog', { name: 'Hallazgo anterior' })
  await dialog.getByRole('button', { name: 'Sigue igual', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.previous-finding small').filter({ hasText: 'Sigue igual' })).toBeVisible()
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.locator('.previous-finding small').filter({ hasText: 'Sigue igual' })).toBeVisible()
  await link.click()
  await dialog.getByRole('button', { name: 'En proceso', exact: true }).click()
  await expect(page.locator('.previous-finding small').filter({ hasText: 'En proceso' })).toBeVisible()
})

test('a prior visit photo opens the protected viewer and gracefully reports expired media', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page, true)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.getByRole('button', { name: 'Ver hallazgo anterior', exact: true }).click()
  await page.getByRole('dialog', { name: 'Hallazgo anterior' }).getByRole('button', { name: 'Ver fotos (1)' }).click()
  await expect(page.getByRole('dialog', { name: 'Fotos del hallazgo anterior' }).getByText('Foto vencida')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar visor' }).click()
  await expect(page.getByRole('dialog', { name: 'Hallazgo anterior' })).toBeVisible()
})

test('a technician can crop and draw on a photo in the mobile preview before saving it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  const criteria = page.locator('.workspace-panel[aria-labelledby="criteria-title"]')
  await criteria.getByRole('button', { name: 'Fotos y observación', exact: true }).click()
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 240
    canvas.height = 240
    const context = canvas.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, 240, 240)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  await criteria.locator('input[type="file"]:not([capture])').setInputFiles({
    name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  })
  await criteria.getByRole('button', { name: 'Ver fotografía 1' }).click()
  await page.getByRole('button', { name: 'Dibujar o recortar' }).click()
  const canvas = page.getByLabel('Fotografía para editar')
  const bounds = await canvas.boundingBox()
  expect(bounds).not.toBeNull()
  await page.getByRole('button', { name: 'Recortar' }).click()
  await page.mouse.move(bounds!.x + bounds!.width * 0.15, bounds!.y + bounds!.height * 0.15)
  await page.mouse.down()
  await page.mouse.move(bounds!.x + bounds!.width * 0.8, bounds!.y + bounds!.height * 0.8, { steps: 4 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Aplicar recorte' }).click()
  await page.getByRole('button', { name: 'Dibujar' }).click()
  const reduced = await canvas.boundingBox()
  expect(reduced).not.toBeNull()
  await page.mouse.move(reduced!.x + reduced!.width * 0.2, reduced!.y + reduced!.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(reduced!.x + reduced!.width * 0.7, reduced!.y + reduced!.height * 0.7, { steps: 4 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Guardar foto' }).click()
  await expect(page.getByRole('button', { name: 'Dibujar o recortar' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('vehicle fleet: mobile search, selective attention and confirmation before closing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page, false, false, 'PROGRAMADO', 'PRINCIPAL', true)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.getByRole('link', { name: 'Vehículos' }).click()
  await expect(page.getByText('150 registrados')).toBeVisible()
  await page.getByRole('button', { name: 'ABC001' }).click()
  await page.getByLabel('Buscar placa').fill('ABC145')
  await page.getByRole('button', { name: 'ABC145' }).click()
  await expect(page.getByRole('button', { name: 'Confirmar 2 atendidos' })).toBeEnabled()
  await page.getByRole('button', { name: 'Confirmar 2 atendidos' }).click()
  await expect(page).toHaveURL(/\/trabajo\/revision$/)
  expect(api.vehicleSelections).toEqual([[fleet[0]!.id, fleet[144]!.id]])
  await expect(page.getByRole('heading', { name: 'Vehículos atendidos' })).toBeVisible()
  await expect(page.getByText('2 atendidos')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('vehicle fleet: confirming zero is different from skipping the vehicle step', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const api = await setup(page, false, false, 'PROGRAMADO', 'PRINCIPAL', true)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.getByRole('link', { name: 'Cierre' }).click()
  await expect(page.getByText('Áreas y vehículos pendientes')).toBeVisible()
  await expect(page.getByText('Sin confirmar', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Finalizar servicio' })).toBeDisabled()
  await page.getByRole('button', { name: /Sin confirmar/ }).click()
  await page.getByRole('button', { name: 'Confirmar 0 atendidos' }).click()
  await expect(page).toHaveURL(/\/trabajo\/revision$/)
  expect(api.vehicleSelections).toEqual([[]])
  await expect(page.getByText('0 atendidos')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('vehicle fleet: a drafted plate persists offline across reload and syncs when back online', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page, false, false, 'PROGRAMADO', 'PRINCIPAL', true)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.getByRole('link', { name: 'Vehículos' }).click()
  await page.getByRole('button', { name: 'ABC001' }).click()
  // The checkbox is durably saved in IndexedDB before the technician leaves.
  await expect(page.getByText('Selección guardada en este celular.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'ABC001' })).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'ABC001' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Confirmar 1 atendido' }).click()
  expect(api.vehicleSelections).toHaveLength(0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
    window.dispatchEvent(new Event('online'))
  })
  await expect.poll(() => api.vehicleSelections.length).toBe(1)
  expect(api.vehicleSelections[0]).toEqual([fleet[0]!.id])
})


async function evidencePhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 120
    const context = canvas.getContext('2d')!
    context.fillStyle = '#395b70'
    context.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  return { name: 'evidencia.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

test('a camera capture can be discarded or saved once with its crop and annotations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }))
  await setup(page)
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  const criterion = page.locator('.criterion-card').first()
  await openCriterionDetails(criterion)
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    criterion.getByRole('button', { name: 'Tomar foto' }).click(),
  ])
  const photo = await evidencePhoto(page)
  await chooser.setFiles(photo)
  const review = page.getByRole('dialog', { name: 'Revisar fotografía' })
  await expect(review.getByRole('button', { name: 'Guardar foto' })).toBeEnabled()
  await review.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await expect(criterion.locator('.criterion-photo-count').filter({ hasText: '0/5' })).toBeVisible()

  await criterion.locator('input[capture]').setInputFiles(photo)
  const canvas = review.getByLabel('Fotografía para editar')
  await expect(review.getByRole('button', { name: 'Dibujar' })).toBeEnabled()
  const bounds = (await canvas.boundingBox())!
  await page.mouse.move(bounds.x + bounds.width * 0.3, bounds.y + bounds.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + bounds.height * 0.5, { steps: 4 })
  await page.mouse.up()
  await review.getByRole('button', { name: 'Recortar', exact: true }).click()
  await page.mouse.move(bounds.x + bounds.width * 0.2, bounds.y + bounds.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width * 0.8, bounds.y + bounds.height * 0.8, { steps: 4 })
  await page.mouse.up()
  await review.getByRole('button', { name: 'Guardar foto' }).click()

  await expect(review).toBeHidden()
  await expect(criterion.locator('.criterion-photo-count').filter({ hasText: '1/5' })).toBeVisible()
  await expect(criterion.getByRole('button', { name: 'Ver fotografía 2' })).toHaveCount(0)
  const saved = await criterion.getByRole('img', { name: 'Fotografía 1' }).evaluate(async image => {
    const photo = image as HTMLImageElement
    await photo.decode()
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')!
    context.drawImage(photo, 0, 0)
    const [red = 0, green = 0] = context.getImageData(photo.naturalWidth / 2, photo.naturalHeight / 2, 1, 1).data
    return { width: photo.naturalWidth, annotated: red > 180 && green > 150 }
  })
  expect(saved).toEqual({ width: 96, annotated: true })
})


test('criterion evidence requests a single linked finding with the same stored photo', async ({ page }) => {
  await setup(page)
  const path = `services/${ids.service}/criteria/${ids.criterion}/evidence/test.jpg`
  await page.route('**/criteria/*/media/upload-url', async route => {
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    await route.fulfill({ json: { storagePath: path, url: 'https://r2.example.test/demo/criterion.jpg' } })
  })
  await page.route('https://r2.example.test/demo/criterion.jpg', route => route.fulfill({
    status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'PUT, OPTIONS', 'access-control-allow-headers': 'content-type' },
  }))
  const evaluations: unknown[] = []
  await page.route(`**/api/technician/services/${ids.service}/criteria/${ids.criterion}`, async route => {
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    const input = route.request().postDataJSON() as { observation: string; evaluation: 'NC'; trackFinding: boolean; evidenceStoragePaths: string[] }
    evaluations.push(input)
    const source = servicePackage('EN_PROCESO').areas[0]!.criterios[0]!
    const criterion = { ...source, evaluacion: input.evaluation, observacion: input.observation, version: evaluations.length + 1,
      evidenciasStoragePaths: input.evidenceStoragePaths }
    await route.fulfill({ json: { criterion, removedEvidenceStoragePaths: [] } })
  })
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  const criterion = page.locator('.criterion-card').first()
  await openCriterionDetails(criterion)
  await criterion.locator('input[type="file"]:not([capture])').setInputFiles(await evidencePhoto(page))
  await criterion.getByRole('button', { name: 'No cumple', exact: true }).click()
  await expect(criterion.getByText('Escribe una observación para guardar las fotos.')).toBeVisible()
  expect(evaluations).toHaveLength(0)
  await criterion.getByRole('textbox', { name: 'Observación', exact: true }).fill('Hallazgo registrado desde el criterio')
  await criterion.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect.poll(() => evaluations.length).toBe(1)
  expect(evaluations[0]).toMatchObject({ observation: 'Hallazgo registrado desde el criterio', trackFinding: true, evidenceStoragePaths: [path] })
  await expect(criterion.getByRole('status', { name: 'Guardado' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver hallazgo anterior' })).toHaveCount(0)
})

test('the service conflict action opens the prior finding and retries the review', async ({ page }) => {
  await setup(page, true)
  const requestIds: string[] = []
  const remote = { ...servicePackage('EN_PROCESO', true).areas[0]!.hallazgos[0]!, version: 2 }
  await page.route(`**/api/technician/services/${ids.service}/areas/${ids.area}/findings/${ids.finding}/status`, async route => {
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    const input = route.request().postDataJSON() as { requestId: string; version: number }
    requestIds.push(input.requestId)
    if (requestIds.length === 1) {
      await route.fulfill({ status: 409, json: { code: 'VERSION_CONFLICT', error: 'Cambió el hallazgo.', details: { remote } } })
      return
    }
    expect(input.version).toBe(2)
    await route.fulfill({ json: { finding: { ...remote, estado: 'EN_PROCESO', resultadoSeguimiento: 'EN_PROCESO', version: 3 } } })
  })
  await page.goto(`/servicios/${ids.service}/trabajo`)
  await page.getByRole('button', { name: 'Iniciar servicio' }).click()
  await page.getByRole('button', { name: 'Ver hallazgo anterior', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Hallazgo anterior' })
  await dialog.getByRole('button', { name: 'En proceso', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Cambió el hallazgo.')
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await page.getByRole('navigation', { name: 'Ruta de navegación' }).getByRole('link', { name: 'Casa Verde' }).click()
  await page.getByRole('button', { name: 'Ver conflicto' }).click()
  await expect(dialog.getByText('Abertura junto al muro')).toBeVisible()
  await dialog.getByRole('button', { name: 'Reintentar', exact: true }).click()
  await expect.poll(() => requestIds.length).toBe(2)
  expect(requestIds[1]).not.toBe(requestIds[0])
  await expect(dialog.getByRole('alert')).toHaveCount(0)
})
