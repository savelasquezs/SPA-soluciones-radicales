import type { Page, Route } from '@playwright/test'
import type { AdminService } from '../../src/types/adminServices'
import type { ServiceResultsData } from '../../src/types/serviceResults'
import { publicReportData } from '../../functions/api/service-results/public'

export const serviceId = '10000000-0000-4000-8000-000000000008'
const areaId = '10000000-0000-4000-8000-000000000009'
const now = '2026-10-09T14:00:00.000Z'
const certificateId = '10000000-0000-4000-8000-000000000014'
const evaluationId = '10000000-0000-4000-8000-000000000015'
const criterioId = '10000000-0000-4000-8000-000000000016'
export const publicToken = 'a'.repeat(43)
export const photo = (value: string) => 'services/' + serviceId + '/' + value
const sharedPhoto = photo('criteria/' + evaluationId + '/evidence/residuos.png')
const closureNote = 'Coordinar el retiro de residuos con el responsable de la sede.'
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAFUlEQVR42mNUyO5kwAaYGHAAekgAAKNBASCmAbYNAAAAAElFTkSuQmCC', 'base64')
export const result: ServiceResultsData = {
  id:serviceId, solicitud:'SR-00000008', cliente:'Empresa de prueba', nit:'900000001',
  sede:'Sucursal Central', direccion:'Calle 1', tecnico:'Laura Técnica',
  firmanteCliente:'Camila Cliente', firmaTecnico:photo('signatures/technician/tech.png'),
  firmaCliente:photo('signatures/client/client.png'),
  inicioProgramado:now,inicioReal:now,finReal:'2026-10-09T15:00:00.000Z',
  closureNotes:[closureNote],
  productos:[{nombre:'Producto A',principio:'Ingrediente A',registro:'Registro 1',lote:'L-1',dosis:'5 mL/L',metodos:'Aspersión',fichaTecnicaDisponible:true}],
  areas:[{id:areaId,nombre:'Cocina',sinAcceso:false,motivo:null,fotos:[],
    criterios:[{id:evaluationId,criterioId,nombre:'Control de residuos',evaluacion:'CP',observacion:'Mejorar disposición',fotos:[sharedPhoto]}],
    puntos:[
      {numero:'01',ubicacion:'Acceso',tipo:'Lámpara UV',estado:'BUENO',capturas:[{plagaNombreSnapshot:'Moscas',cantidad:2}],observaciones:'Correcto',foto:photo('devices/d1/review/image.png')},
      {numero:'02',ubicacion:'Bodega',tipo:'Trampa adhesiva',estado:'ACTIVO',capturas:[],observaciones:null,foto:null},
    ],
    hallazgos:[{descripcion:'Abertura',recomendacion:'Sellar',estado:'ABIERTO',responsable:'Cliente',
      fotos:[photo('findings/f1/opening/image.png')],fechaApertura:'2026-09-23T15:00:00.000Z',solicitudApertura:'SR-00000007',
      anterior:true,visitasDesdeApertura:2,
      seguimientos:[{solicitud:'SR-00000008',fecha:'2026-10-09T15:00:00.000Z',
        resultado:'SIN_CAMBIOS',observacion:'Continúa pendiente de sellado',fotos:[]}]},
    {criterioId,criterioNombre:'Control de residuos',evaluacionAperturaId:evaluationId,
      descripcion:'Mejorar disposición',recomendacion:'Revisar en la próxima visita.',estado:'ABIERTO',responsable:'Cliente',
      fotos:[sharedPhoto],fechaApertura:now,solicitudApertura:'SR-00000008',anterior:false,visitasDesdeApertura:1,seguimientos:[]},
    {descripcion:'Rejilla pendiente de cambio',recomendacion:'Cambiar la rejilla.',estado:'EN_PROCESO',responsable:'Mantenimiento',
      fotos:[],fechaApertura:'2026-09-22T15:00:00.000Z',solicitudApertura:'SR-00000006',
      anterior:true,visitasDesdeApertura:3,seguimientos:[{solicitud:'SR-00000008',fecha:'2026-10-09T15:00:00.000Z',
        resultado:'EN_PROCESO',observacion:'Repuesto solicitado.',fotos:[]}]},
    ],
  }],
  historico:[
    {solicitud:'SR-00000006',fecha:'2026-09-09T15:00:00.000Z',cumplimiento:60,capturas:5,
      puestosRevisados:{rastreros:1,voladores:1},especies:[
        {plagaCodigo:'CUCARACHA',plagaNombreSnapshot:'Cucarachas',clasificacion:'RASTREROS',cantidad:3},
        {plagaCodigo:'RATON',plagaNombreSnapshot:'Ratones',clasificacion:'RASTREROS',cantidad:1},
        {plagaCodigo:'MOSCA',plagaNombreSnapshot:'Moscas',clasificacion:'VOLADORES',cantidad:1},
      ],detallesCapturas:[
        {clasificacion:'VOLADORES',plagaCodigo:'MOSCA',plagaNombreSnapshot:'Moscas',cantidad:1,
          area:'Cocina',puesto:'UV-01',ubicacion:'Entrada'},
        {clasificacion:'RASTREROS',plagaCodigo:'CUCARACHA',plagaNombreSnapshot:'Cucarachas',cantidad:3,
          area:'Bodega',puesto:'C-01',ubicacion:'Puerta'},
        {clasificacion:'RASTREROS',plagaCodigo:'RATON',plagaNombreSnapshot:'Ratones',cantidad:1,
          area:'Bodega',puesto:'C-01',ubicacion:'Puerta'},
      ]},
    {solicitud:'SR-00000007',fecha:'2026-09-23T15:00:00.000Z',cumplimiento:75,capturas:3,
      puestosRevisados:{rastreros:1,voladores:1},especies:[
        {plagaCodigo:'CUCARACHA',plagaNombreSnapshot:'Cucarachas',clasificacion:'RASTREROS',cantidad:2},
        {plagaCodigo:'MOSCA',plagaNombreSnapshot:'Moscas',clasificacion:'VOLADORES',cantidad:1},
      ],detallesCapturas:[
        {clasificacion:'VOLADORES',plagaCodigo:'MOSCA',plagaNombreSnapshot:'Moscas',cantidad:1,
          area:'Cocina',puesto:'UV-01',ubicacion:'Entrada'},
        {clasificacion:'RASTREROS',plagaCodigo:'CUCARACHA',plagaNombreSnapshot:'Cucarachas',cantidad:2,
          area:'Baño',puesto:'C-02',ubicacion:'Desagüe'},
      ]},
    {solicitud:'SR-00000008',fecha:'2026-10-09T15:00:00.000Z',cumplimiento:80,capturas:2,
      puestosRevisados:{rastreros:1,voladores:1},especies:[
        {plagaCodigo:'MOSCA',plagaNombreSnapshot:'Moscas',clasificacion:'VOLADORES',cantidad:2},
      ],detallesCapturas:[
        {clasificacion:'VOLADORES',plagaCodigo:'MOSCA',plagaNombreSnapshot:'Moscas',cantidad:2,
          area:'Cocina',puesto:'UV-01',ubicacion:'Acceso principal'},
      ]},
  ],
}
function service(): AdminService {
  return {
    id:serviceId,solicitud:result.solicitud,tipoServicio:'PRINCIPAL',estado:'FINALIZADO',version:1,
    inicioProgramado:now,finProgramado:'2026-10-09T15:00:00.000Z',
    inicioReal:now,finReal:result.finReal,tecnicoResponsableId:areaId,tecnicosColaboradoresIds:[],
    clientId:areaId,clienteNombre:result.cliente,sedeId:areaId,sedeNombre:result.sede,direccion:result.direccion,
    servicioPrincipalId:null,responsable:{id:areaId,nombreCompleto:result.tecnico,correoGoogle:'tech@example.test',activo:true,tieneCertificado:false,certificadoFechaVencimiento:null},colaboradores:[],
    contacto:{nombre:'Contacto',celular:null,correos:[]},valorServicio:150000,observaciones:'',productos:[],
    refuerzo:null,principal:null,pago:{metodoPago:'EFECTIVO',estadoPago:'CONFIRMADO',tecnicoRecaudoPrevistoId:null,recaudadoPorId:null,recaudadoPorNombre:null,pagoFecha:null,confirmadoAt:null,confirmadoPor:null,comprobanteStoragePath:null},
    calendar:{estado:'SINCRONIZADO',ultimaSyncAt:null,error:null},executionLock:null,motivoCancelacion:null,canceladoAt:null,
  }
}
function vehicleVisit(id: string, email: string) {
  const plates = ['QA101', 'QA102']
  const clientId = '10000000-0000-4000-8000-000000000025'
  const siteId = '10000000-0000-4000-8000-000000000026'
  const report = JSON.parse(JSON.stringify(result).replaceAll(serviceId, id).replaceAll(result.solicitud, 'QA-0103')) as ServiceResultsData
  Object.assign(report, {
    cliente: 'Logística Horizonte QA', sede: 'Patio de operaciones',
    vehiclesEnabled: true, attendedVehicles: plates,
    closureNotes: [...result.closureNotes!, 'Revisar los sellos de los vehículos antes del próximo despacho.'],
  })
  return {
    report,
    customerEmails: [email],
    client: { id: clientId, nombre: report.cliente, tipoCliente: 'NEGOCIO', nit: report.nit, correos: [email],
      activo: true, version: 1, vigenciaCertificadoMeses: 12, sedesCount: 1 },
    site: { id: siteId, clientId, nombre: report.sede, direccion: report.direccion, tipoSede: 'NEGOCIO',
      activo: true, version: 1, correos: [], heredaCorreosCliente: true, manejaRefuerzo: false,
      manejaVehiculos: true, generaCertificadoVehiculo: true, planoStoragePath: null,
      vigenciaCertificadoVehiculoMeses: 12, contactoPrincipalNombre: report.firmanteCliente,
      contactoPrincipalCorreo: email, contactoPrincipalCelular: '', valorServicio: 150000,
      periodicidadMeses: 1, duracionServicioMinutos: 60, areasCount: report.areas.length },
    vehicles: [...plates, 'QA103'].map((placa, index) => ({
      id: '10000000-0000-4000-8000-00000000004' + index, siteId, placa, activo: true, version: 1,
    })),
    certificates: [
      { id: certificateId, type: 'ESTABLECIMIENTO', label: 'Establecimiento', expiresOn: '2027-12-07' },
      ...plates.map((plate, index) => ({
        id: '10000000-0000-4000-8000-00000000003' + index, type: 'VEHICULO', label: plate, expiresOn: '2027-12-07',
      })),
    ],
  }
}

export async function setup(page: Page, role: 'ADMINISTRADOR' | 'TECNICO', expiredSignatures = false,
  visit?: ReturnType<typeof vehicleVisit> & { token: string; gmailConnected?: boolean }) {
  const requests: Record<string, unknown>[] = []
  let publicHasAuthorization = false
  const report = visit?.report ?? result
  const servicePath = '/api/admin/services/' + report.id
  const record = { ...service(), id: report.id, solicitud: report.solicitud, clienteNombre: report.cliente,
    sedeNombre: report.sede, closureNotes: report.closureNotes,
    ...(visit ? { clientId: visit.client.id, sedeId: visit.site.id, tipoSede: 'NEGOCIO',
      contacto: { nombre: visit.site.contactoPrincipalNombre, celular: null, correos: visit.customerEmails } } : {}),
  }
  await page.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-report-printed', 'true')
  })
  await page.route('**/get-session', route => route.fulfill({json:{
    session:{id:'session',userId:'auth-1',token:'test-token',expiresAt:'2099-01-01T00:00:00.000Z',createdAt:now,updatedAt:now},
    user:{id:'auth-1',name:'Admin',email:'admin@example.test',emailVerified:true,createdAt:now,updatedAt:now},
  }}))
  await page.context().route('https://r2.example.test/**', route => route.request().url().endsWith('.pdf')
    ? route.fulfill({status:200,contentType:'text/html',body:'Ficha técnica de prueba'})
    : route.fulfill({status:200,contentType:'image/png',body:png}))
  await page.route('https://api.example.test/api/**', async (route: Route) => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'OPTIONS') return route.fulfill({status:204})
    if (url.pathname === '/api/session') return route.fulfill({json:{
      id:areaId,nombreCompleto:'Persona de prueba',correoGoogle:'admin@example.test',
      esAdmin:role==='ADMINISTRADOR',esTecnico:role==='TECNICO',rolActivo:role,requiereSeleccionRol:false,
    }})
    if (url.pathname === '/api/admin/services/workspace') return route.fulfill({json:{sedes:[],tecnicos:[],productos:[]}})
    if (url.pathname === '/api/admin/services/pending-count') return route.fulfill({json:{count:0}})
    if (visit && route.request().method() === 'GET') {
      if (url.pathname === '/api/clients/' + visit.client.id) return route.fulfill({json:visit.client})
      if (url.pathname === '/api/clients/' + visit.client.id + '/sites') return route.fulfill({json:[visit.site]})
      if (url.pathname === '/api/sites/' + visit.site.id) return route.fulfill({json:visit.site})
      if (url.pathname === '/api/sites/' + visit.site.id + '/vehicles') return route.fulfill({json:visit.vehicles})
    }
    if (url.pathname === '/api/admin/services') return route.fulfill({json:{items:visit ? [service(), record] : [service()],total:visit ? 2 : 1,page:1,pageSize:25,pendingCount:0}})
    if (url.pathname === servicePath) return route.fulfill({json:record})
    if (url.pathname === servicePath + '/report-sharing' && route.request().method()==='GET') return route.fulfill({json:{registeredEmails:visit?.customerEmails ?? ['sede@example.test','cliente@example.test'],certificates:visit?.certificates ?? [{id:certificateId,type:'ESTABLECIMIENTO',label:'Establecimiento',expiresOn:'2027-10-09'}],activeLinks:0,lastSharedAt:null,gmailConnected:visit?.gmailConnected ?? true}})
    if (url.pathname === servicePath + '/report-sharing/send') {
      if (visit?.gmailConnected === false) return route.fulfill({status:503,json:{error:'La vista local no está conectada a Gmail.'}})
      requests.push(route.request().postDataJSON())
      return route.fulfill({json:{sent:true,linkExpiresAt:'2027-03-07T00:00:00Z',attachmentCount:visit?.certificates.length ?? 1}})
    }
    if (url.pathname === servicePath + '/report-sharing/revoke') return route.fulfill({json:{revoked:1}})
    if (url.pathname === '/api/public/reports/resolve') {
      if (visit && route.request().postDataJSON().token !== visit.token) return route.fulfill({status:404,json:{error:'Informe no encontrado'}})
      publicHasAuthorization ||= !!route.request().headers()['authorization']
      return route.fulfill({json:{data:publicReportData({
        ...report, firmaTecnicoVencida: expiredSignatures, firmaClienteVencida: expiredSignatures,
      })}})
    }
    if (url.pathname === '/api/public/reports/product-sheet') {publicHasAuthorization ||= !!route.request().headers()['authorization'];return route.fulfill({json:{url:'https://r2.example.test/ficha.pdf'}})}
    if (url.pathname === servicePath + '/results/product-sheet') return route.fulfill({json:{url:'https://r2.example.test/ficha.pdf'}})
    if (url.pathname === '/api/public/reports/media') {
      if (visit && route.request().postDataJSON().token !== visit.token) return route.fulfill({status:404,json:{error:'Informe no encontrado'}})
      publicHasAuthorization ||= !!route.request().headers()['authorization']
      const { mediaId } = route.request().postDataJSON()
      return route.fulfill({ json: { url: 'https://r2.example.test/' + encodeURIComponent(mediaId) + '.png' } })
    }
    if (url.pathname === servicePath + '/results') return route.fulfill({json:{data:{
      ...report, firmaTecnicoVencida: expiredSignatures, firmaClienteVencida: expiredSignatures,
    }}})
    if (url.pathname === servicePath + '/media/read-url') return route.fulfill({json:{url:'https://r2.example.test/' + encodeURIComponent(url.searchParams.get('path') || '') + '.png'}})
    return route.fulfill({status:404,json:{error:'Ruta inesperada: ' + url.pathname}})
  })
  return { requests, publicHasAuthorization: () => publicHasAuthorization }
}
