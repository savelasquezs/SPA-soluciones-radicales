import type { Page } from '@playwright/test'
import type { ClienteCartera, EntregaEfectivo, Pago, RegistrarPago, ServicioCartera, TecnicoCaja } from '../../src/types/finance'

const uid = (n: number) => '50000000-0000-4000-8000-' + String(n).padStart(12, '0')
export const ids = {admin:uid(1),tech:uid(2),client:uid(3),paid:uid(4),scheduled:uid(5),review:uid(6),receipt:uid(7),delivery:uid(8)}
const day = '2026-10-09T14:00:00.000Z'
const business = 'Negocio de demostración'

export async function setupFinance(page: Page, role: 'ADMINISTRADOR' | 'TECNICO', mockAuthentication=true) {
  const technician='Técnico de demostración'
  const admin='Administración de demostración'
  const actor = role==='TECNICO' ? {id:ids.tech,name:technician} : {id:ids.admin,name:admin}
  const client: ClienteCartera = {
    id:ids.client,nombre:business,modalidadCobro:'POR_SERVICIO',plazoPagoDias:0,
    realizado:180000,pagado:0,saldo:180000,anticipos:0,
  }
  const balance: TecnicoCaja = {id:ids.tech,nombre:technician,recaudado:120000,recaudadoHoy:120000,entregado:20000,entregadoHoy:20000,saldo:100000}
  const deliveries: EntregaEfectivo[] = [{
    id:ids.delivery,tecnicoId:ids.tech,monto:20000,fechaHora:day,registradoPorNombre:admin,
    observacion:'Entrega de demostración',anuladoAt:null,
  }]
  const services: ServicioCartera[] = [
    {id:ids.paid,solicitud:'SR-DEMO-010',sedeNombre:'Sede Norte',fecha:day,estado:'FINALIZADO',valor:180000,abonado:0,porConfirmar:25000,saldo:180000,disponible:155000,vencimiento:day},
    {id:ids.scheduled,solicitud:'SR-DEMO-011',sedeNombre:'Sede Sur',fecha:'2026-10-12T14:00:00Z',estado:'PROGRAMADO',valor:95000,abonado:0,porConfirmar:0,saldo:95000,disponible:95000,vencimiento:null},
  ]
  const prior: Pago = {
    id:ids.review,clienteId:ids.client,clienteNombre:business,metodo:'TRANSFERENCIA',estado:'PENDIENTE',monto:25000,
    recaudadoPorId:ids.tech,recaudadoPorNombre:technician,registradoPorNombre:technician,observacion:'Cobro de demostración',
    motivoRevision:null,fechaPago:day,comprobanteDisponible:role==='ADMINISTRADOR',
    aplicaciones:[{servicioId:ids.paid,solicitud:'SR-DEMO-010',monto:25000}],
  }
  const movements: Pago[] = [{
    ...prior,id:ids.receipt,metodo:'EFECTIVO',estado:'CONFIRMADO',monto:120000,comprobanteDisponible:false,
    aplicaciones:[{servicioId:ids.paid,solicitud:'SR-DEMO-009',monto:120000}],
  }]
  const generated: Pago[]=[]
  const reports: Pago[]=[prior]
  const decisions: string[]=[]
  if(mockAuthentication) {
    await page.route('**/get-session',route=>route.fulfill({json:{
      session:{id:'demo-session',userId:'auth-demo',token:'demo-token',expiresAt:'2099-01-01T00:00:00.000Z',createdAt:day,updatedAt:day},
      user:{id:'auth-demo',name:actor.name,email:'cuenta@example.test',emailVerified:true,createdAt:day,updatedAt:day},
    }}))
    await page.route('https://api.example.test/api/session',route=>route.request().method()==='OPTIONS'
      ? route.fulfill({status:204})
      : route.fulfill({json:{
        id:actor.id,nombreCompleto:actor.name,correoGoogle:'cuenta@example.test',
        esAdmin:role==='ADMINISTRADOR',esTecnico:role==='TECNICO',rolActivo:role,requiereSeleccionRol:false,
      }}))
  }
  function recalculate() {
    client.pagado=0
    client.anticipos=0
    for(const service of services) {
      const sumFor = (state: string) => [...reports,...generated].filter(p=>p.estado===state)
        .flatMap(p=>p.aplicaciones).filter(a=>a.servicioId===service.id)
        .reduce((sum,a)=>sum+a.monto,0)
      service.abonado=sumFor('CONFIRMADO')
      service.porConfirmar=sumFor('PENDIENTE')
      service.saldo=service.valor-service.abonado
      service.disponible=service.saldo-service.porConfirmar
      if(service.estado==='FINALIZADO') client.pagado+=service.abonado
      else client.anticipos+=service.abonado
    }
    client.saldo=client.realizado-client.pagado
  }
  await page.route('https://upload.example.test/**',route=>route.fulfill({status:204,headers:{
    'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'PUT, OPTIONS','Access-Control-Allow-Headers':'Content-Type',
  }}))
  await page.route('https://api.example.test/api/finance/**', async route=>{
    const request=route.request()
    if(request.method()==='OPTIONS') return route.fulfill({status:204})
    const path=new URL(request.url()).pathname.replace('/api/finance','')
    const json=(value:unknown)=>route.fulfill({json:value})
    if(path==='/overview') return json({cajaCentral:deliveries.reduce((total, item) => total + (item.anuladoAt ? 0 : item.monto), 0),clientes:[client],tecnicos:[balance],pagosRevision:reports.filter(p=>p.estado==='PENDIENTE'),movimientos:[...reports,...generated,...movements],entregas:deliveries})
    if(path==='/clients/'+ids.client) return json({cliente:client,servicios:services,pagos:[...reports,...generated]})
    if(path==='/clients/'+ids.client+'/terms') {
      Object.assign(client,request.postDataJSON())
      return json({ok:true})
    }
    if(path==='/payments') {
      const input=request.postDataJSON() as RegistrarPago
      const aplicaciones=input.aplicaciones.map(a=>({...a,solicitud:services.find(s=>s.id===a.servicioId)!.solicitud}))
      const result: Pago={...prior,id:uid(50),metodo:input.metodo,estado:'CONFIRMADO',monto:aplicaciones.reduce((total,a)=>total+a.monto,0),
        observacion:input.observacion,recaudadoPorId:input.recaudadoPorId,recaudadoPorNombre:admin,registradoPorNombre:admin,aplicaciones,comprobanteDisponible:false}
      generated.push(result)
      recalculate()
      return json(result)
    }
    if(path.endsWith('/decision')) {
      const payment=[...reports,...generated].find(p=>path.includes(p.id))!
      const input=request.postDataJSON() as {estado: Pago['estado'];motivo:string}
      payment.estado=input.estado
      payment.motivoRevision=input.motivo
      decisions.push(input.estado)
      recalculate()
      return json(payment)
    }
    if(path==='/deliveries') {
      const {monto,observacion}=request.postDataJSON()
      const delivery={id:uid(51),tecnicoId:ids.tech,monto,observacion,fechaHora:day,registradoPorNombre:admin,anuladoAt:null}
      deliveries.push(delivery)
      balance.entregado+=monto
      balance.entregadoHoy+=monto
      balance.saldo-=monto
      return json(delivery)
    }
    if(path==='/me') return json({balance,pagos:[...reports,...movements]})
    if(path.endsWith('/balance')) return json({disponible:90000,estado:'FINALIZADO'})
    if(path.startsWith('/technician/services/') && path.endsWith('/payments')) {
      const {monto,metodo,observacion}=request.postDataJSON()
      const report={...prior,id:uid(52),monto,metodo,observacion,comprobanteDisponible:false,
        aplicaciones:[{servicioId:ids.paid,solicitud:'SR-DEMO-010',monto}]}
      reports.push(report)
      return json(report)
    }
    if(path.endsWith('/proof/upload-url')) return json({
      url: 'https://upload.example.test/proof',
      storagePath: 'demo/proof',
      contentType: request.postDataJSON().contentType,
    })
    if(path.endsWith('/proof') && request.method()==='POST') {
      const payment=reports.find(p=>path.includes(p.id))!
      payment.comprobanteDisponible=true
      return json({ok:true})
    }
    if(path.endsWith('/proof')) return json({url:'https://upload.example.test/proof.png'})
    return route.fulfill({status:404,json:{error:'Ruta no prevista en el escenario de demostración'}})
  })
  return {generated,reports,decisions,deliveries}
}
