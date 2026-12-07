import type { Page, Route } from '@playwright/test'
import type { AdminService, ServiceInput, ServiceLink, ServiceMutation, ServiceSchedule, ServiceTechnician, ServiceWorkspace, UpcomingService } from '../../src/types/adminServices'
import { addDateDays, addInstantDays, fromBogotaInput, scheduleEnd, suggestReinforcement, todayBogota, toBogotaInput } from '../../src/helpers/adminServices'

export const uid=(n: number)=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`
export const ids={ admin:uid(1),tech:uid(2),other:uid(3),third:uid(4),site:uid(5),client:uid(6),product:uid(7),principal:uid(8),refuerzo:uid(9),upcoming:uid(10),homeSite:uid(11),homeClient:uid(12) }
export const day=todayBogota()
export const start=fromBogotaInput(`${day}T09:00`)
export const listUrl=`/servicios?from=${day}&to=${addDateDays(day,45)}`
const technician=(id: string,name: string): ServiceTechnician=>({ id,nombreCompleto:name,correoGoogle:`${id}@example.invalid`,activo:true,tieneCertificado:false,certificadoFechaVencimiento:null })
export const people=[technician(ids.tech,'Camilo Ruiz'),technician(ids.other,'Ana Torres'),technician(ids.third,'Mateo Díaz')]
export const contact={ nombre:'Laura de prueba',celular:'+573000000001',correos:['cliente@example.invalid'] }
export const workspace: ServiceWorkspace={
  sedes:[{ id:ids.site,clientId:ids.client,clienteNombre:'Casa Verde',nombre:'Laureles',direccion:'Dirección sintética de prueba',valorServicio:300000,periodicidadMeses:1,duracionServicioMinutos:90,manejaRefuerzo:true,tipoSede:'NEGOCIO',contacto:contact },
    { id:ids.homeSite,clientId:ids.homeClient,clienteNombre:'Casa de Demostración',nombre:'Casa de Demostración',direccion:'Carrera 12 # 34-56',tipoSede:'RESIDENCIAL',valorServicio:null,periodicidadMeses:null,duracionServicioMinutos:null,manejaRefuerzo:false,contacto:{nombre:'Casa de Demostración',celular:'+573001234567',correos:[]} }],
  tecnicos:people,productos:[{ id:ids.product,nombre:'Producto de prueba',principioActivo:'Composición de prueba',dosisAplicacion:'5 mL/L',metodos:[{ codigo:'ASPERSION',nombre:'Aspersión' }],activo:true }],
}
export function record(id=ids.principal,kind: 'PRINCIPAL' | 'REFUERZO'='PRINCIPAL', date=start): AdminService {
  const isRef=kind==='REFUERZO', beginning=isRef ? addInstantDays(date,21) : date
  return {
    id,solicitud:isRef ? 'SR-0102' : 'SR-0101',tipoServicio:kind,estado:'PROGRAMADO',version:1,
    inicioProgramado:beginning,finProgramado:new Date(new Date(beginning).getTime()+90*60_000).toISOString(),
    tecnicoResponsableId:ids.tech,tecnicosColaboradoresIds:[ids.other],clientId:ids.client,clienteNombre:'Casa Verde',sedeId:ids.site,sedeNombre:'Laureles',tipoSede:'NEGOCIO',direccion:'Dirección sintética de prueba',
    servicioPrincipalId:isRef ? ids.principal : null,inicioReal:null,finReal:null,responsable:people[0]!,colaboradores:[people[1]!],contacto:contact,
    valorServicio:isRef ? 0 : 300000,observaciones:'',productos:[],refuerzo:null,principal:null,
    pago:{ metodoPago:isRef ? null : 'EFECTIVO',estadoPago:isRef ? 'SIN_REGISTRAR' : 'PENDIENTE',tecnicoRecaudoPrevistoId:isRef ? null : ids.tech,
      recaudadoPorId:null,recaudadoPorNombre:null,pagoFecha:null,confirmadoAt:null,confirmadoPor:null,comprobanteStoragePath:null },
    calendar:{ estado:'SINCRONIZADO',ultimaSyncAt:date,error:null },executionLock:null,motivoCancelacion:null,canceladoAt:null,
  }
}
function link(value: AdminService): ServiceLink {
  const { id,solicitud,tipoServicio,estado,version,inicioProgramado,finProgramado,tecnicoResponsableId,tecnicosColaboradoresIds }=value
  return { id,solicitud,tipoServicio,estado,version,inicioProgramado,finProgramado,tecnicoResponsableId,tecnicosColaboradoresIds }
}
export function proposal(date=start): UpcomingService {
  return { id:ids.upcoming,clientId:ids.client,clienteNombre:'Casa Verde',sedeId:ids.site,sedeNombre:'Laureles',direccion:'Dirección sintética de prueba',contacto:contact,
    principalAnteriorId:ids.principal,principalAnteriorSolicitud:'SR-0101',ultimoServicioAt:addInstantDays(date,-25),periodicidadMeses:1,fechaSugerida:addInstantDays(date,5),estado:'PENDIENTE',ultimoContactoAt:null,canalUltimoContacto:null,fechaRecontacto:null,nota:'',version:1,servicioAgendadoId:null,correoEstado:'SIN_ENVIAR',correoError:null }
}
interface Body {
  requestId: string; version: number; input: ServiceInput; programacion: ServiceSchedule;
  refuerzo?: { version: number; programacion: ServiceSchedule }; upcoming?: { id: string; version: number; confirmed: boolean };
  reason?: string; estado?: UpcomingService['estado']; nota?: string; fechaRecontacto?: string | null; contactoRealizado?: 'WHATSAPP' | 'CORREO' | null;
}
export async function setup(page: Page, role: 'ADMINISTRADOR' | 'TECNICO'='ADMINISTRADOR', serviceDay=day) {
  const scheduleStart=fromBogotaInput(serviceDay+'T09:00')
  const records=[record(ids.principal,'PRINCIPAL',scheduleStart),record(ids.refuerzo,'REFUERZO',scheduleStart)]
  let next=proposal(scheduleStart), counter=20, failList=false, conflictOnce=false, lostResponse=false
  const calls: { path: string; method: string; body?: Body; query?: string }[]=[]
  const journal=new Map<string,ServiceMutation>()
  function synchronize(): void {
    for(const item of records) {
      const r=records.find(value=>value.servicioPrincipalId===item.id), p=records.find(value=>value.id===item.servicioPrincipalId)
      item.refuerzo=r ? link(r) : null; item.principal=p ? link(p) : null
    }
  }
  function schedule(item: AdminService, value: ServiceSchedule): void {
    item.inicioProgramado=value.inicioProgramado;item.finProgramado=scheduleEnd(value)
    item.tecnicoResponsableId=value.tecnicoResponsableId;item.tecnicosColaboradoresIds=value.tecnicosColaboradoresIds
    item.responsable=people.find(person=>person.id===value.tecnicoResponsableId)!
    item.colaboradores=people.filter(person=>value.tecnicosColaboradoresIds.includes(person.id));item.version++;item.calendar.estado='PENDIENTE'
  }
  const count=()=>!next.servicioAgendadoId && ['PENDIENTE','CONTACTADO'].includes(next.estado) ? 1 : 0
  const result=(items: AdminService[], upcoming: UpcomingService | null=null): ServiceMutation=>{ synchronize();return structuredClone({ services:items,upcoming,pendingCount:count() }) }
  synchronize()
  await page.route('**/get-session',route=>route.fulfill({ json:{
    session:{ id:'session',userId:'auth-1',token:'e2e-token',expiresAt:'2099-01-01T00:00:00.000Z',createdAt:'2026-10-04T00:00:00.000Z',updatedAt:'2026-10-04T00:00:00.000Z' },
    user:{ id:'auth-1',name:'Admin de prueba',email:'admin@example.test',emailVerified:true,createdAt:'2026-10-04T00:00:00.000Z',updatedAt:'2026-10-04T00:00:00.000Z' },
  } }))
  const json=(route: Route,value: unknown,status=200)=>route.fulfill({ status,json:value })
  await page.route('https://api.example.test/api/**',async route=>{
    const request=route.request(), url=new URL(request.url()), path=url.pathname, method=request.method()
    if(method==='OPTIONS') { await route.fulfill({ status:204 });return }
    const body=method==='GET' ? undefined : request.postDataJSON() as Body
    calls.push({ path,method,body,query:url.searchParams.toString() })
    if(path==='/api/session') { await json(route,{ id:ids.admin,nombreCompleto:'Admin de prueba',correoGoogle:'admin@example.test',esAdmin:role==='ADMINISTRADOR',esTecnico:role==='TECNICO',rolActivo:role,requiereSeleccionRol:false });return }
    if(path==='/api/certificates/settings') { await json(route,{ templates:[],converterReady:true });return }
    if(path==='/api/clients') { await json(route,url.searchParams.get('active')==='false' ? [] : [{ id:ids.client,nombre:'Casa Verde',tipoCliente:'NEGOCIO',nit:'CI-1',correos:contact.correos,activo:true,version:1,vigenciaCertificadoMeses:12,sedesCount:1 }]);return }
    if(path===`/api/clients/${ids.client}/sites`) { await json(route,[{ ...workspace.sedes[0],id:ids.site,clientId:ids.client,tipoSede:'NEGOCIO',activo:true,version:1,correos:contact.correos,areasCount:0 }]);return }
    if(path===`/api/certificates/services/${ids.principal}/context`) { await json(route,{ serviceId:ids.principal,solicitud:'SR-0101',clientName:'Casa Verde',siteName:'Laureles',recipients:contact.correos,vehicles:[],documents:[],availability:{ ESTABLECIMIENTO:{ available:false,reason:'Configura una plantilla.',templateSource:null },VEHICULO:{ available:false,reason:'Sin vehículos.',templateSource:null } } });return }
    const base='/api/admin/services'
    if(path===`${base}/workspace`) { await json(route,workspace);return }
    if(path===`${base}/pending-count`) { await json(route,{ count:count() });return }
    if(path.startsWith(`${base}/commands/`)) { await json(route,{ result:journal.get(path.split('/').at(-1)!) ?? null });return }
    if(path===`${base}/upcoming`) { await json(route,{ items:next.servicioAgendadoId ? [] : [next],total:next.servicioAgendadoId ? 0 : 1,page:1,pageSize:25,pendingCount:count() });return }
    if(path===`${base}/upcoming/${ids.upcoming}/email-preview`) { await json(route,{ upcoming:next,email:{ to:contact.correos[0],subject:'Confirmación de próxima visita · Casa Verde',text:'Hola, Laura.\n\n¿Nos confirman su disponibilidad para la próxima visita? Esta fecha es una propuesta.\n\nSoluciones Radicales' } });return }
    if(path===`${base}/upcoming/${ids.upcoming}/email`) { next={ ...next,version:next.version+1,correoEstado:'PENDIENTE' };await json(route,{ upcoming:next,pendingCount:count() },202);return }
    if(path===`${base}/upcoming/${ids.upcoming}`) {
      if(method==='PATCH' && body) next={ ...next,estado:body.estado!,nota:body.nota ?? '',fechaRecontacto:body.fechaRecontacto ?? null,version:next.version+1,...body.contactoRealizado ? { ultimoContactoAt:new Date().toISOString(),canalUltimoContacto:body.contactoRealizado } : {} }
      await json(route,method==='GET' ? next : { upcoming:next,pendingCount:count() });return
    }
    if(path===base && method==='GET') {
      if(failList) { failList=false;await json(route,{ error:'No fue posible cargar los servicios.' },500);return }
      synchronize()
      const items=records.filter(item=>{
        const shownAt=url.searchParams.get('tab')==='history' && item.estado==='CANCELADO' ? item.canceladoAt ?? item.inicioProgramado : item.inicioProgramado
        const d=toBogotaInput(shownAt).slice(0,10)
        return d >= (url.searchParams.get('from') || '') && d <= (url.searchParams.get('to') || '9999') && (url.searchParams.get('tab')!=='history' || ['FINALIZADO','CANCELADO'].includes(item.estado))
      })
      const pageNumber=Number(url.searchParams.get('page') || '1')
      const pageSize=Number(url.searchParams.get('pageSize') || '25')
      await json(route,{ items:items.slice((pageNumber-1)*pageSize,pageNumber*pageSize),total:items.length,page:pageNumber,pageSize,pendingCount:count() });return
    }
    if(path===base && method==='POST' && body) {
      if(journal.has(body.requestId)) { await json(route,journal.get(body.requestId),201);return }
      const created=record(uid(counter++),'PRINCIPAL',scheduleStart);created.solicitud=`SR-${counter}`;created.tecnicosColaboradoresIds=[]
      const site=workspace.sedes.find(item=>item.id===body.input.sedeId)!
      created.clientId=site.clientId;created.clienteNombre=site.clienteNombre;created.sedeId=site.id
      created.sedeNombre=site.nombre;created.tipoSede=site.tipoSede;created.direccion=site.direccion
      created.valorServicio=site.tipoSede==='RESIDENCIAL' ? body.input.valorServicio ?? 0 : site.valorServicio ?? 0
      created.contacto=site.contacto
      schedule(created,body.input.programacion);created.observaciones=body.input.observaciones
      created.productos=body.input.productos.map(product=>({ ...product,id:uid(counter++),nombre:'Producto de prueba',dosis:'5 mL/L',metodoAplicacionNombre:'Aspersión',activo:true,aplicado:false }))
      created.pago={ ...created.pago,...body.input.cobro,
        estadoPago:body.input.cobro.pagado ? 'CONFIRMADO' : body.input.cobro.metodoPago ? 'PENDIENTE' : 'SIN_REGISTRAR',
        recaudadoPorId:body.input.cobro.pagado ? body.input.cobro.recaudadoPorId ?? null : null,
        recaudadoPorNombre:body.input.cobro.pagado && body.input.cobro.recaudadoPorId===ids.admin ? 'Admin de prueba' : null,
      }
      const createdItems=[created]
      if(site.manejaRefuerzo) {
        const child=record(uid(counter++),'REFUERZO',scheduleStart);child.solicitud=`SR-${counter}`;child.servicioPrincipalId=created.id
        schedule(child,body.input.refuerzo ?? suggestReinforcement(body.input.programacion));records.push(child);createdItems.push(child)
      }
      records.push(created)
      if(body.upcoming) next={ ...next,estado:'CONFIRMADO',servicioAgendadoId:created.id,version:next.version+1 }
      const saved=result(createdItems,body.upcoming ? next : null);journal.set(body.requestId,saved)
      if(lostResponse) { lostResponse=false;await route.abort('failed');return }
      await json(route,saved,201);return
    }
    const parts=path.slice(`${base}/`.length).split('/'), item=records.find(value=>value.id===parts[0])
    if(item) {
      if(method==='GET') { synchronize();await json(route,parts[1]==='audit' ? { items:[],total:0,page:1,pageSize:20 } : item);return }
      if(parts[1]==='execution-lock' && parts[2]==='release' && method==='POST') {
        const released=Boolean(item.executionLock);item.executionLock=null
        await json(route,{ serviceId:item.id,released });return
      }
      if(conflictOnce) { conflictOnce=false;item.version++;await json(route,{ error:'Otra persona modificó el registro. Tus cambios se conservan.',code:'VERSION_CONFLICT' },409);return }
      if(method==='PUT' && body) {
        schedule(item,body.input.programacion);item.observaciones=body.input.observaciones
        const child=records.find(value=>value.servicioPrincipalId===item.id)
        if(child && body.input.refuerzo) schedule(child,body.input.refuerzo)
      } else if(parts[1]==='reschedule' && body) {
        schedule(item,body.programacion)
        const child=records.find(value=>value.servicioPrincipalId===item.id)
        if(child && body.refuerzo) schedule(child,body.refuerzo.programacion)
      } else if(parts[1]==='cancel' && body) {
        for(const candidate of records.filter(value=>value.id===item.id || (value.servicioPrincipalId===item.id && value.estado==='PROGRAMADO'))) { candidate.estado='CANCELADO';candidate.version++;candidate.motivoCancelacion=body.reason ?? '';candidate.canceladoAt=scheduleStart;candidate.canceladoAt=new Date().toISOString() }
      } else if(parts[1]==='payment' && body) {
        const pay=body.input as unknown as AdminService['pago']
        item.pago={ ...item.pago,...pay,recaudadoPorNombre:pay.recaudadoPorId===ids.admin ? 'Admin de prueba' : people.find(person=>person.id===pay.recaudadoPorId)?.nombreCompleto ?? null };item.version++
      } else if(parts[1]==='calendar') item.calendar.estado='PENDIENTE'
      await json(route,result(records.filter(value=>value.id===item.id || value.id===item.servicioPrincipalId || value.servicioPrincipalId===item.id)));return
    }
    await json(route,{ error:`Unexpected test endpoint: ${path}` },404)
  })
  return { records,calls,get upcoming(){ return next },failNextList(){ failList=true },conflictNext(){ conflictOnce=true },loseCreateResponse(){ lostResponse=true },journal }
}
export async function fillDate(page: Page,selector: string,value: string): Promise<void> {
  const input=page.locator(selector)
  const inputName=await input.getAttribute('name')
  if(inputName?.endsWith('-day')) {
    const match=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
    if(!match) throw new Error(`Expected DD/MM/YYYY for segmented date: ${value}`)
    const base=inputName.slice(0,-4)
    await input.fill(match[1]!.padStart(2,'0'))
    await page.locator(`[name="${base}-month"]`).fill(match[2]!.padStart(2,'0'))
    await page.locator(`[name="${base}-year"]`).fill(match[3]!)
    await page.locator(`[name="${base}-year"]`).blur()
    return
  }
  await input.fill(value)
  await input.blur()
}
