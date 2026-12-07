import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PoolClient } from 'pg'

vi.mock('@neon/functions', () => ({ attachDatabasePool: vi.fn<() => void>(), waitUntil: vi.fn<() => void>() }))

const certificateIO = vi.hoisted(() => ({
  pdf: vi.fn<typeof import('../../functions/api/certificates/generator').generateCertificatePdf>(),
  read: vi.fn<typeof import('../../functions/api/r2').readMasterObject>(),
  write: vi.fn<typeof import('../../functions/api/r2').putCertificateObject>(),
}))
vi.mock('../../functions/api/certificates/generator', () => ({generateCertificatePdf:certificateIO.pdf}))
vi.mock('../../functions/api/r2', async original => ({...await original<typeof import('../../functions/api/r2')>(),
  readMasterObject:certificateIO.read,putCertificateObject:certificateIO.write}))

import { ensureReportCertificates } from '../../functions/api/service-results/certificates'
import { pool, transaction } from '../../functions/api/db'
import { claimTechnicianService, createTechnicianVehicle, saveTechnicianVehicles, createTechnicianSiteArea, createTechnicianDevice, createTechnicianFinding, finalizeTechnicianService, releaseTechnicianServiceLock, saveTechnicianAreaAccess, saveTechnicianCriterionEvaluation, saveTechnicianDeviceReview, saveTechnicianFindingStatus, startTechnicianService, technicianCommand } from '../../functions/api/technician-services/commands'
import type { DeviceState } from '../../src/types/technicianServices'
import { getTechnicianPackage, listTechnicianHistory, listTechnicianServices } from '../../functions/api/technician-services/queries'
import { loadServiceResultsData } from '../../functions/api/service-results/data'
import { findSiteEvidence, listSiteFindings } from '../../functions/api/site-insights/queries'
import { getService } from '../../functions/api/services/queries'

const target = new URL(process.env.TEST_DATABASE_URL ?? '')
if (process.env.CI !== 'true' || !['localhost', '127.0.0.1'].includes(target.hostname) || target.pathname !== '/sr_certificates_test') throw new Error('Ephemeral CI database required')

type Fixture = {
  admin: string
  technician: string
  collaborator: string
  unrelated: string
  service: string
  internalArea: string
  externalArea: string
  generalCriterion: string
  externalCriterion: string
  device: string
  product: string
  methodCode: string
  pestCode: string
}

async function fixture(offset = '30 minutes', deviceState: DeviceState = 'ACTIVO'): Promise<Fixture> {
  const value: Fixture = {
    admin: randomUUID(), technician: randomUUID(), collaborator: randomUUID(), unrelated: randomUUID(), service: randomUUID(),
    internalArea: randomUUID(), externalArea: randomUUID(), generalCriterion: randomUUID(), externalCriterion: randomUUID(),
    device: randomUUID(), product: randomUUID(), methodCode: `METHOD_${randomUUID().replaceAll('-', '')}`,
    pestCode: `PEST_${randomUUID().replaceAll('-', '')}`,
  }
  const business = randomUUID(), site = randomUUID(), method = randomUUID(), deviceType = `DEVICE_${randomUUID().replaceAll('-', '')}`
  await transaction(async client => {
    for (const [name, id, admin, technician] of [
      ['admin', value.admin, true, false], ['technician', value.technician, false, true],
      ['collaborator', value.collaborator, false, true], ['unrelated', value.unrelated, false, true],
    ] as const) {
      await client.query('insert into public.usuarios(id,auth_user_id,nombre_completo,correo_google,es_admin,es_tecnico) values($1,$2,$3,$4,$5,$6)',
        [id, `technician-ci:${id}`, `Technician CI ${name}`, `${id}@example.invalid`, admin, technician])
    }
    await client.query("insert into public.negocios(id,nombre,nit,correos_json,vigencia_cert_establecimiento_meses) values($1,$2,$3,'[]',12)", [business, `Technician CI ${business}`, business])
    await client.query(`insert into public.sedes(id,negocio_id,nombre,direccion,correos_json,hereda_correos_negocio,contacto_principal_nombre,
      contacto_principal_celular,valor_servicio,periodicidad_meses,maneja_refuerzo,tipo_sede,duracion_servicio_minutos)
      values($1,$2,'Sede técnica','Dirección sintética','[]',true,'Cliente presente','+573000000002',300000,1,false,'NEGOCIO',90)`, [site, business])
    await client.query('insert into public.areas(id,sede_id,nombre,es_externa) values($1,$3,\'Cocina\',false),($2,$3,\'Exterior\',true)', [value.internalArea, value.externalArea, site])
    await client.query('insert into public.criterios_mip(id,nombre,solo_area_externa) values($1,$3,false),($2,$4,true)',
      [value.generalCriterion, value.externalCriterion, `Orden y aseo ${value.generalCriterion}`, `Perímetro ${value.externalCriterion}`])
    await client.query("insert into public.configuracion(id,categoria,clave,nombre,clasificacion_mip,categoria_producto) values($1,'METODO_APLICACION',$2,$3,null,null),($4,'PLAGA',$5,$6,'RASTREROS','INSECTOS_RASTREROS')",
      [method, value.methodCode, `Aspersión ${value.methodCode}`, randomUUID(), value.pestCode, `Plaga ${value.pestCode}`])
    await client.query("insert into public.trampas(id,clave,nombre,clasificacion) values($1,$2,$3,'RASTREROS')", [randomUUID(), deviceType, `Trampa ${deviceType}`])
    await client.query('insert into public.productos(id,nombre,principio_activo_composicion,dosis_aplicacion,registro_sanitario) values($1,$2,\'Composición inicial\',\'5 mL/L\',\'RS-1\')', [value.product, `Producto inicial ${value.product}`])
    await client.query('insert into public.producto_metodos(producto_id,metodo_id) values($1,$2)', [value.product, method])
    await client.query('insert into public.dispositivos(id,sede_id,area_id,numero,tipo_dispositivo_codigo,ubicacion,estado_actual) values($1,$2,$3,\'D-01\',$4,\'Bajo mesón\',$5)',
      [value.device, site, value.internalArea, deviceType, deviceState])
    await client.query(`insert into public.servicios(id,sede_id,tipo_servicio,inicio_programado,fin_programado,creado_por_id,
      tecnico_responsable_id,tecnicos_colaboradores_ids_json,valor_servicio)
      values($1,$2,'PRINCIPAL',now()+$3::interval,now()+$3::interval+interval '90 minutes',$4,$5,$6::jsonb,0)`,
      [value.service, site, offset, value.admin, value.technician, JSON.stringify([value.collaborator])])
    await client.query(`insert into public.productos_aplicados(servicio_id,producto_id,lote,fecha_vencimiento)
      values($1,$2,'L-TECH','2030-01-01')`, [value.service, value.product])
  })
  return value
}

beforeAll(async () => {
  await pool.query(`create or replace function auth.session() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('test.auth_session',true),''),'{}')::jsonb $$`)
})
afterAll(async () => { await pool.end() })

describe('technician vehicle execution · real PostgreSQL', () => {
  it('records a site vehicle, confirms its attendance and refuses closure until that step is completed', async () => {
    const value = await fixture(), phoneId = randomUUID(), vehicleId = randomUUID()
    await pool.query(`update public.sedes set maneja_vehiculos=true
      where id=(select sede_id from public.servicios where id=$1)`, [value.service])
    const session = await transaction(client => startTechnicianService(client,
      value.technician, value.service, 1, phoneId))
    expect(session.package.vehiclesEnabled).toBe(true)
    expect(session.package.attendedVehicleIds).toBeNull()

    const created = await transaction(client => createTechnicianVehicle(client, value.technician,
      value.service, phoneId, session.lock.token, vehicleId, 'ABC123'))
    expect(created).toMatchObject({ created: true, vehicle: { id: vehicleId, placa: 'ABC123' } })
    const duplicate = await transaction(client => createTechnicianVehicle(client, value.technician,
      value.service, phoneId, session.lock.token, randomUUID(), 'ABC123'))
    expect(duplicate).toMatchObject({ created: false, vehicle: { id: vehicleId } })
    await expect(transaction(client => saveTechnicianVehicles(client, value.technician, value.service,
      phoneId, session.lock.token, [randomUUID()]))).rejects.toMatchObject({ code: 'VEHICLES_INVALID' })
    expect(await transaction(client => getTechnicianPackage(client, value.technician, value.service)))
      .toMatchObject({ vehiclesEnabled: true, vehicles: [{ id: vehicleId, placa: 'ABC123' }] })

    for (const area of session.package.areas) {
      for (const criterion of area.criterios) {
        await transaction(client => saveTechnicianCriterionEvaluation(client, value.technician,
          value.service, phoneId, session.lock.token, criterion.id, criterion.version, 'C', ''))
      }
      for (const device of area.dispositivos) {
        await transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service,
          phoneId, session.lock.token, device.id, randomUUID(), 0,
          { estadoObservado: 'ACTIVO', capturas: [], consumo: '', productoQuimico: '',
            antidoto: '', observaciones: '' }, null))
      }
    }
    const finish = () => transaction(client => finalizeTechnicianService(client, value.technician,
      value.service, phoneId, session.lock.token, 'services/fake-technician.png',
      'services/fake-client.png', 'Cliente presente'))
    await expect(finish()).rejects.toMatchObject({ code: 'SERVICE_VEHICLES_INCOMPLETE' })
    expect(await transaction(client => saveTechnicianVehicles(client, value.technician,
      value.service, phoneId, session.lock.token, []))).toEqual({ attendedVehicleIds: [] })
    expect(await transaction(client => saveTechnicianVehicles(client, value.technician,
      value.service, phoneId, session.lock.token, [vehicleId]))).toEqual({ attendedVehicleIds: [vehicleId] })
    expect((await finish()).package.service.estado).toBe('FINALIZADO')
    expect((await pool.query("select status from private.integration_jobs where job_type='DOCUMENT' and idempotency_key=$1", ['service-certificates:'+value.service])).rows[0]?.status).toBe('PENDING')
    expect((await pool.query('select vehiculos_atendidos_ids_json from public.servicios where id=$1',
      [value.service])).rows[0]?.vehiculos_atendidos_ids_json).toEqual([vehicleId])
  })
})

describe('technician service execution · real PostgreSQL', () => {
  it('creates an Area in the Sede and only a visit snapshot for the active service', async () => {
    const value = await fixture(), phoneId = randomUUID(), permanentAreaId = randomUUID()
    const serviceAreaId = randomUUID(), requestId = randomUUID()
    const started = await transaction(client => startTechnicianService(client, value.technician,
      value.service, 1, phoneId))
    const catalog = started.package.areaCriteriaCatalog ?? []
    const criteria = catalog.filter(item => !item.soloAreaExterna)
      .map(item => ({ id: randomUUID(), criterioId: item.id }))
    const input = { nombre: 'Nueva bodega MIP', esExterna: false }
    const payload = { deviceId: phoneId, areaId: permanentAreaId, serviceAreaId, ...input, criteria }
    const save = () => transaction(client => technicianCommand(client, value.technician, requestId,
      'SITE_AREA_CREATE', value.service, null, payload,
      () => createTechnicianSiteArea(client, value.technician, value.service,
        phoneId, started.lock.token, permanentAreaId, serviceAreaId, input, criteria)))
    const saved = await save()
    expect(saved.area).toMatchObject({ id: serviceAreaId, areaId: permanentAreaId,
      nombre: 'Nueva bodega MIP', esExterna: false, posicionInicial: 2, posicionRecorrido: 2 })
    expect(saved.area.criterios.map(item => [item.id, item.criterioId]))
      .toEqual(criteria.map(item => [item.id, item.criterioId]))
    expect(saved.area.dispositivos).toEqual([])
    const permanent = (await pool.query<{ sede_id: string; nombre: string; activo: boolean }>(
      'select sede_id,nombre,activo from public.areas where id=$1', [permanentAreaId])).rows[0]
    expect(permanent).toMatchObject({ nombre: 'Nueva bodega MIP', activo: true })
    expect(permanent.sede_id).toBe((await pool.query('select sede_id from public.servicios where id=$1',
      [value.service])).rows[0].sede_id)
    expect((await pool.query('select count(*)::int as count from public.areas where id=$1',
      [permanentAreaId])).rows[0].count).toBe(1)
    // Idempotency does not create another Area or snapshot after uncertain replies.
    expect((await save()).area.id).toBe(serviceAreaId)
    expect((await pool.query('select count(*)::int as count from public.servicio_areas where area_id=$1',
      [permanentAreaId])).rows[0].count).toBe(1)

    const futureId = randomUUID()
    await transaction(client => client.query(`insert into public.servicios
      (id,sede_id,tipo_servicio,inicio_programado,fin_programado,creado_por_id,tecnico_responsable_id,valor_servicio)
      select $2,sede_id,'PRINCIPAL',now()+interval '200 days',now()+interval '200 days 90 minutes',
        creado_por_id,tecnico_responsable_id,valor_servicio
      from public.servicios where id=$1`, [value.service, futureId]))
    const future = await transaction(client => getTechnicianPackage(client, value.technician, futureId))
    expect(future.areas.some(item => item.areaId === permanentAreaId)).toBe(true)
    await expect(transaction(client => createTechnicianSiteArea(client, value.unrelated,
      value.service, phoneId, started.lock.token, randomUUID(), randomUUID(),
      { nombre: 'No autorizado', esExterna: false }, criteria)))
      .rejects.toMatchObject({ status: 404 })
    await expect(transaction(client => createTechnicianSiteArea(client, value.technician,
      value.service, phoneId, started.lock.token, randomUUID(), randomUUID(),
      { nombre: 'cocina', esExterna: false }, criteria)))
      .rejects.toMatchObject({ status: 409, code: 'SITE_AREA_EXISTS' })
  })

  it('lists, starts and finishes an assigned reinforcement without MIP snapshots or report', async () => {
    const value = await fixture(), reinforcementId = randomUUID(), phoneId = randomUUID()
    await transaction(async client => {
      await client.query('update public.sedes set maneja_refuerzo=true where id=(select sede_id from public.servicios where id=$1)', [value.service])
      await client.query(`insert into public.servicios(id,sede_id,tipo_servicio,servicio_principal_id,
        inicio_programado,fin_programado,creado_por_id,tecnico_responsable_id,tecnicos_colaboradores_ids_json,valor_servicio)
        select $2,sede_id,'REFUERZO',id,inicio_programado,fin_programado,creado_por_id,
          tecnico_responsable_id,tecnicos_colaboradores_ids_json,0
        from public.servicios where id=$1`, [value.service, reinforcementId])
    })
    const assignments = await transaction(client => listTechnicianServices(client, value.collaborator))
    expect(assignments.find(item => item.id === reinforcementId)?.tipoServicio).toBe('REFUERZO')
    const before = await transaction(client => getTechnicianPackage(client, value.technician, reinforcementId))
    expect(before.canStart).toBe(true)
    expect(before.areas).toHaveLength(0)
    expect(before.deviceTypes).toHaveLength(0)
    const session = await transaction(client => startTechnicianService(client, value.technician, reinforcementId, 1, phoneId))
    expect(session.package.service.estado).toBe('EN_PROCESO')
    expect(session.package.areas).toHaveLength(0)
    expect((await pool.query('select count(*)::int as count from public.servicio_areas where servicio_id=$1', [reinforcementId])).rows[0].count).toBe(0)
    const finished = await transaction(client => finalizeTechnicianService(client, value.technician, reinforcementId,
      phoneId, session.lock.token, 'ci/tech.png', 'ci/client.png', 'Responsable del refuerzo'))
    expect(finished.package.service.estado).toBe('FINALIZADO')
    const history = await transaction(client => listTechnicianHistory(client, value.technician, 1, '', null, null))
    expect(history.items.some(item => item.id === reinforcementId)).toBe(true)
    expect((await pool.query('select count(*)::int as count from public.proximos_servicios where principal_anterior_id=$1', [reinforcementId])).rows[0].count).toBe(0)
  })

  it('starts and closes a residential visit with signatures, without Areas or a full MIP route',async()=>{
    const value=await fixture(), homeClient=randomUUID(),homeSite=randomUUID(),homeService=randomUUID(),phoneId=randomUUID()
    await transaction(async client=>{
      await client.query(`insert into public.negocios(id,tipo_cliente,nombre,nit,correos_json)
        values($1,'RESIDENCIAL','Hogar técnico',null,'[]'::jsonb)`,[homeClient])
      await client.query(`insert into public.sedes(id,negocio_id,nombre,direccion,correos_json,hereda_correos_negocio,
        contacto_principal_nombre,contacto_principal_celular,valor_servicio,periodicidad_meses,maneja_refuerzo,tipo_sede,
        maneja_vehiculos,genera_certificado_vehiculo,duracion_servicio_minutos)
        values($1,$2,'Hogar técnico','Calle 123','[]'::jsonb,false,'Hogar técnico','+573001234568',
          null,null,false,'RESIDENCIAL',false,false,null)`,[homeSite,homeClient])
      await client.query(`insert into public.servicios(id,sede_id,tipo_servicio,inicio_programado,fin_programado,
        creado_por_id,tecnico_responsable_id,tecnicos_colaboradores_ids_json,valor_servicio)
        values($1,$2,'PRINCIPAL',now()+interval '20 minutes',now()+interval '110 minutes',$3,$4,'[]'::jsonb,85000)`,
        [homeService,homeSite,value.admin,value.technician])
    })
    const ready=await transaction(client=>getTechnicianPackage(client,value.technician,homeService))
    expect(ready.service.tipoSede).toBe('RESIDENCIAL')
    expect(ready.canStart).toBe(true)
    expect(ready.areas).toHaveLength(0)
    const session=await transaction(client=>startTechnicianService(client,value.technician,homeService,1,phoneId))
    expect(session.package.service.estado).toBe('EN_PROCESO')
    expect(session.package.areas).toHaveLength(0)
    const closed=await transaction(client=>finalizeTechnicianService(client,value.technician,homeService,phoneId,
      session.lock.token,'ci/tech.png','ci/client.png','Responsable del hogar'))
    expect(closed.package.service.estado).toBe('FINALIZADO')
    expect((await pool.query('select count(*)::integer as count from public.proximos_servicios where sede_id=$1',[homeSite])).rows[0].count).toBe(0)
  })

  it('rejects an online start before the one-hour window without leaving snapshots or a lock', async () => {
    const value = await fixture('2 hours')
    await expect(transaction(client => startTechnicianService(client, value.technician, value.service, 1, randomUUID()))).rejects.toMatchObject({ code: 'SERVICE_TOO_EARLY' })
    expect(Number((await pool.query('select count(*) from public.servicio_areas where servicio_id=$1', [value.service])).rows[0].count)).toBe(0)
    expect(Number((await pool.query('select count(*) from private.service_execution_locks where service_id=$1', [value.service])).rows[0].count)).toBe(0)
  })

  it('freezes areas, applicable criteria, devices and read-only product data at start', async () => {
    const value = await fixture(), deviceId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, deviceId))
    expect(session.package.frozen).toBe(true)
    expect(session.package.service.estado).toBe('EN_PROCESO')
    expect(session.lock.deviceId).toBe(deviceId)
    expect(session.package.areas).toHaveLength(2)
    expect(session.package.areas.find(area => area.areaId === value.internalArea)?.criterios.some(item => item.criterioId === value.generalCriterion)).toBe(true)
    expect(session.package.areas.find(area => area.areaId === value.internalArea)?.criterios.some(item => item.criterioId === value.externalCriterion)).toBe(false)
    expect(session.package.areas.find(area => area.areaId === value.externalArea)?.criterios.some(item => item.criterioId === value.generalCriterion)).toBe(true)
    expect(session.package.areas.find(area => area.areaId === value.externalArea)?.criterios.some(item => item.criterioId === value.externalCriterion)).toBe(true)
    expect(session.package.areas.find(area => area.areaId === value.internalArea)?.dispositivos[0]).toMatchObject({
      numero: 'D-01',
      tipoNombre: expect.stringContaining('Trampa'),
      clasificacion: 'RASTREROS',
      plagas: expect.arrayContaining([{ codigo: value.pestCode, nombre: expect.stringContaining('Plaga') }]),
      revision: null,
    })
    expect(session.package.products[0]).toMatchObject({
      registroSanitario: 'RS-1',
      dosisReferencia: '5 mL/L',
      lote: 'L-TECH',
      dosis: '5 mL/L',
      metodoAplicacion: `Aspersión ${value.methodCode}`,
    })
    await pool.query('update public.productos set nombre=\'Producto renombrado\' where id=$1', [value.product])
    await pool.query('update public.productos set registro_sanitario=\'RS-2\',dosis_aplicacion=\'10 mL/L\' where id=$1', [value.product])
    await pool.query('update public.criterios_mip set nombre=\'Criterio renombrado\' where id=$1', [value.generalCriterion])
    await pool.query('update public.dispositivos set numero=\'D-99\' where id=$1', [value.device])
    const frozen = await transaction(client => getTechnicianPackage(client, value.technician, value.service))
    expect(frozen.products[0]?.nombre).toContain('Producto inicial')
    expect(frozen.products[0]).toMatchObject({ registroSanitario: 'RS-1', dosisReferencia: '5 mL/L' })
    expect(frozen.areas.flatMap(area => area.criterios).some(criterion => criterion.nombre === 'Criterio renombrado')).toBe(false)
    expect(frozen.areas.flatMap(area => area.dispositivos)[0]?.numero).toBe('D-01')
    expect((await pool.query('select aplicado from public.productos_aplicados where servicio_id=$1', [value.service])).rows[0].aplicado).toBe(true)
  })


  it('assigns the current Site contact, rejects spoofed responsible data and preserves the historical snapshot', async () => {
    const value = await fixture(), deviceId = randomUUID(), findingId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, deviceId))
    const area = session.package.areas.find(item => item.areaId === value.internalArea)!
    await pool.query(`update public.sedes set contacto_principal_nombre='Responsable vigente',
      contacto_principal_correo='vigente@example.com' where id=(select sede_id from public.servicios where id=$1)`, [value.service])
    const spoofedInput = { descripcion: 'Grieta en muro', recomendacionAccion: 'Sellar abertura',
      responsableNombre: 'Persona falsificada', responsableCorreo: 'falso@example.com' }
    const created = await transaction(client => createTechnicianFinding(client, value.technician, value.service, deviceId,
      session.lock.token, area.id, findingId, spoofedInput, []))
    expect(created.finding).toMatchObject({ responsableNombre: 'Responsable vigente', responsableCorreo: 'vigente@example.com' })
    await pool.query(`update public.sedes set contacto_principal_nombre='Nuevo contacto',
      contacto_principal_correo='nuevo@example.com' where id=(select sede_id from public.servicios where id=$1)`, [value.service])
    const historic = await pool.query('select responsable_nombre, responsable_correo from public.hallazgos where id=$1', [findingId])
    expect(historic.rows[0]).toMatchObject({ responsable_nombre: 'Responsable vigente', responsable_correo: 'vigente@example.com' })
  })

  it('requires a prior finding review and records Sigue igual without changing its global state', async () => {
    const value = await fixture(), phoneId = randomUUID(), previousServiceId = randomUUID(), findingId = randomUUID()
    await pool.query(`insert into public.servicios(id,sede_id,tipo_servicio,estado,inicio_programado,fin_programado,inicio_real,
      creado_por_id,tecnico_responsable_id,valor_servicio)
      select $2,sede_id,tipo_servicio,'EN_PROCESO',inicio_programado-interval '20 days',
      fin_programado-interval '20 days',now()-interval '20 days',creado_por_id,tecnico_responsable_id,0
      from public.servicios where id=$1`, [value.service, previousServiceId])
    await pool.query(`insert into public.hallazgos(id,sede_id,area_id,servicio_apertura_id,fecha_apertura,
      descripcion,recomendacion_accion,estado,responsable_nombre)
      select $2,sede_id,$3,$4,now()-interval '19 days','Grieta antigua','Sellar grieta','ABIERTO','Responsable'
      from public.servicios where id=$1`, [value.service, findingId, value.internalArea, previousServiceId])
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phoneId))
    const area = session.package.areas.find(item => item.areaId === value.internalArea)!
    expect(area.hallazgos.find(item => item.id === findingId)).toMatchObject({ estado: 'ABIERTO', resultadoSeguimiento: null })
    for (const entry of session.package.areas) {
      for (const criterion of entry.criterios) {
        await transaction(client => saveTechnicianCriterionEvaluation(client, value.technician, value.service, phoneId,
          session.lock.token, criterion.id, criterion.version, 'C', ''))
      }
    }
    const device = area.dispositivos[0]!
    await transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId,
      session.lock.token, device.id, randomUUID(), 0,
      { estadoObservado: 'ACTIVO', capturas: [], consumo: '', productoQuimico: '', antidoto: '', observaciones: '' }, null))
    const finish = () => transaction(client => finalizeTechnicianService(client, value.technician, value.service,
      phoneId, session.lock.token, 'services/fake-technician.png', 'services/fake-client.png', 'Responsable'))
    await expect(finish()).rejects.toMatchObject({ code: 'SERVICE_FINDINGS_INCOMPLETE' })
    const input = { estado: 'SIN_CAMBIOS' as const, observacionCierre: '' }
    const review = () => transaction(client => saveTechnicianFindingStatus(client, value.technician, value.service,
      phoneId, session.lock.token, area.id, findingId, 1, input, []))
    const saved = await review()
    expect(saved.finding).toMatchObject({ estado: 'ABIERTO', resultadoSeguimiento: 'SIN_CAMBIOS' })
    const photoPath = `services/${value.service}/findings/${findingId}/followup/inspeccion.jpg`
    const processing = await transaction(client => saveTechnicianFindingStatus(client, value.technician, value.service,
      phoneId, session.lock.token, area.id, findingId, saved.finding.version,
      { estado: 'EN_PROCESO', observacionCierre: 'En reparación' }, [photoPath]))
    expect(processing.finding).toMatchObject({ estado: 'EN_PROCESO', resultadoSeguimiento: 'EN_PROCESO' })
    const closed = await transaction(client => saveTechnicianFindingStatus(client, value.technician, value.service,
      phoneId, session.lock.token, area.id, findingId, processing.finding.version,
      { estado: 'CERRADO', observacionCierre: 'Corregido' }, []))
    expect(closed.finding).toMatchObject({ estado: 'CERRADO', resultadoSeguimiento: 'CERRADO', servicioCierreId: value.service })
    const corrected = await transaction(client => saveTechnicianFindingStatus(client, value.technician, value.service,
      phoneId, session.lock.token, area.id, findingId, closed.finding.version,
      { estado: 'SIN_CAMBIOS', observacionCierre: 'Sigue sin reparar' }, []))
    expect(corrected.finding).toMatchObject({ estado: 'ABIERTO', resultadoSeguimiento: 'SIN_CAMBIOS', servicioCierreId: null })
    const historic = await pool.query('select resultado,estado_anterior,observacion,evidencias_storage_paths from public.hallazgo_seguimientos where servicio_id=$1 and hallazgo_id=$2', [value.service, findingId])
    expect(historic.rows).toEqual([{
      resultado: 'SIN_CAMBIOS', estado_anterior: 'ABIERTO', observacion: 'Sigue sin reparar',
      evidencias_storage_paths: [photoPath],
    }])
    const refreshed = await transaction(client => getTechnicianPackage(client, value.technician, value.service))
    expect(refreshed.areas.find(item => item.areaId === value.internalArea)?.hallazgos.find(item => item.id === findingId)?.resultadoSeguimiento).toBe('SIN_CAMBIOS')
    expect((await finish()).package.service.estado).toBe('FINALIZADO')
    const retention = await pool.query('select category from private.storage_retention_candidates where storage_path=$1', [photoPath])
    expect(retention.rows).toEqual([{ category: 'FINDING_FOLLOWUP' }])
    await pool.query(`update public.servicios set estado='FINALIZADO',fin_real=now()-interval '19 days',
      firma_tecnico_storage_path='services/synthetic-tech.png',firma_tecnico_usuario_id=tecnico_responsable_id,
      firma_cliente_storage_path='services/synthetic-client.png',firma_cliente_nombre='Cliente',firma_cliente_at=now()-interval '19 days'
      where id=$1`, [previousServiceId])
    const futureService = randomUUID(), futureFollowup = randomUUID()
    await pool.query(`insert into public.servicios(id,sede_id,tipo_servicio,estado,inicio_programado,fin_programado,inicio_real,fin_real,
      firma_tecnico_storage_path,firma_tecnico_usuario_id,firma_cliente_storage_path,firma_cliente_nombre,firma_cliente_at,creado_por_id,tecnico_responsable_id,valor_servicio)
      select $2,sede_id,'PRINCIPAL','FINALIZADO',now()+interval '1 day',now()+interval '2 days',now()+interval '1 day',now()+interval '2 days',
      'services/synthetic-tech.png',tecnico_responsable_id,'services/synthetic-client.png','Cliente',now()+interval '2 days',creado_por_id,tecnico_responsable_id,0
      from public.servicios where id=$1`, [value.service,futureService])
    const futurePath = `services/${futureService}/findings/${findingId}/followup/future.jpg`
    await pool.query(`insert into public.hallazgo_seguimientos(id,hallazgo_id,servicio_id,resultado,estado_anterior,tecnico_id,observacion,evidencias_storage_paths,registrado_at)
      values($1,$2,$3,'CERRADO','ABIERTO',$4,'Cierre futuro',$5::jsonb,now()+interval '2 days')`,
    [futureFollowup,findingId,futureService,value.technician,JSON.stringify([futurePath])])
    await pool.query(`update public.hallazgos set estado='CERRADO',servicio_cierre_id=$2,fecha_cierre=now()+interval '2 days',
      observacion_cierre='Cierre futuro',evidencias_cierre_storage_paths=$3::jsonb where id=$1`, [findingId,futureService,JSON.stringify([futurePath])])
    const snapshot = await transaction(client => getTechnicianPackage(client,value.technician,value.service))
    const historicalFinding = snapshot.areas.flatMap(item => item.hallazgos).find(item => item.id===findingId)!
    expect(historicalFinding).toMatchObject({estado:'ABIERTO',resultadoSeguimiento:'SIN_CAMBIOS',servicioCierreId:null,fechaCierre:null,
      observacionCierre:null,evidenciasCierreStoragePaths:[],historialSeguimientos:[{resultado:'SIN_CAMBIOS',evidenciasStoragePaths:[photoPath]}]})
    expect(JSON.stringify(historicalFinding)).not.toContain(futureService)
    const report = await transaction(client => loadServiceResultsData(client,value.service))
    expect(report.areas.flatMap(item => item.hallazgos)).toEqual([expect.objectContaining({estado:'ABIERTO',
      seguimientos:[expect.objectContaining({resultado:'SIN_CAMBIOS',fotos:[photoPath]})]})])
    expect(JSON.stringify(report)).not.toContain(futurePath)
    const siteId = (await pool.query<{id:string}>('select sede_id as id from public.servicios where id=$1',[value.service])).rows[0]!.id
    await expect(transaction(client => findSiteEvidence(client,siteId,'FOLLOWUP',futureFollowup,0,value.service))).rejects.toMatchObject({code:'EVIDENCE_NOT_FOUND'})
    const currentFollowup = historicalFinding.historialSeguimientos![0]!.id
    expect((await transaction(client => findSiteEvidence(client,siteId,'FOLLOWUP',currentFollowup,0,value.service))).path).toBe(photoPath)
  })

  it('uses all catalogue methods without requiring per-visit dose or method', async () => {
    const value = await fixture()
    const secondMethod = randomUUID(), secondCode = `SECOND_${randomUUID().replaceAll('-', '')}`
    await pool.query("insert into public.configuracion(id,categoria,clave,nombre) values($1,'METODO_APLICACION',$2,'Nebulización')", [secondMethod, secondCode])
    await pool.query('insert into public.producto_metodos(producto_id,metodo_id) values($1,$2)', [value.product, secondMethod])
    const before = await transaction(client => getTechnicianPackage(client, value.technician, value.service))
    expect(before.products[0]?.dosis).toBe('5 mL/L')
    expect(before.products[0]?.metodoAplicacion).toContain('Nebulización')
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, randomUUID()))
    expect(session.package.products[0]?.metodoAplicacion).toContain('Nebulización')
    expect(session.package.products[0]?.metodoAplicacion).toContain(value.methodCode)
    const frozen = await pool.query('select dosis,metodo_aplicacion_codigo,metodo_aplicacion_nombre_snapshot from public.productos_aplicados where servicio_id=$1', [value.service])
    expect(frozen.rows[0].dosis).toBe('5 mL/L')
    expect(frozen.rows[0].metodo_aplicacion_codigo).toBeNull()
    expect(frozen.rows[0].metodo_aplicacion_nombre_snapshot).toContain('Nebulización')
  })

  it('rejects an incomplete product catalogue but never asks for visit-specific dose or method', async () => {
    const value = await fixture()
    await pool.query('delete from public.producto_metodos where producto_id=$1', [value.product])
    await expect(transaction(client => startTechnicianService(client, value.technician, value.service, 1, randomUUID()))).rejects.toMatchObject({ code:'PRODUCT_CATALOG_INCOMPLETE' })
    expect(Number((await pool.query('select count(*) from private.service_execution_locks where service_id=$1', [value.service])).rows[0].count)).toBe(0)
  })

  it('replays the same start idempotently and rejects request reuse with another device', async () => {
    const value = await fixture(), requestId = randomUUID(), deviceId = randomUUID()
    const run = (selectedDevice: string) => transaction(client => technicianCommand(client, value.technician, requestId, 'SERVICE_START', value.service, 1,
      { deviceId: selectedDevice, version: 1 }, () => startTechnicianService(client, value.technician, value.service, 1, selectedDevice)))
    const first = await run(deviceId), replay = await run(deviceId)
    expect(replay.lock.token).toBe(first.lock.token)
    await expect(run(randomUUID())).rejects.toMatchObject({ code: 'REQUEST_REUSED' })
    expect(Number((await pool.query("select count(*) from public.auditoria where registro_id=$1 and accion='SERVICIO_INICIADO'", [value.service])).rows[0].count)).toBe(1)
  })

  it('saves a criterion evaluation idempotently and rejects a stale version with the remote answer', async () => {
    const value = await fixture(), deviceId = randomUUID(), requestId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, deviceId))
    const criterion = session.package.areas.find(area => area.areaId === value.internalArea)!.criterios.find(item => item.criterioId === value.generalCriterion)!
    const payload = { deviceId, criterionId: criterion.id, version: criterion.version, evaluation: 'CP', observation: 'Mejora pendiente' }
    const save = () => transaction(client => technicianCommand(client, value.technician, requestId, 'CRITERION_EVALUATION', value.service, criterion.version,
      payload, () => saveTechnicianCriterionEvaluation(client, value.technician, value.service, deviceId, session.lock.token, criterion.id, criterion.version, 'CP', 'Mejora pendiente')))
    const first = await save(), replay = await save()
    expect(first.criterion).toMatchObject({ evaluacion: 'CP', observacion: 'Mejora pendiente', version: 2 })
    expect(replay).toEqual(first)
    await expect(transaction(client => saveTechnicianCriterionEvaluation(client, value.technician, value.service, deviceId, session.lock.token,
      criterion.id, 1, 'NC', 'Otra respuesta'))).rejects.toMatchObject({ code: 'VERSION_CONFLICT', details: { remote: { evaluacion: 'CP', version: 2 } } })
    expect(Number((await pool.query("select count(*) from public.auditoria where registro_id=$1 and accion='SERVICIO_CRITERIO_EVALUADO'", [value.service])).rows[0].count)).toBe(1)
  })

  it('registers a no-access Area with mandatory evidence and optimistic concurrency', async () => {
    const value = await fixture(), deviceId = randomUUID(), requestId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, deviceId))
    const area = session.package.areas.find(item => item.areaId === value.internalArea)!
    const photoPath = `services/${value.service}/areas/${area.id}/no-access/evidence.jpg`
    const payload = { deviceId, areaId: area.id, version: area.version, withoutAccess: true, description: 'Puerta cerrada', photoStoragePath: photoPath }
    const save = () => transaction(client => technicianCommand(client, value.technician, requestId, 'AREA_ACCESS', value.service, area.version,
      payload, () => saveTechnicianAreaAccess(client, value.technician, value.service, deviceId, session.lock.token, area.id, area.version, true, 'Puerta cerrada', photoPath)))
    const first = await save(), replay = await save()
    expect(first.area).toMatchObject({ sinAcceso: true, sinAccesoDescripcion: 'Puerta cerrada', sinAccesoFotoStoragePath: photoPath, version: 2 })
    expect(replay).toEqual(first)
    await expect(transaction(client => saveTechnicianAreaAccess(client, value.technician, value.service, deviceId, session.lock.token,
      area.id, 1, false, '', null))).rejects.toMatchObject({ code: 'VERSION_CONFLICT', details: { remote: { sinAcceso: true, version: 2 } } })
    const criterion = area.criterios.find(item => item.criterioId === value.generalCriterion)!
    await expect(transaction(client => saveTechnicianCriterionEvaluation(client, value.technician, value.service, deviceId, session.lock.token,
      criterion.id, criterion.version, 'C', ''))).rejects.toMatchObject({ code: 'AREA_WITHOUT_ACCESS' })
    expect(Number((await pool.query("select count(*) from public.auditoria where registro_id=$1 and accion='SERVICIO_AREA_SIN_ACCESO_REGISTRADA'", [value.service])).rows[0].count)).toBe(1)
  })

  it('saves one device review from frozen pests and requires evidence only for a new bad state', async () => {
    const value = await fixture(), phoneId = randomUUID(), requestId = randomUUID(), reviewId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phoneId))
    const device = session.package.areas.find(area => area.areaId === value.internalArea)!.dispositivos[0]!
    const input = {
      estadoObservado: 'DANADO' as const,
      capturas: [{ plagaCodigo: value.pestCode, cantidad: 3 }],
      consumo: 'Parcial', productoQuimico: 'Cebo', antidoto: 'Sin dato', observaciones: 'Base desprendida',
    }
    await expect(transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId, session.lock.token,
      device.id, reviewId, 0, input, null))).rejects.toMatchObject({ code: 'VALIDATION' })
    const photoPath = `services/${value.service}/devices/${device.id}/review/evidence.jpg`
    const payload = { deviceId: phoneId, serviceDeviceId: device.id, reviewId, version: 0, ...input, photoStoragePath: photoPath }
    const save = () => transaction(client => technicianCommand(client, value.technician, requestId, 'DEVICE_REVIEW', value.service, 0,
      payload, () => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId, session.lock.token, device.id, reviewId, 0, input, photoPath)))
    const first = await save(), replay = await save()
    expect(first.review).toMatchObject({
      id: reviewId, estadoObservado: 'DANADO', version: 1, fotoStoragePath: photoPath,
      capturas: [{ plagaCodigo: value.pestCode, plagaNombreSnapshot: expect.stringContaining('Plaga'), cantidad: 3 }],
    })
    expect(replay).toEqual(first)
    expect((await pool.query('select estado_actual from public.dispositivos where id=$1', [value.device])).rows[0]?.estado_actual).toBe('DANADO')
    await expect(transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId, session.lock.token,
      device.id, reviewId, 0, { ...input, observaciones: 'Respuesta obsoleta' }, photoPath))).rejects.toMatchObject({
      code: 'VERSION_CONFLICT', details: { remote: { estadoObservado: 'DANADO', version: 1 } },
    })
    expect(Number((await pool.query("select count(*) from public.auditoria where registro_id=$1 and accion='SERVICIO_DISPOSITIVO_REVISADO'", [value.service])).rows[0].count)).toBe(1)
  })

  it('updates an existing device review with contiguous SQL parameters', async () => {
    const value = await fixture(), phoneId = randomUUID(), reviewId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phoneId))
    const device = session.package.areas.find(area => area.areaId === value.internalArea)!.dispositivos[0]!
    const input = {
      estadoObservado: 'ACTIVO' as const, capturas: [],
      consumo: '', productoQuimico: '', antidoto: '', observaciones: 'Primera visita',
    }
    const first = await transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId,
      session.lock.token, device.id, reviewId, 0, input, null))
    expect(first.review).toMatchObject({ id: reviewId, version: 1, observaciones: 'Primera visita' })

    // This used to fail with PostgreSQL 42P18: UPDATE supplied 15 arguments
    // while leaving $1 and $3-$7 unspecified.
    const updated = await transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId,
      session.lock.token, device.id, reviewId, first.review.version,
      { ...input, consumo: 'Parcial', observaciones: 'Revisión corregida' }, null))
    expect(updated.review).toMatchObject({
      id: reviewId, version: 2, estadoObservado: 'ACTIVO',
      consumo: 'Parcial', observaciones: 'Revisión corregida',
    })
    const persisted = (await pool.query(
      'select version,observaciones from public.revisiones_dispositivos where id=$1', [reviewId])).rows[0]
    expect(Number(persisted.version)).toBe(2)
    expect(persisted.observaciones).toBe('Revisión corregida')
  })

  it('does not require a new photo when the frozen device was already damaged', async () => {
    const value = await fixture('30 minutes', 'DANADO'), phoneId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phoneId))
    const device = session.package.areas.find(area => area.areaId === value.internalArea)!.dispositivos[0]!
    const saved = await transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId, session.lock.token,
      device.id, randomUUID(), 0, { estadoObservado: 'DANADO', capturas: [], consumo: '', productoQuimico: '', antidoto: '', observaciones: '' }, null))
    expect(saved.review).toMatchObject({ estadoObservado: 'DANADO', fotoStoragePath: null, version: 1 })
  })

  it('creates a permanent device from the frozen catalog and adds it to the current service idempotently', async () => {
    const value = await fixture(), phoneId = randomUUID(), requestId = randomUUID()
    const permanentDeviceId = randomUUID(), serviceDeviceId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phoneId))
    const area = session.package.areas.find(item => item.areaId === value.internalArea)!
    const type = session.package.deviceTypes[0]!
    await expect(pool.query("delete from public.configuracion where categoria='PLAGA' and clave=$1", [value.pestCode]))
      .rejects.toMatchObject({ code: '23503' })
    const input = { numero: 'D-02', tipoCodigo: type.codigo, ubicacion: 'Junto a la puerta' }
    const payload = { deviceId: phoneId, areaId: area.id, permanentDeviceId, serviceDeviceId, ...input }
    const save = () => transaction(client => technicianCommand(client, value.technician, requestId, 'DEVICE_CREATE', value.service, null,
      payload, () => createTechnicianDevice(client, value.technician, value.service, phoneId, session.lock.token,
        area.id, permanentDeviceId, serviceDeviceId, input)))
    const first = await save(), replay = await save()
    expect(replay).toEqual(first)
    expect(first.device).toMatchObject({
      id: serviceDeviceId, dispositivoId: permanentDeviceId, numero: 'D-02', tipoCodigo: type.codigo,
      creadoDuranteServicio: true, estadoAnterior: 'ACTIVO', revisado: false,
    })
    expect((await pool.query('select area_id,estado_actual from public.dispositivos where id=$1', [permanentDeviceId])).rows[0])
      .toEqual({ area_id: value.internalArea, estado_actual: 'ACTIVO' })
    expect((await pool.query('select creado_durante_servicio from public.servicio_dispositivos where id=$1', [serviceDeviceId])).rows[0]?.creado_durante_servicio).toBe(true)
    await expect(transaction(client => createTechnicianDevice(client, value.technician, value.service, phoneId, session.lock.token,
      area.id, randomUUID(), randomUUID(), { ...input, numero: 'D-01' }))).rejects.toMatchObject({ code: 'DEVICE_NUMBER_CONFLICT' })
    expect(Number((await pool.query("select count(*) from public.auditoria where registro_id=$1 and accion='SERVICIO_DISPOSITIVO_CREADO'", [value.service])).rows[0].count)).toBe(1)
    for (const serviceArea of session.package.areas) {
      for (const criterion of serviceArea.criterios) {
        await transaction(client => saveTechnicianCriterionEvaluation(client, value.technician, value.service,
          phoneId, session.lock.token, criterion.id, criterion.version, 'C', ''))
      }
    }
    const finish = () => transaction(client => finalizeTechnicianService(client, value.technician, value.service,
      phoneId, session.lock.token, 'services/tech.png', 'services/client.png', 'Cliente de prueba'))
    await expect(finish()).rejects.toMatchObject({ code: 'SERVICE_INCOMPLETE' })
    await transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId,
      session.lock.token, area.dispositivos[0]!.id, randomUUID(), 0,
      { estadoObservado: 'ACTIVO', capturas: [], consumo: '', productoQuimico: '', antidoto: '', observaciones: '' }, null))
    const completed = await finish()
    expect(completed.package.service.estado).toBe('FINALIZADO')
    expect(completed.package.areas.flatMap(item => item.dispositivos).find(device => device.id === serviceDeviceId))
      .toMatchObject({ creadoDuranteServicio: true, revisado: false, revision: null })
    const report = await transaction(client => loadServiceResultsData(client, value.service))
    expect(report.areas.flatMap(item => item.puntos).find(point => point.numero === 'D-02'))
      .toMatchObject({ instalado: true, estado: null, capturas: [] })
  })

  it('keeps one persistent mobile editor until an administrator releases the service', async () => {
    const value = await fixture(), firstDevice = randomUUID(), secondDevice = randomUUID()
    await transaction(client => startTechnicianService(client, value.technician, value.service, 1, firstDevice))
    await expect(transaction(client => claimTechnicianService(client, value.collaborator, value.service, secondDevice))).rejects.toMatchObject({ code: 'SERVICE_LOCKED' })
    await transaction(client => releaseTechnicianServiceLock(client, value.admin, value.service, 'Cambio autorizado de equipo'))
    const claimed = await transaction(client => claimTechnicianService(client, value.collaborator, value.service, secondDevice))
    expect(claimed.lock.deviceId).toBe(secondDevice)
  })

  it('enforces assigned-technician RLS and denies direct snapshot writes', async () => {
    const value = await fixture(), phoneId = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phoneId))
    const device = session.package.areas.find(area => area.areaId === value.internalArea)!.dispositivos[0]!
    await transaction(client => saveTechnicianDeviceReview(client, value.technician, value.service, phoneId, session.lock.token,
      device.id, randomUUID(), 0, { estadoObservado: 'ACTIVO', capturas: [], consumo: '', productoQuimico: '', antidoto: '', observaciones: '' }, null))
    const authSession = { iat: 1700000000, exp: 4102444800 }
    for (const user of [value.technician, value.unrelated]) {
      await pool.query(`insert into private.user_sessions(session_id,auth_user_id,active_role,expires_at)
        values(private.session_key($1,$2::jsonb),$1,'TECNICO',to_timestamp(4102444800))`, [`technician-ci:${user}`, JSON.stringify(authSession)])
    }
    async function asTechnician(user: string, work: (client: PoolClient) => Promise<unknown>): Promise<unknown> {
      return transaction(async client => {
        await client.query("select set_config('test.user_id',$1,true),set_config('test.auth_session',$2,true)", [`technician-ci:${user}`, JSON.stringify(authSession)])
        await client.query('set local role authenticated')
        return work(client)
      })
    }
    expect(await asTechnician(value.technician, async client => (await client.query('select id from public.servicio_areas where servicio_id=$1', [value.service])).rows)).toHaveLength(2)
    expect(await asTechnician(value.technician, async client => (await client.query('select id from public.revisiones_dispositivos where servicio_id=$1', [value.service])).rows)).toHaveLength(1)
    expect(await asTechnician(value.technician, async client => (await client.query('select id from public.servicio_tipos_dispositivo where servicio_id=$1', [value.service])).rows)).not.toHaveLength(0)
    expect(await asTechnician(value.unrelated, async client => (await client.query('select id from public.servicio_areas where servicio_id=$1', [value.service])).rows)).toEqual([])
    expect(await asTechnician(value.unrelated, async client => (await client.query('select id from public.revisiones_dispositivos where servicio_id=$1', [value.service])).rows)).toEqual([])
    expect(await asTechnician(value.unrelated, async client => (await client.query('select id from public.servicio_tipos_dispositivo where servicio_id=$1', [value.service])).rows)).toEqual([])
    await expect(asTechnician(value.technician, client => client.query('update public.servicio_areas set posicion_recorrido=0 where servicio_id=$1', [value.service]))).rejects.toMatchObject({ code: '42501' })
  })
})

describe('atomic automatic certificates · real PostgreSQL, simulated PDF and R2', () => {
  beforeEach(() => {
    certificateIO.pdf.mockReset().mockResolvedValue(Buffer.from('%PDF-test'))
    certificateIO.read.mockReset().mockResolvedValue(Buffer.from('word'))
    certificateIO.write.mockReset().mockResolvedValue(undefined)
  })
  async function preparedVisit() {
    const value = await fixture(), vehicles = [randomUUID(),randomUUID()]
    const {rows:[service]} = await pool.query<{sede_id:string}>('select sede_id from public.servicios where id=$1',[value.service])
    await pool.query(`update public.sedes set maneja_vehiculos=true,genera_certificado_vehiculo=true,
      vigencia_cert_vehiculo_meses=12 where id=$1`,[service!.sede_id])
    await pool.query(`insert into public.vehiculos(id,sede_id,placa) values($1,$3,'ABC123'),($2,$3,'XYZ789')`,[...vehicles,service!.sede_id])
    await transaction(client => startTechnicianService(client,value.technician,value.service,1,randomUUID()))
    await pool.query(`update public.servicios set estado='FINALIZADO',inicio_real=now()-interval '1 hour',fin_real=now(),
      firma_tecnico_storage_path='services/test/technician.png',firma_tecnico_usuario_id=$3,
      firma_cliente_storage_path='services/test/client.png',firma_cliente_nombre='Cliente',firma_cliente_at=now(),
      vehiculos_atendidos_ids_json=$2::jsonb where id=$1`,[value.service,JSON.stringify(vehicles),value.technician])
    for(const [type,prefix] of [['ESTABLECIMIENTO','clients/establishment-templates'],['VEHICULO','sites/vehicle-templates']]) {
      await pool.query(`insert into public.configuracion(categoria,clave,nombre,valor)
        values('SISTEMA',$1,'Plantilla de prueba',$2::jsonb) on conflict(categoria,clave) do update set valor=excluded.valor,activo=true`,
      ['CERTIFICADO_PLANTILLA_'+type,JSON.stringify({storagePath:`${prefix}/${randomUUID()}-test.docx`})])
    }
    return {value,vehicles}
  }
  it('commits establishment and every attended vehicle together', async () => {
    const {value}=await preparedVisit()
    expect(await ensureReportCertificates(value.service,value.technician,async()=>undefined)).toHaveLength(3)
    const saved=await pool.query('select tipo_certificado from public.certificados where servicio_id=$1',[value.service])
    expect(saved.rows).toHaveLength(3)
    expect(saved.rows.filter(row=>row.tipo_certificado==='VEHICULO')).toHaveLength(2)
  })
  it('rolls back earlier inserts when the final vehicle conflicts at commit', async () => {
    const {value,vehicles}=await preparedVisit()
    certificateIO.pdf.mockResolvedValueOnce(Buffer.from('%PDF-1')).mockResolvedValueOnce(Buffer.from('%PDF-2'))
      .mockImplementationOnce(async()=>{
        await pool.query(`insert into public.certificados(id,servicio_id,tipo_certificado,vehiculo_id,fecha_expedicion,
          vigencia_meses,fecha_vencimiento,plantilla_storage_path_usada,pdf_storage_path,estado_generacion)
          values($1,$2,'VEHICULO',$3,current_date,12,current_date+365,'sites/vehicle-templates/existing.docx','certificates/existing.pdf','GENERADO')`,
        [randomUUID(),value.service,vehicles[1]])
        return Buffer.from('%PDF-3')
      })
    await expect(ensureReportCertificates(value.service,value.technician,async()=>undefined)).rejects.toMatchObject({code:'23505'})
    const saved=await pool.query('select vehiculo_id from public.certificados where servicio_id=$1',[value.service])
    expect(saved.rows).toEqual([{vehiculo_id:vehicles[1]}])
    const cleanup=await pool.query(`select payload from private.integration_jobs where job_type='STORAGE_CLEANUP'
      and payload->>'scope'='CERTIFICATE_ORPHANS' and payload::text like $1`,['%'+value.service+'%'])
    expect(cleanup.rows[0]?.payload.paths).toHaveLength(3)
  })
})


describe('criterion-linked findings · local PostgreSQL', () => {
  it('creates and updates one finding as part of saving an observed criterion with photos', async () => {
    const value = await fixture(), phone = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phone))
    const area = session.package.areas.find(item => item.areaId === value.internalArea)!
    const criterion = area.criterios.find(item => item.criterioId === value.generalCriterion)!
    const photo = `services/${value.service}/criteria/${criterion.id}/evidence/photo.jpg`
    const save = (version: number, observation: string, paths: string[]) => transaction(client =>
      saveTechnicianCriterionEvaluation(client, value.technician, value.service, phone, session.lock.token,
        criterion.id, version, 'NC', observation, paths, true))
    await expect(save(criterion.version, '  ', [photo])).rejects.toMatchObject({ code: 'VALIDATION' })
    const withoutPhoto = await save(criterion.version, 'Observación sin foto', [])
    expect(withoutPhoto.finding).toBeUndefined()
    const first = await save(withoutPhoto.criterion.version, 'Se observa una abertura', [photo])
    expect(first.finding).toMatchObject({ evaluacionAperturaId: criterion.id, descripcion: 'Se observa una abertura', evidenciasAperturaStoragePaths: [photo] })
    const second = await save(first.criterion.version, 'Abertura junto a la puerta', [photo])
    expect(second.finding).toMatchObject({ id: first.finding!.id, descripcion: 'Abertura junto a la puerta' })
    const stored = await pool.query('select id from public.hallazgos where evaluacion_apertura_id=$1', [criterion.id])
    expect(stored.rows).toEqual([{ id: first.finding!.id }])
  })

  it('accepts a confirmed resolution without a new photograph and saves the review', async () => {
    const value = await fixture(), phone = randomUUID(), previous = randomUUID(), findingId = randomUUID()
    await pool.query(`insert into public.servicios(id,sede_id,tipo_servicio,estado,inicio_programado,fin_programado,inicio_real,
      creado_por_id,tecnico_responsable_id,valor_servicio)
      select $2,sede_id,tipo_servicio,'EN_PROCESO',inicio_programado-interval '20 days',
      fin_programado-interval '20 days',now()-interval '20 days',creado_por_id,tecnico_responsable_id,0
      from public.servicios where id=$1`, [value.service, previous])
    await pool.query(`insert into public.hallazgos(id,sede_id,area_id,servicio_apertura_id,fecha_apertura,
      descripcion,recomendacion_accion,estado,responsable_nombre)
      select $2,sede_id,$3,$4,now()-interval '19 days','Abertura','Revisar','ABIERTO','Responsable'
      from public.servicios where id=$1`, [value.service, findingId, value.internalArea, previous])
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phone))
    const area = session.package.areas.find(item => item.areaId === value.internalArea)!
    const close = (confirmResolved: boolean) => transaction(client => saveTechnicianFindingStatus(client, value.technician,
      value.service, phone, session.lock.token, area.id, findingId, 1, { estado: 'CERRADO', observacionCierre: '', confirmResolved }, []))
    await expect(close(false)).rejects.toMatchObject({ code: 'VALIDATION' })
    const result = await close(true)
    expect(result.finding).toMatchObject({ estado: 'CERRADO', servicioCierreId: value.service, resultadoSeguimiento: 'CERRADO' })
    const saved = await pool.query('select cierre_confirmado,evidencias_cierre_storage_paths from public.hallazgos where id=$1', [findingId])
    expect(saved.rows).toEqual([{ cierre_confirmado: true, evidencias_cierre_storage_paths: [] }])
  })

  it('keeps criterion snapshots, shares evidence and protects the file after unlinking the evaluation', async () => {
    const value = await fixture(), phone = randomUUID(), first = randomUUID(), second = randomUUID()
    const session = await transaction(client => startTechnicianService(client, value.technician, value.service, 1, phone))
    const area = session.package.areas.find(item => item.areaId === value.internalArea)!
    const criterion = area.criterios.find(item => item.criterioId === value.generalCriterion)!
    const path = `services/${value.service}/criteria/${criterion.id}/evidence/shared.jpg`
    const saved = await transaction(client => saveTechnicianCriterionEvaluation(client, value.technician, value.service,
      phone, session.lock.token, criterion.id, criterion.version, 'NC', 'Grieta', [path]))
    for (const findingId of [first, second]) {
      const result = await transaction(client => createTechnicianFinding(client, value.technician, value.service,
        phone, session.lock.token, area.id, findingId, { criterionId: criterion.id, descripcion: 'Grieta', recomendacionAccion: 'Sellar' }, [path]))
      expect(result.finding).toMatchObject({ criterioId: value.generalCriterion, criterioNombre: criterion.nombre,
        evaluacionAperturaId: criterion.id, evidenciasAperturaStoragePaths: [path] })
    }
    const wrongArea = session.package.areas.find(item => item.areaId === value.externalArea)!
    await expect(transaction(client => createTechnicianFinding(client, value.technician, value.service, phone, session.lock.token,
      wrongArea.id, randomUUID(), { criterionId: criterion.id, descripcion: 'Otra', recomendacionAccion: 'Sellar' }, [path])))
      .rejects.toMatchObject({ code: 'VALIDATION' })
    const removed = await transaction(client => saveTechnicianCriterionEvaluation(client, value.technician, value.service,
      phone, session.lock.token, criterion.id, saved.criterion.version, 'C', '', []))
    expect(removed.removedEvidenceStoragePaths).toEqual([])
    await pool.query('update public.criterios_mip set nombre=$2,activo=false where id=$1', [value.generalCriterion, 'Nombre actualizado ' + value.generalCriterion])
    const refreshed = await transaction(client => getTechnicianPackage(client, value.technician, value.service))
    expect(refreshed.areas.find(item => item.id === area.id)!.hallazgos.find(item => item.id === first)!.criterioNombre).toBe(criterion.nombre)
    await expect(transaction(client => saveTechnicianFindingStatus(client, value.technician, value.service, phone,
      session.lock.token, area.id, first, 1, { estado: 'CERRADO', observacionCierre: 'No permitido' }, [])))
      .rejects.toMatchObject({ code: 'FINDING_SAME_SERVICE' })
    await transaction(client => saveTechnicianCriterionEvaluation(client,value.technician,value.service,phone,session.lock.token,criterion.id,removed.criterion.version,'C','',[path]))
    for (const currentArea of refreshed.areas) {
      for (const current of currentArea.criterios) if (!current.evaluacion) await transaction(client => saveTechnicianCriterionEvaluation(client,
        value.technician,value.service,phone,session.lock.token,current.id,current.version,'C',''))
      for (const device of currentArea.dispositivos) await transaction(client => saveTechnicianDeviceReview(client,value.technician,value.service,
        phone,session.lock.token,device.id,randomUUID(),0,{estadoObservado:'ACTIVO',capturas:[],consumo:'',productoQuimico:'',antidoto:'',observaciones:''},null))
    }
    const closureNotes = ['Coordinar el ingreso con mantenimiento.']
    await transaction(client => finalizeTechnicianService(client,value.technician,value.service,phone,session.lock.token,
      'services/synthetic-tech.png','services/synthetic-client.png','Cliente',closureNotes))
    const retained = await pool.query("select category,expires_at > now() + interval '11 months' as protected from private.storage_retention_candidates where storage_path=$1",[path])
    expect(retained.rows).toEqual([{category:'FINDING_OPENING',protected:true}])
    const report = await transaction(client => loadServiceResultsData(client,value.service))
    expect(report.closureNotes).toEqual(closureNotes)
    expect((await transaction(client => getService(client,value.service))).closureNotes).toEqual(closureNotes)
    expect(report.areas.flatMap(item => item.hallazgos)).toEqual([
      expect.objectContaining({criterioId:value.generalCriterion,criterioNombre:criterion.nombre,evaluacionAperturaId:criterion.id,fotos:[path],estado:'ABIERTO'}),
      expect.objectContaining({criterioId:value.generalCriterion,criterioNombre:criterion.nombre,evaluacionAperturaId:criterion.id,fotos:[path],estado:'ABIERTO'}),
    ])
    const { id: siteId } = (await pool.query<{id:string}>('select sede_id as id from public.servicios where id=$1',[value.service])).rows[0]!
    const matches = await transaction(client => listSiteFindings(client,siteId,{
      page:1,search:criterion.nombre,area:'',state:'PENDING',active:'',trap:'',from:'',to:'',
    }))
    expect(matches.items.map(item=>item.id).sort()).toEqual([first,second].sort())
  })
})
