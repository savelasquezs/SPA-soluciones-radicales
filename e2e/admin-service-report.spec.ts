import { expect, test, type Page, type Route } from '@playwright/test'
import type { AdminService } from '../src/types/adminServices'
import type { ServiceResultsData } from '../src/types/serviceResults'
import { todayBogota } from '../src/helpers/adminServices'
import { publicReportData } from '../functions/api/service-results/public'

const serviceId = '10000000-0000-4000-8000-000000000008'
const areaId = '10000000-0000-4000-8000-000000000009'
const now = '2026-10-09T14:00:00.000Z'
const certificateId = '10000000-0000-4000-8000-000000000014'
const evaluationId = '10000000-0000-4000-8000-000000000015'
const criterioId = '10000000-0000-4000-8000-000000000016'
const publicToken = 'a'.repeat(43)
const photo = (value: string) => 'services/' + serviceId + '/' + value
const sharedPhoto = photo('criteria/' + evaluationId + '/evidence/residuos.png')
const closureNote = 'Coordinar el retiro de residuos con el responsable de la sede.'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAFUlEQVR42mNUyO5kwAaYGHAAekgAAKNBASCmAbYNAAAAAElFTkSuQmCC', 'base64')
const result: ServiceResultsData = {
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

async function setup(page: Page, role: 'ADMINISTRADOR' | 'TECNICO', expiredSignatures = false,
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

test('Historial ofrece informe solo administrativo y A4 con fotografías y ambas firmas', async ({page}) => {
  await setup(page, 'ADMINISTRADOR')
  const day = todayBogota()
  await page.goto('/servicios?tab=history&from=' + day + '&to=' + day)
  const link = page.getByRole('link', {name:'Abrir informe de SR-00000008'})
  await expect(link).toBeVisible({timeout:15_000})
  await link.click()
  await expect(page).toHaveURL(new RegExp('/servicios/' + serviceId + '/informe'))
  await expect(page.getByRole('heading',{name:'Informe técnico de servicio'})).toBeVisible()
  await expect(page.getByText('Producto A')).toBeVisible()
  await expect(page.getByText('Control de residuos', { exact:true })).toBeVisible()
  await expect(page.getByText('Abertura')).toBeVisible()
  await expect(page.getByText('Pendiente anterior')).toBeVisible()
  await expect(page.getByText('Continúa pendiente de sellado')).toBeVisible()
  await expect(page.getByRole('img',{name:'Firma del técnico'})).toBeVisible()
  await expect(page.getByRole('img',{name:'Firma de conformidad del cliente'})).toBeVisible()
  const print = page.getByRole('button',{name:'Imprimir / Guardar PDF'})
  await expect(print).toBeEnabled()
  await print.click()
  await expect(page.locator('body')).toHaveAttribute('data-report-printed','true')
  await expect(page.getByText('Vista administrativa · Sin compartir')).toBeVisible()
  await expect(page.getByText('QR')).toHaveCount(0)
})

test('el informe y los resultados administrativos conservan las notas y enlazan el hallazgo a su criterio', async ({page}) => {
  await setup(page, 'ADMINISTRADOR')
  await page.setViewportSize({width:390,height:844})
  await page.goto('/servicios/' + serviceId)
  await expect(page.getByRole('heading',{name:'Observaciones y recomendaciones del cierre'})).toBeVisible()
  await expect(page.getByText(closureNote,{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Ver resultados'}).click()
  const results = page.getByRole('dialog',{name:/Resultados/})
  await results.getByRole('button',{name:'Ver hallazgo de Control de residuos'}).click()
  await expect(results.getByRole('tab',{name:'Hallazgos'})).toHaveAttribute('aria-selected','true')
  await expect(results.locator('.result-section:focus')).toContainText('Mejorar disposición')
  await results.getByRole('tab',{name:'Detalles'}).click()
  await expect(results.getByText(closureNote,{exact:true})).toBeVisible()

  await page.goto('/servicios/' + serviceId + '/informe')
  await expect(page.getByText('Mejorar disposición',{exact:true})).toHaveCount(1)
  const findingLink = page.getByRole('link',{name:'Ver hallazgo del criterio'})
  await expect(findingLink).toBeVisible()
  const linked = page.locator(await findingLink.getAttribute('href') ?? '#missing')
  await expect(linked).toContainText('Mejorar disposición')
  await expect(linked.getByRole('img',{name:'Apertura · SR-00000008 · Foto 1'})).toBeVisible()
  await expect(page.locator('.report-finding').filter({hasText:'Rejilla pendiente de cambio'}).locator('.report-finding__badge')).toHaveText('En proceso')
  await expect(page.getByText('Sigue igual',{exact:true})).toBeVisible()
  await expect(page.getByText(closureNote,{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  const publicResponse = page.waitForResponse(response => response.url().endsWith('/api/public/reports/resolve'))
  await page.goto('/informe/consulta/'+publicToken)
  expect(await (await publicResponse).text()).not.toContain(evaluationId)
  await expect(page.getByRole('link',{name:'Ver hallazgo del criterio'})).toBeVisible()
  await expect(page.getByText('Mejorar disposición',{exact:true})).toHaveCount(1)
  await page.emulateMedia({media:'print'})
  await expect(page.getByText(closureNote,{exact:true})).toBeVisible()
})

test('el informe del cliente reúne vehículos, notas de cierre y fotos de hallazgos', async ({page}) => {
  const email = 'vehiculos@example.test'
  const visit = { ...vehicleVisit('10000000-0000-4000-8000-000000000029', email), token: 'b'.repeat(43) }
  const { requests } = await setup(page, 'ADMINISTRADOR', false, visit)
  await page.goto('/clientes/' + visit.client.id + '/sedes/' + visit.site.id + '?tab=vehicles')
  await expect(page.getByRole('row',{name:/QA103/})).toBeVisible()
  await page.goto('/servicios/' + visit.report.id + '/informe')
  await page.getByRole('button',{name:'Enviar informe',exact:true}).click()
  const dialog = page.getByRole('dialog',{name:'Enviar informe'})
  await dialog.getByRole('checkbox',{name:email}).check()
  await dialog.getByRole('button',{name:'Enviar informe',exact:true}).click()
  await expect.poll(() => requests[0]).toMatchObject({recipients:[email],certificateIds:[]})

  await page.goto('/informe/consulta/' + visit.token)
  const vehicles = page.getByRole('region',{name:'Vehículos atendidos'})
  await expect(vehicles).toContainText('QA101')
  await expect(vehicles).toContainText('QA102')
  await expect(vehicles).not.toContainText('QA103')
  await expect(page.getByRole('region',{name:'Observaciones y recomendaciones'}).getByRole('listitem')).toHaveCount(2)
  const photo = page.getByRole('img',{name:'Apertura · QA-0103 · Foto 1'})
  await expect(photo).toBeVisible()
  await photo.scrollIntoViewIfNeeded()
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await page.emulateMedia({media:'print'})
  await expect(photo).toBeVisible()
  await expect(page.getByText(visit.report.closureNotes![1]!,{exact:true})).toBeVisible()
})

test('las tendencias interactivas muestran cifras y variación por mouse, teclado y toque sin alterar el A4', async ({page}) => {
  await setup(page, 'ADMINISTRADOR')
  await page.goto('/servicios/' + serviceId + '/informe')
  const complianceChart = page.getByTestId('mip-compliance-chart')
  const capturesChart = page.getByTestId('mip-captures-chart')
  await expect(complianceChart).toBeVisible()
  await expect(capturesChart).toBeVisible()
  await expect(page.getByTestId('mip-compliance-delta')).toHaveText('+5 pp')
  await expect(page.getByTestId('mip-captures-delta')).toHaveText('-1 captura')
  await expect(page.locator('.report-trend-figure__head p, .report-species-figure__head p')).toHaveCount(0)
  await expect(page.getByTestId('mip-trend-summary')).toHaveCount(0)
  await page.getByTestId('mip-compliance-visit-2').hover()
  await expect(page.getByTestId('mip-compliance-tooltip')).toContainText('80 %')
  await expect(page.getByTestId('mip-compliance-tooltip')).toContainText('+5 pp')
  await page.getByTestId('mip-captures-visit-0').focus()
  await expect(page.getByTestId('mip-captures-tooltip')).toContainText('5 capturas')
  await page.getByTestId('mip-captures-visit-2').hover()
  await expect(page.getByTestId('mip-captures-tooltip')).toContainText('2 capturas')
  await expect(page.getByTestId('mip-captures-tooltip')).toContainText('Rastreros: 0')
  await page.setViewportSize({width:390,height:844})
  await page.getByTestId('mip-captures-visit-1').click()
  await expect(page.getByTestId('mip-captures-tooltip')).toContainText('3 capturas')
  await page.emulateMedia({media:'print'})
  await expect(page.getByTestId('mip-compliance-chart').locator('.report-trend-figure__value').filter({hasText:'80 %'})).toBeVisible()
  await expect(page.getByTestId('mip-captures-chart').locator('.report-trend-figure__value').filter({hasText:'2'}).last()).toBeVisible()
  await expect(page.getByTestId('mip-captures-tooltip')).toBeHidden()
})

test('permite ampliar gráficas y consultar capturas por ubicación con guía táctil',async ({page})=>{
  await setup(page,'ADMINISTRADOR')
  await page.setViewportSize({width:390,height:844})
  await page.goto('/servicios/'+serviceId+'/informe')
  await expect(page.getByRole('heading',{name:'¿Cómo han cambiado los resultados?'})).toBeVisible()
  const species=page.getByTestId('mip-species-voladores')
  const visit=page.getByTestId('mip-species-visit-voladores-2')
  await visit.hover()
  await expect(species.locator('.report-species-figure__guide')).toHaveCount(1)
  await expect(page.getByTestId('mip-species-tooltip-voladores')).toContainText('Cocina')
  await expect(page.getByTestId('mip-species-tooltip-voladores')).toContainText('Acceso principal')
  await page.getByRole('button',{name:'Ampliar Insectos que vuelan · Lámparas UV'}).click()
  const modal=page.getByRole('dialog')
  await expect(modal).toBeVisible()
  await expect(modal.getByRole('heading',{name:'Insectos que vuelan · Lámparas UV'})).toBeVisible()
  await expect(modal.getByRole('table')).toContainText('Acceso principal')
  await expect(modal.getByRole('table')).toContainText('Moscas')
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)
  await page.getByRole('button',{name:'Ampliar Capturas registradas en las trampas'}).click()
  await expect(page.getByRole('dialog').getByTestId('mip-captures-chart-expanded')).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('Voladores')
  await expect(page.getByRole('dialog')).toContainText('Rastreros')
  await page.keyboard.press('Escape')
  await page.emulateMedia({media:'print'})
  await expect(page.getByTestId('mip-captures-chart')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('agrupa capturas por especie y solo detalla puestos con capturas en informe público e impresión',async ({page})=>{
  await setup(page,'ADMINISTRADOR')
  await page.goto('/servicios/'+serviceId+'/informe')
  const table=page.getByTestId('mip-captures-detail')
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table).toContainText('2 Moscas')
  await expect(table).toContainText('Acceso')
  await expect(table).not.toContainText('Bodega')
  const flyers=page.getByTestId('mip-species-voladores')
  const crawlers=page.getByTestId('mip-species-rastreros')
  await expect(flyers).toContainText('Moscas')
  await expect(crawlers).toContainText('Cucarachas')
  await expect(crawlers).toContainText('Ratones')
  await expect(crawlers.locator('svg rect[aria-label*="Cucarachas: 3 capturas"]')).toHaveCount(1)
  await expect(page.getByText('1 sin capturas.',{exact:false})).toBeVisible()
  await page.emulateMedia({media:'print'})
  await expect(flyers.locator('svg.report-species-figure__svg')).toBeVisible()
  await expect(crawlers.locator('svg.report-species-figure__svg')).toBeVisible()
  await page.goto('/informe/consulta/'+publicToken)
  await expect(page.getByTestId('mip-species-voladores')).toBeVisible()
  await expect(page.getByTestId('mip-captures-detail')).toContainText('2 Moscas')
})


test('los cuatro visores ampliados conservan contraste en modo claro y oscuro en móviles',async ({page})=>{
  test.slow() // Cuatro gráficos y varios anchos en ambos temas.
  await setup(page,'ADMINISTRADOR')
  const themes=[
    {mode:'light',surface:'rgb(255, 255, 255)',ink:'rgb(29, 52, 69)',
      muted:'rgb(96, 116, 130)',raised:'rgb(244, 248, 250)'},
    {mode:'dark',surface:'rgb(23, 29, 35)',ink:'rgb(237, 242, 248)',
      muted:'rgb(170, 185, 199)',raised:'rgb(32, 44, 53)'},
  ] as const
  const charts=[
    {title:'Insectos que vuelan · Lámparas UV',id:'mip-species-chart-voladores-expanded',species:'voladores'},
    {title:'Plagas rastreras · Trampas y cebaderos',id:'mip-species-chart-rastreros-expanded',species:'rastreros'},
    {title:'Cumplimiento de las medidas de prevención',id:'mip-compliance-chart-expanded'},
    {title:'Capturas registradas en las trampas',id:'mip-captures-chart-expanded'},
  ] as const

  for(const theme of themes){
    for(const width of theme.mode==='dark'?[320,360,390]:[360]){
      await page.setViewportSize({width,height:780})
      await page.goto('/servicios/'+serviceId+'/informe')
      await page.evaluate(mode=>{document.documentElement.dataset.theme=mode},theme.mode)

      for(const chart of charts){
        await page.getByRole('button',{name:'Ampliar '+chart.title}).click()
        const modal=page.getByRole('dialog')
        await expect(modal).toBeVisible()
        await expect(modal).toHaveCSS('background-color',theme.surface)
        await expect(modal).toHaveCSS('color',theme.ink)
        await expect(modal.locator('.base-dialog__header')).toHaveCSS('background-color',theme.surface)
        await expect(modal.locator('.base-dialog__header h2')).toHaveCSS('color',theme.ink)
        await expect(modal.locator('.base-dialog__body')).toHaveCSS('background-color',theme.surface)

        const svg=modal.getByTestId(chart.id)
        await expect(svg).toHaveCSS('min-height','0px')
        await expect(svg.locator('.report-species-figure__axis, .report-trend-figure__axis').first())
          .toHaveCSS('fill',theme.muted)
        await expect(svg.locator('.report-species-figure__value, .report-trend-figure__value').first())
          .toHaveCSS('fill',theme.ink)
        const bounds=await svg.boundingBox()
        expect(bounds).not.toBeNull()
        expect(bounds!.width).toBeLessThanOrEqual(width)
        expect(bounds!.height).toBeGreaterThan('species' in chart?130:115)
        expect(bounds!.height).toBeLessThan(210)
        if('species' in chart)await expect(svg).toHaveAttribute('viewBox','0 0 360 204')

        const tooltip=modal.locator('.report-species-figure__tooltip, .report-trend-figure__tooltip')
        await expect(tooltip).toHaveCSS('color',theme.ink)
        await expect(tooltip).toHaveCSS('background-color',theme.raised)
        if('species' in chart){
          await expect(modal.locator('.report-species-figure__legend')).toHaveCSS('color',theme.ink)
          if(chart.species==='rastreros')
            await modal.getByTestId('mip-species-visit-rastreros-0-expanded').focus()
          const table=modal.getByRole('table')
          await expect(table).toBeVisible()
          await expect(table.locator('td').first()).toHaveCSS('color',theme.ink)
          await expect(table.locator('th').first()).toHaveCSS('background-color',theme.raised)
          await expect(table.locator('th').first()).toHaveCSS('color',theme.muted)
        }else if(chart.id==='mip-captures-chart-expanded'){
          await expect(modal.locator('.report-trend-figure__legend')).toHaveCSS('color',theme.ink)
        }
        expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
        await page.keyboard.press('Escape')
        await expect(modal).toHaveCount(0)
      }
    }
  }
  await page.emulateMedia({media:'print'})
  await expect(page.getByTestId('mip-compliance-chart')).toBeVisible()
})

test('en móvil las capturas usan una tabla con encabezados reales y filas, no tarjetas de productos',async ({page})=>{
  await setup(page,'ADMINISTRADOR')
  await page.setViewportSize({width:360,height:800})
  await page.goto('/servicios/'+serviceId+'/informe')
  const table=page.getByTestId('mip-captures-detail')
  await expect(table).toBeVisible()
  await expect(table).toHaveCSS('display','table')
  await expect(table.locator('thead')).toHaveCSS('display','table-header-group')
  await expect(table.locator('tbody tr').first()).toHaveCSS('display','table-row')
  await expect(table.getByRole('columnheader',{name:'Área'})).toBeVisible()
  await expect(table.getByRole('columnheader',{name:'Puesto / Trampa / Ubicación'})).toBeVisible()
  await expect(table.getByRole('columnheader',{name:'Capturas registradas'})).toBeVisible()
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await expect(table.locator('tbody tr:first-child td')).toHaveCount(3)
  await expect(table.locator('tbody tr:first-child td').nth(0)).toContainText('Cocina')
  await expect(table.locator('tbody tr:first-child td').nth(1)).toContainText('Puesto 01')
  await expect(table.locator('tbody tr:first-child td').nth(1)).toContainText('Lámpara UV')
  await expect(table.locator('tbody tr:first-child td').nth(1)).toContainText('Acceso')
  await expect(table.locator('tbody tr:first-child td').nth(2)).toContainText('2 Moscas')
  await expect(table).not.toContainText('Producto')
  const productTable=page.locator('table.report-products-table')
  await expect(productTable).toHaveCSS('display','block')
  await page.setViewportSize({width:320,height:720})
  await expect(table).toHaveCSS('display','table')
  await expect(table.getByRole('columnheader',{name:'Capturas registradas'})).toBeVisible()
  await page.emulateMedia({media:'print'})
  await expect(table.locator('thead')).toHaveCSS('display','table-header-group')
})

test('un técnico no puede abrir el informe administrativo por URL', async ({page}) => {
  await setup(page, 'TECNICO')
  await page.goto('/servicios/' + serviceId + '/informe')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading',{name:'Informe técnico de servicio'})).toHaveCount(0)
})


test('El administrador añade destinatarios arriba y envía los certificados automáticos', async ({page}) => {
  const { requests } = await setup(page,'ADMINISTRADOR')
  await page.goto('/servicios/' + serviceId + '/informe')
  await page.getByRole('button',{name:'Enviar informe'}).click()
  await expect(page.getByRole('heading',{name:'Enviar informe'})).toBeVisible()
  await expect(page.getByText('sede@example.test')).toBeVisible()
  const editor = page.locator('details.email-composer')
  await expect(editor).not.toHaveAttribute('open', '')
  await editor.locator('summary').click()
  await expect(editor).toHaveAttribute('open', '')
  await page.getByLabel('Asunto', { exact:true }).fill('Informe MIP personalizado')
  await page.getByLabel('Mensaje', { exact:true }).fill('Buenas tardes, compartimos su informe.')
  await editor.locator('summary').click()
  await expect(editor).not.toHaveAttribute('open', '')
  await page.getByLabel('sede@example.test').check()
  await page.getByLabel('Agregar otro correo').fill('Extra@Example.test')
  await expect(page.getByRole('button',{name:'Añadir'})).toHaveClass(/base-button--primary/)
  await page.getByRole('button',{name:'Añadir'}).click()
  await expect(page.getByRole('checkbox',{name:'extra@example.test',exact:true})).toBeChecked()
  await expect(page.locator('.send-report__choice').first()).toContainText('extra@example.test')
  await expect(page.getByText('Certificados incluidos', {exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Enviar informe',exact:true}).last().click()
  await expect(page.getByRole('heading',{name:'Enviar informe'})).toHaveCount(0)
  expect(requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({
    recipients:['extra@example.test','sede@example.test'],
    certificateIds:[],
    origin:new URL(page.url()).origin,
    subject:'Informe MIP personalizado',
    message:'Buenas tardes, compartimos su informe.',
  })
})

test('el enlace público se abre sin sesión y no solicita autorización ni muestra acciones administrativas', async ({page}) => {
  const state = await setup(page,'TECNICO')
  await page.goto('/informe/consulta/' + publicToken)
  await expect(page.getByRole('heading',{name:'Informe técnico de servicio'})).toBeVisible()
  await expect(page.getByRole('img',{name:'Firma del técnico'})).toBeVisible()
  await expect(page.getByRole('img',{name:'Firma de conformidad del cliente'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Guardar PDF'})).toBeVisible()
  await expect(page.getByTestId('mip-compliance-chart')).toBeVisible()
  await expect(page.getByTestId('mip-captures-chart')).toBeVisible()
  await expect(page.getByRole('button',{name:'Enviar informe'})).toHaveCount(0)
  expect(state.publicHasAuthorization()).toBe(false)
})


test('el cliente cambia el tema de los gráficos y el PDF conserva la paleta clara', async ({page}) => {
  await setup(page, 'ADMINISTRADOR')
  await page.goto('/informe/consulta/' + publicToken)
  const theme = page.getByTestId('mip-public-theme')
  const document = page.locator('.report-document')
  await theme.selectOption('light')
  await expect(theme).toHaveValue('light')
  await expect(document).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await theme.selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(document).toHaveCSS('background-color', 'rgb(23, 29, 35)')
  await expect(page.getByTestId('mip-compliance-chart').locator('line').first())
    .toHaveCSS('stroke', 'rgb(67, 85, 100)')
  await expect(page.getByTestId('mip-species-voladores').locator('.report-species-figure__bar').first())
    .toHaveCSS('filter', 'brightness(1.25) saturate(1.05)')
  await page.reload()
  await expect(theme).toHaveValue('dark')
  await expect(document).toHaveCSS('background-color', 'rgb(23, 29, 35)')
  await page.getByRole('button',{name:'Ampliar Plagas rastreras · Trampas y cebaderos'}).click()
  const darkDialog=page.getByRole('dialog')
  await expect(darkDialog).toHaveCSS('background-color','rgb(23, 29, 35)')
  await expect(darkDialog.locator('.report-species-figure__legend')).toHaveCSS('color','rgb(237, 242, 248)')
  await page.keyboard.press('Escape')
  await expect(darkDialog).toHaveCount(0)
  await page.emulateMedia({media:'print'})
  await expect(document).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(document).toHaveCSS('color', 'rgb(29, 52, 69)')
  await expect(page.getByTestId('mip-compliance-chart').locator('line').first())
    .toHaveCSS('stroke', 'rgb(221, 231, 237)')
  await expect(page.getByTestId('mip-species-voladores').locator('.report-species-figure__bar').first())
    .toHaveCSS('filter', 'none')
  await expect(theme).toBeHidden()
  await page.emulateMedia({media:'screen'})
  await theme.selectOption('system')
  await page.emulateMedia({colorScheme:'dark'})
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await theme.selectOption('light')
  await expect(document).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

test('el informe administrativo y el cliente muestran enlace de ficha técnica solo cuando existe',async({page})=>{
  const state=await setup(page,'ADMINISTRADOR')
  await page.goto('/servicios/'+serviceId+'/informe')
  const sheet=page.getByRole('button',{name:'Ver ficha técnica de Producto A'})
  await expect(sheet).toBeVisible()
  const pending=page.waitForEvent('popup')
  await sheet.click()
  const popup=await pending
  await expect.poll(()=>popup.url()).toContain('r2.example.test/ficha.pdf')
  await popup.close()
  await page.goto('/informe/consulta/'+publicToken)
  await expect(sheet).toBeVisible()
  const publicPopup=page.waitForEvent('popup')
  await sheet.click()
  const publicTab=await publicPopup
  await expect.poll(()=>publicTab.url()).toContain('r2.example.test/ficha.pdf')
  await publicTab.close()
  expect(state.publicHasAuthorization()).toBe(false)
})

test('informes administrativo y público se imprimen después de vencer ambas firmas, conservando sus nombres', async ({ page }) => {
  await setup(page, 'ADMINISTRADOR', true)
  await page.goto('/servicios/' + serviceId + '/informe')
  await expect(page.getByText('Firma de Camila Cliente (vencida)')).toBeVisible()
  await expect(page.getByText('Firma de Laura Técnica (vencida)')).toBeVisible()
  await expect(page.getByText('Firma vencida · imagen eliminada')).toHaveCount(2)
  await expect(page.getByRole('img', { name: 'Firma del técnico' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Imprimir / Guardar PDF' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-report-printed', 'true')
  await page.goto('/informe/consulta/' + publicToken)
  await expect(page.getByText('Firma de Camila Cliente (vencida)')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar PDF' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-report-printed', 'true')
})

test('el correo escrito se incorpora al enviar aunque no se pulse Añadir', async ({page}) => {
  const {requests}=await setup(page,'ADMINISTRADOR')
  await page.setViewportSize({width:390,height:844})
  await page.goto('/servicios/'+serviceId+'/informe')
  await page.getByRole('button',{name:'Enviar informe',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Enviar informe'})
  await dialog.getByLabel('Agregar otro correo').fill('nuevo@example.test')
  await expect(dialog.getByRole('button',{name:'Añadir'})).toBeEnabled()
  await expect(dialog.getByRole('button',{name:'Enviar informe',exact:true})).toBeEnabled()
  await page.screenshot({path:'test-results/report-mail-mobile.png',fullPage:false})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.setViewportSize({width:1280,height:900})
  await page.screenshot({path:'test-results/report-mail-desktop.png',fullPage:false})
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'))
  await page.screenshot({path:'test-results/report-mail-mobile-dark.png',fullPage:false})
  await dialog.getByRole('button',{name:'Enviar informe',exact:true}).click()
  await expect(dialog).toHaveCount(0)
  expect(requests[0]).toMatchObject({recipients:['nuevo@example.test'],certificateIds:[]})
})
