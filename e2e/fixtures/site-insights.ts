import type { Page } from '@playwright/test'
import type { MonitoringPoint, MonitoringReview, SiteFinding } from '../../src/types/siteInsights'
import type { AdminService, ServiceTechnician } from '../../src/types/adminServices'

export const uid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12,'0')}`
export const ids = { site: uid(1), client: uid(2), point: uid(3), review: uid(4), finding: uid(5), service: uid(6), area: uid(7), review2: uid(8) }
const date = '2026-10-08T13:00:00Z'
const service = { id: ids.service, number: 'SR-00000014', state: 'FINALIZADO' as const, date, technician: 'Técnico de prueba' }
const point: MonitoringPoint = { id: ids.point, number: 'P-01', areaId: ids.area, areaName: 'Cocina', areaActive: true, location: 'Bajo el mesón', trapCode: 'TRAMPA', trapName: 'Trampa adhesiva', classification: 'RASTREROS', condition: 'ACTIVO', enabled: true, createdAt: date, lastReview: service, inProgress: true }
const review: MonitoringReview = { id: ids.review, service, number: 'P-01', areaName: 'Cocina', location: 'Bajo el mesón original', trapName: 'Trampa adhesiva', previousCondition: 'ACTIVO', condition: 'ACTIVO', captures: [{ plagaCodigo: 'CUCARACHA', plagaNombreSnapshot: 'Cucaracha', cantidad: 3 }], consumption: null, chemical: null, antidote: null, notes: 'Sin novedades adicionales.', photos: [{ kind: 'REVIEW', recordId: ids.review, index: 0, label: 'Puesto P-01 · SR-00000014', date }], serviceProducts: [] }
export const finding: SiteFinding = { id: ids.finding, areaId: ids.area, areaName: 'Cocina', state: 'ABIERTO', description: 'Grieta bajo el mesón', recommendation: 'Sellar la grieta para evitar ingreso de plagas.', responsibleName: 'Encargado de mantenimiento', responsibleEmail: null, openedAt: date, closedAt: null, closingNotes: null, openingService: service, closingService: null, photos: [{ kind: 'OPENING', recordId: ids.finding, index: 0, label: 'Apertura · SR-00000014', date }] }
const responsible: ServiceTechnician = {
  id: uid(21), nombreCompleto: 'Técnico de prueba', correoGoogle: 'tecnico@example.invalid',
  activo: true, tieneCertificado: false, certificadoFechaVencimiento: null,
}
export const upcomingHistory: AdminService = {
  id: ids.service, solicitud: 'SR-00000021', tipoServicio: 'REFUERZO', estado: 'PROGRAMADO', version: 1,
  inicioProgramado: '2026-10-30T12:00:00Z', finProgramado: '2026-10-30T12:30:00Z',
  tecnicoResponsableId: responsible.id, tecnicosColaboradoresIds: [],
  clientId: ids.client, clienteNombre: 'Cliente de prueba', sedeId: ids.site,
  sedeNombre: 'Sede de prueba', tipoSede: 'NEGOCIO', direccion: 'Dirección sintética',
  servicioPrincipalId: null, inicioReal: null, finReal: null, responsable: responsible,
  colaboradores: [], contacto: { nombre: 'Contacto de prueba', celular: '+573000000001', correos: [] },
  valorServicio: 0, observaciones: '', productos: [], refuerzo: null, principal: null,
  pago: { metodoPago: null, estadoPago: 'SIN_REGISTRAR', tecnicoRecaudoPrevistoId: null,
    recaudadoPorId: null, recaudadoPorNombre: null, pagoFecha: null,
    confirmadoAt: null, confirmadoPor: null, comprobanteStoragePath: null },
  calendar: { estado: 'SINCRONIZADO', ultimaSyncAt: null, error: null },
  executionLock: null, motivoCancelacion: null, canceladoAt: null,
}
export const completedHistory: AdminService = {
  ...upcomingHistory, id: uid(15), solicitud: 'SR-00000024', tipoServicio: 'PRINCIPAL',
  estado: 'FINALIZADO', inicioProgramado: '2026-10-13T14:30:00Z',
  finProgramado: '2026-10-13T16:00:00Z', valorServicio: 105000,
  pago: { ...upcomingHistory.pago, metodoPago: 'TRANSFERENCIA', estadoPago: 'CONFIRMADO' },
}
export async function setup(page: Page) {
  const calls: string[] = []
  await page.route('**/get-session', route => route.fulfill({ json: {
    session: { id: 'session', userId: 'auth-1', token: 'e2e-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: date, updatedAt: date },
    user: { id: 'auth-1', name: 'Admin de prueba', email: 'admin@example.test', emailVerified: true, createdAt: date, updatedAt: date },
  } }))
  await page.route('https://photos.example.test/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#d9e3e8"/><rect x="250" y="160" width="300" height="180" rx="12" fill="#65727b"/><text x="400" y="395" text-anchor="middle" font-family="sans-serif" font-size="24">Evidencia de prueba</text></svg>' }))
  await page.route('https://api.example.test/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    calls.push(path)
    const send = (value: unknown) => route.fulfill({ json: value })
    if (path === '/api/session') { await send({ id: uid(20), nombreCompleto: 'Administrador de prueba', correoGoogle: 'admin@example.test', esAdmin: true, esTecnico: false, rolActivo: 'ADMINISTRADOR', requiereSeleccionRol: false }); return }
    if (path.endsWith('/pending-count')) { await send({ count: 0 }); return }
    if (path === `/api/clients/${ids.client}`) { await send({ id: ids.client, nombre: 'Cliente de prueba', tipoCliente: 'NEGOCIO', nit: 'CI-1', correos: [], activo: true, version: 1, vigenciaCertificadoMeses: 12, sedesCount: 1 }); return }
    if (path === `/api/sites/${ids.site}`) { await send({ id: ids.site, clientId: ids.client, nombre: 'Sede de prueba', direccion: 'Dirección sintética', tipoSede: 'NEGOCIO', activo: true, version: 1, correos: [], contactoPrincipalNombre: 'Contacto de prueba', contactoPrincipalCorreo: null, contactoPrincipalCelular: '+573000000001', valorServicio: 100000, periodicidadMeses: 1, duracionServicioMinutos: 60, areasCount: 1 }); return }
    if (path === `/api/clients/${ids.client}/sites`) { await send([]); return }
    if (path === '/api/admin/services/workspace') { await send({ sedes: [], tecnicos: [responsible], productos: [] }); return }
    const base = `/api/admin/sites/${ids.site}`
    const collection = (items: unknown[]) => ({ items, total: items.length, page: 1, pageSize: 20, areas: [{ value: ids.area, label: 'Cocina' }], traps: [{ value: 'TRAMPA', label: 'Trampa adhesiva' }] })
    if (path === `${base}/monitoring-points`) { await send(collection(url.searchParams.get('search')?.includes('inexistente') ? [] : [point])); return }
    if (path === `${base}/monitoring-points/${ids.point}/reviews`) { await send(collection([review, { ...review, id: ids.review2, service: { ...service, state: 'EN_PROCESO' }, photos: [{ ...review.photos[0], recordId: ids.review2, label: 'Revisión anterior' }] }])); return }
    if (path === `${base}/findings`) { await send(collection([finding])); return }
    if (path.includes('/photos/')) {
      await send(path.includes(ids.review2) ? { status: 'EXPIRED', url: null, expiresAt: null } : { status: 'AVAILABLE', url: 'https://photos.example.test/photo.svg', expiresAt: '2099-01-01T00:00:00Z' }); return
    }
    await route.fulfill({ status: 404, json: { error: 'Endpoint no previsto en la prueba' } })
  })
  await page.goto(`/clientes/${ids.client}/sedes/${ids.site}`)
  return calls
}
