import { findingCriterion, unreferencedFindingPhotos } from './finding-evidence'
import type { PoolClient } from 'pg'
import type { MipEvaluation, TechnicianAreaAccessResult, TechnicianAreaAccessState, TechnicianSiteAreaCreationInput, TechnicianSiteAreaCreationResult, TechnicianAreaOrderResult, TechnicianAreaOrderVersion, TechnicianCriterion, TechnicianCriterionEvaluationResult, TechnicianDevice, TechnicianDeviceCapture, TechnicianDeviceCreationInput, TechnicianDeviceCreationResult, TechnicianDeviceReview, TechnicianDeviceReviewInput, TechnicianDeviceReviewResult, TechnicianExecutionLock, TechnicianExecutionSession, TechnicianFinding, TechnicianFindingCreateInput, TechnicianFindingResult, TechnicianFindingStatusInput, TechnicianPestSnapshot, TechnicianServicePackage } from '../../../src/types/technicianServices'
import { technicianDevicePhotoRequired } from '../../../src/helpers/technicianServices'
import { ApiError } from '../auth'
import { assertVersion, audit, queueServiceCertificates } from '../services/commands'
import { assignedServiceState, getTechnicianPackage } from './queries'

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`
  return JSON.stringify(value) ?? 'null'
}

export async function technicianCommand<T>(client: PoolClient, userId: string, requestId: string, entity: string, serviceId: string, version: number | null, payload: unknown, work: () => Promise<T>): Promise<T> {
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))', [`technician-service-command:${requestId}`])
  const previous = (await client.query<{ user_id: string; entity: string; record_id: string; base_version: string | null; payload: unknown; status: string; result_json: T | null }>(
    'select user_id,entity,record_id,base_version,payload,status,result_json from private.sync_operations where id=$1', [requestId])).rows[0]
  if (previous) {
    const same = previous.user_id === userId && previous.entity === entity && previous.record_id === serviceId
      && (previous.base_version == null ? version == null : Number(previous.base_version) === version) && canonical(previous.payload) === canonical(payload)
    if (!same) throw new ApiError(409, 'Esta operación ya fue usada con otros datos.', 'REQUEST_REUSED')
    if (previous.status === 'APPLIED' && previous.result_json) return previous.result_json
    throw new ApiError(409, 'La operación anterior no quedó disponible para reintento.', 'REQUEST_NOT_APPLIED')
  }
  await client.query(`insert into private.sync_operations(id,user_id,entity,record_id,base_version,payload)
    values($1,$2,$3,$4,$5,$6::jsonb)`, [requestId, userId, entity, serviceId, version, JSON.stringify(payload)])
  const result = await work()
  await client.query("update private.sync_operations set status='APPLIED',result_json=$2::jsonb,updated_at=now() where id=$1", [requestId, JSON.stringify(result)])
  return result
}

async function acquireLock(client: PoolClient, userId: string, serviceId: string, deviceId: string): Promise<TechnicianExecutionLock> {
  const current = (await client.query<{ user_id: string; device_id: string; lock_token: string; acquired_at: Date }>(
    'select user_id,device_id,lock_token,acquired_at from private.service_execution_locks where service_id=$1 for update', [serviceId])).rows[0]
  if (current) {
    if (current.user_id !== userId || current.device_id !== deviceId) throw new ApiError(409, 'Este servicio está abierto en otro celular. Solicita al Administrador liberar el acceso.', 'SERVICE_LOCKED')
    return { token: current.lock_token, deviceId: current.device_id, acquiredAt: current.acquired_at.toISOString() }
  }
  const { rows } = await client.query<{ lock_token: string; device_id: string; acquired_at: Date }>(`insert into private.service_execution_locks(service_id,user_id,device_id)
    values($1,$2,$3) returning lock_token,device_id,acquired_at`, [serviceId, userId, deviceId])
  return { token: rows[0]!.lock_token, deviceId: rows[0]!.device_id, acquiredAt: rows[0]!.acquired_at.toISOString() }
}

async function assertExecutionLock(client: PoolClient, userId: string, serviceId: string, deviceId: string, lockToken: string): Promise<void> {
  const current = (await client.query<{ user_id: string; device_id: string; lock_token: string }>(
    'select user_id,device_id,lock_token from private.service_execution_locks where service_id=$1 for update', [serviceId])).rows[0]
  if (!current || current.user_id !== userId || current.device_id !== deviceId || current.lock_token !== lockToken) {
    throw new ApiError(409, 'Este celular ya no tiene permiso para editar el servicio. Solicita al Administrador liberar el acceso.', 'SERVICE_LOCKED')
  }
}

export async function authorizeTechnicianServiceChange(client: PoolClient, userId: string, serviceId: string, deviceId: string, lockToken: string): Promise<void> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'El servicio no está disponible para edición técnica.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, deviceId, lockToken)
}

export async function authorizeTechnicianAreaChange(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  areaId: string,
  lockArea = false,
): Promise<TechnicianAreaAccessState> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.tipo_servicio !== 'PRINCIPAL' || service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'Las excepciones de acceso solo se registran durante un servicio Principal En proceso.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, deviceId, lockToken)
  const area = (await client.query<TechnicianAreaAccessState>(`select id,sin_acceso as "sinAcceso",
    sin_acceso_descripcion as "sinAccesoDescripcion",sin_acceso_foto_storage_path as "sinAccesoFotoStoragePath",
    sin_acceso_evidencias_storage_paths as "sinAccesoEvidenciasStoragePaths",version::integer from public.servicio_areas where id=$2 and servicio_id=$1${lockArea ? ' for update' : ''}`,
  [serviceId, areaId])).rows[0]
  if (!area) throw new ApiError(404, 'El Área no pertenece a este servicio.', 'AREA_NOT_FOUND')
  return area
}

export async function saveTechnicianAreaAccess(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  areaId: string,
  expectedVersion: number,
  withoutAccess: boolean,
  description: string,
  photoStoragePath: string | null,
  photoStoragePaths: string[] = photoStoragePath ? [photoStoragePath] : [],
): Promise<TechnicianAreaAccessResult & { removedPhotoPaths: string[] }> {
  const current = await authorizeTechnicianAreaChange(client, userId, serviceId, deviceId, lockToken, areaId, true)
  if (current.version !== expectedVersion) {
    throw new ApiError(409, 'El estado de acceso del Área cambió. Conservamos tu respuesta para que decidas cómo continuar.', 'VERSION_CONFLICT', { remote: current })
  }
  const normalizedDescription = description.trim()
  if (withoutAccess && (!normalizedDescription || !photoStoragePaths.length || photoStoragePaths.length > 5)) {
    throw new ApiError(422, 'Describe la novedad y adjunta una fotografía para registrar el Área sin acceso.', 'VALIDATION')
  }
  if (normalizedDescription.length > 2_000) throw new ApiError(422, 'La descripción no puede superar 2000 caracteres.', 'VALIDATION')
  const { rows } = await client.query<TechnicianAreaAccessState>(`update public.servicio_areas
    set sin_acceso=$3,sin_acceso_descripcion=$4,sin_acceso_foto_storage_path=$5,
      sin_acceso_evidencias_storage_paths=$6::jsonb
    where servicio_id=$1 and id=$2
    returning id,sin_acceso as "sinAcceso",sin_acceso_descripcion as "sinAccesoDescripcion",
      sin_acceso_foto_storage_path as "sinAccesoFotoStoragePath",
      sin_acceso_evidencias_storage_paths as "sinAccesoEvidenciasStoragePaths",version::integer`,
  [serviceId, areaId, withoutAccess, withoutAccess ? normalizedDescription : null,
    withoutAccess ? photoStoragePaths[0] : null, JSON.stringify(withoutAccess ? photoStoragePaths : [])])
  const area = rows[0]!
  await audit(client, userId, withoutAccess ? 'SERVICIO_AREA_SIN_ACCESO_REGISTRADA' : 'SERVICIO_AREA_ACCESO_HABILITADO', serviceId, {
    areaId,
    photoCount: area.sinAccesoEvidenciasStoragePaths?.length ?? 0,
  })
  return {
    area,
    removedPhotoPaths: (current.sinAccesoEvidenciasStoragePaths ?? (current.sinAccesoFotoStoragePath ? [current.sinAccesoFotoStoragePath] : []))
      .filter(path => !(area.sinAccesoEvidenciasStoragePaths ?? []).includes(path)),
  }
}

/**
 * Create the permanent Area in the Sede. The companion servicio_areas row is
 * only an immutable visit snapshot, needed to evaluate the Area right now.
 * All records are inserted atomically in the existing technician transaction.
 */
export async function createTechnicianSiteArea(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  areaId: string,
  serviceAreaId: string,
  input: TechnicianSiteAreaCreationInput,
  criteria: Array<{ id: string; criterioId: string }>,
): Promise<TechnicianSiteAreaCreationResult> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.tipo_servicio !== 'PRINCIPAL' || service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'Solo puedes registrar Áreas de una Sede durante un servicio Principal en proceso.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, deviceId, lockToken)
  const site = (await client.query<{ siteId: string; siteType: string }>(
    `select s.sede_id as "siteId",se.tipo_sede as "siteType"
     from public.servicios s join public.sedes se on se.id=s.sede_id where s.id=$1`, [serviceId],
  )).rows[0]
  if (!site || site.siteType !== 'NEGOCIO') throw new ApiError(422, 'Esta Sede no admite Áreas MIP.', 'VALIDATION')
  const nombre = input.nombre.trim()
  if (!nombre || nombre.length > 150) throw new ApiError(422, 'El nombre del Área es obligatorio (máximo 150 caracteres).', 'VALIDATION')
  if (criteria.length > 500 || new Set(criteria.map(item => item.criterioId)).size !== criteria.length
    || new Set(criteria.map(item => item.id)).size !== criteria.length) {
    throw new ApiError(422, 'Actualiza los criterios disponibles del servicio.', 'VALIDATION')
  }

  // Serialize creation by Sede/name; a pre-existing inactive Area must be
  // reactivated administratively rather than silently duplicated.
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',
    [`site-area:${site.siteId}:${nombre.toLocaleLowerCase('es-CO')}`])
  const existing = (await client.query<{ activo: boolean }>(
    'select activo from public.areas where sede_id=$1 and lower(btrim(nombre))=lower(btrim($2)) limit 1',
    [site.siteId, nombre],
  )).rows[0]
  if (existing) throw new ApiError(409, existing.activo
    ? 'Esta Área ya existe en la Sede y no puede duplicarse.'
    : 'Esta Área está inactiva. Solicita al administrador que la reactive.', 'SITE_AREA_EXISTS')

  const applicable = (await client.query<{ id: string }>(`
    select id from public.criterios_mip
    where activo and (not solo_area_externa or $1::boolean)
    order by id for share`, [input.esExterna])).rows.map(item => item.id)
  if (!applicable.length) throw new ApiError(422, 'No hay criterios MIP configurados para este tipo de Área.', 'AREA_CRITERIA_UNAVAILABLE')
  if (criteria.length && (applicable.length !== criteria.length ||
    criteria.some(item => !applicable.includes(item.criterioId)))) {
    throw new ApiError(409, 'Los criterios MIP cambiaron. Actualiza el servicio antes de registrar esta Área.', 'AREA_CRITERIA_CONFLICT')
  }
  const evaluations = criteria.length ? criteria : applicable.map(criterioId => ({ id: crypto.randomUUID(), criterioId }))
  const count = (await client.query<{ total: number }>(
    'select count(*)::integer as total from public.servicio_areas where servicio_id=$1', [serviceId],
  )).rows[0]?.total ?? 0
  if (count >= 500) throw new ApiError(422, 'Este servicio alcanzó el máximo de Áreas.', 'VALIDATION')

  await client.query(`insert into public.areas(id,sede_id,nombre,es_externa,activo)
    values($1,$2,$3,$4,true)`, [areaId, site.siteId, nombre, input.esExterna])
  await client.query(`insert into public.servicio_areas
    (id,servicio_id,area_id,nombre_snapshot,es_externa_snapshot,posicion_inicial,posicion_recorrido)
    select $1,$2,$3,$4,$5,coalesce(max(posicion_inicial),-1)+1,coalesce(max(posicion_recorrido),-1)+1
    from public.servicio_areas where servicio_id=$2`,
  [serviceAreaId, serviceId, areaId, nombre, input.esExterna])
  const inserted = await client.query(`insert into public.evaluaciones_mip_area
    (id,servicio_id,servicio_area_id,area_id,criterio_id,criterio_nombre_snapshot,solo_area_externa_snapshot)
    select requested.id,$1,$2,$3,c.id,c.nombre,c.solo_area_externa
    from unnest($4::uuid[],$5::uuid[]) as requested(id,criterio_id)
    join public.criterios_mip c on c.id=requested.criterio_id`,
  [serviceId, serviceAreaId, areaId, evaluations.map(item => item.id), evaluations.map(item => item.criterioId)])
  if (inserted.rowCount !== evaluations.length) throw new ApiError(409, 'Los criterios MIP cambiaron. Actualiza el servicio.', 'AREA_CRITERIA_CONFLICT')
  await audit(client, userId, 'SEDE_AREA_CREADA_POR_TECNICO', serviceId,
    { siteId: site.siteId, areaId, serviceAreaId, nombre, esExterna: input.esExterna })
  const { areas, areaCriteriaCatalog } = await getTechnicianPackage(client, userId, serviceId)
  const area = areas.find(item => item.id === serviceAreaId)
  if (!area) throw new ApiError(500, 'No fue posible recuperar el Área creada.', 'UNEXPECTED')
  return { area, areaCriteriaCatalog }
}

export async function saveTechnicianAreaOrder(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  areaIds: string[],
  versions: TechnicianAreaOrderVersion[],
): Promise<TechnicianAreaOrderResult> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.tipo_servicio !== 'PRINCIPAL' || service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'El recorrido solo se modifica durante un servicio Principal En proceso.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, deviceId, lockToken)
  const current = (await client.query<{ id: string; version: string; posicion_recorrido: number }>(
    'select id,version,posicion_recorrido from public.servicio_areas where servicio_id=$1 order by posicion_recorrido,id for update', [serviceId])).rows
  const currentIds = current.map(area => area.id)
  if (areaIds.length !== currentIds.length || new Set(areaIds).size !== areaIds.length || currentIds.some(id => !areaIds.includes(id))) {
    throw new ApiError(409, 'La composición del recorrido cambió. Conservamos tu propuesta para que revises el orden vigente.', 'AREA_COMPOSITION_CONFLICT', {
      remote: {
        areaIds: currentIds,
        versions: current.map(area => ({ id: area.id, version: Number(area.version) })),
      },
    })
  }
  const expected = new Map(versions.map(item => [item.id, item.version]))
  const versionConflict = expected.size !== current.length || current.some(area => expected.get(area.id) !== Number(area.version))
  if (versionConflict) {
    throw new ApiError(409, 'El recorrido cambió. Conservamos tu propuesta para que decidas cómo continuar.', 'VERSION_CONFLICT', {
      remote: {
        areaIds: currentIds,
        versions: current.map(area => ({ id: area.id, version: Number(area.version) })),
      },
    })
  }
  await client.query('set constraints all deferred')
  const updated = (await client.query<{ id: string; version: string; posicion_recorrido: number }>(`update public.servicio_areas area
    set posicion_recorrido=(ordered.position-1)::integer
    from unnest($2::uuid[]) with ordinality as ordered(id,position)
    where area.servicio_id=$1 and area.id=ordered.id
    returning area.id,area.version,area.posicion_recorrido`, [serviceId, areaIds])).rows
  if (updated.length !== areaIds.length) throw new ApiError(409, 'El recorrido cambió durante el guardado.', 'VERSION_CONFLICT')
  const positions = new Map(updated.map(area => [area.id, area]))
  const result: TechnicianAreaOrderResult = {
    areas: areaIds.map(id => ({ id, version: Number(positions.get(id)!.version), posicionRecorrido: positions.get(id)!.posicion_recorrido })),
  }
  await audit(client, userId, 'SERVICIO_RECORRIDO_REORDENADO', serviceId, { areaIds })
  return result
}

export async function saveTechnicianCriterionEvaluation(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  criterionId: string,
  expectedVersion: number,
  evaluation: MipEvaluation,
  observation: string,
  evidenceStoragePaths: string[] = [],
  trackFinding = false,
): Promise<TechnicianCriterionEvaluationResult> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.tipo_servicio !== 'PRINCIPAL' || service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'Los criterios solo se evalúan durante un servicio Principal En proceso.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, deviceId, lockToken)
  const current = (await client.query<(TechnicianCriterion & { sinAcceso: boolean; areaId: string })>(`select evaluation.id,
    evaluation.criterio_id as "criterioId",evaluation.criterio_nombre_snapshot as nombre,
    evaluation.solo_area_externa_snapshot as "soloAreaExterna",evaluation.evaluacion,
    evaluation.observacion,evaluation.evidencias_storage_paths as "evidenciasStoragePaths",
    evaluation.version::integer,area.sin_acceso as "sinAcceso",area.id as "areaId"
    from public.evaluaciones_mip_area evaluation
    join public.servicio_areas area on area.id=evaluation.servicio_area_id
    where evaluation.id=$2 and evaluation.servicio_id=$1 and area.servicio_id=$1
    for update of evaluation`, [serviceId, criterionId])).rows[0]
  if (!current) throw new ApiError(404, 'El criterio no pertenece a este servicio.', 'CRITERION_NOT_FOUND')
  if (current.sinAcceso) throw new ApiError(409, 'El Área está registrada sin acceso. Habilita la evaluación antes de cambiar sus criterios.', 'AREA_WITHOUT_ACCESS')
  if (current.version !== expectedVersion) {
    throw new ApiError(409, 'El criterio cambió. Conservamos tu respuesta para que decidas cómo continuar.', 'VERSION_CONFLICT', { remote: current })
  }
  const normalizedObservation = observation.trim()
  if (trackFinding && evidenceStoragePaths.length && !normalizedObservation) {
    throw new ApiError(422, 'Escribe una observación para las fotos del criterio.', 'VALIDATION')
  }
  const removedEvidenceStoragePaths = current.evidenciasStoragePaths.filter(path => !evidenceStoragePaths.includes(path))
  const { rows } = await client.query<TechnicianCriterion>(`update public.evaluaciones_mip_area set evaluacion=$3,observacion=$4
    ,evidencias_storage_paths=$5::jsonb
    where id=$2 and servicio_id=$1 returning id,criterio_id as "criterioId",criterio_nombre_snapshot as nombre,
    solo_area_externa_snapshot as "soloAreaExterna",evaluacion,observacion,
    evidencias_storage_paths as "evidenciasStoragePaths",version::integer`,
  [serviceId, criterionId, evaluation, normalizedObservation || null, JSON.stringify(evidenceStoragePaths)])
  await audit(client, userId, 'SERVICIO_CRITERIO_EVALUADO', serviceId, {
    areaId: current.areaId,
    criterionId,
    evaluation,
    hasObservation: Boolean(normalizedObservation),
    evidenceCount: evidenceStoragePaths.length,
  })
  const finding = trackFinding && evidenceStoragePaths.length
    ? await saveCriterionFinding(client, userId, serviceId, deviceId, lockToken, current.areaId, criterionId, normalizedObservation, evidenceStoragePaths)
    : undefined
  return { criterion: rows[0]!, finding, removedEvidenceStoragePaths: await unreferencedFindingPhotos(client, removedEvidenceStoragePaths) }
}

async function saveCriterionFinding(client: PoolClient, userId: string, serviceId: string, deviceId: string,
  lockToken: string, areaId: string, criterionId: string, observation: string, paths: string[]): Promise<TechnicianFinding> {
  const existing = (await client.query<{ id: string }>(`select id from public.hallazgos
    where servicio_apertura_id=$1 and evaluacion_apertura_id=$2
    order by (id=$2) desc, fecha_apertura, id limit 1`, [serviceId, criterionId])).rows[0]
  if (!existing) {
    const { finding } = await createTechnicianFinding(client, userId, serviceId, deviceId, lockToken, areaId, criterionId,
      { criterionId, descripcion: observation, recomendacionAccion: 'Revisar en la próxima visita.' }, paths)
    return finding
  }
  if (existing.id === criterionId) await client.query(`update public.hallazgos
    set descripcion=$2,evidencias_apertura_storage_paths=$3::jsonb
    where id=$1 and (descripcion is distinct from $2 or evidencias_apertura_storage_paths is distinct from $3::jsonb)`,
  [criterionId, observation, JSON.stringify(paths)])
  const finding = await getFinding(client, existing.id, serviceId)
  if (!finding) throw new ApiError(500, 'No fue posible recuperar el Hallazgo del criterio.', 'UNEXPECTED')
  return finding
}

type TechnicianDeviceReviewContext = Pick<TechnicianDevice, 'id' | 'dispositivoId' | 'numero' | 'ubicacion' | 'tipoCodigo' | 'estadoAnterior' | 'plagas'> & {
  areaId: string
  sourceAreaId: string
  areaWithoutAccess: boolean
  revision: TechnicianDeviceReview | null
}

export async function createTechnicianDevice(
  client: PoolClient,
  userId: string,
  serviceId: string,
  phoneId: string,
  lockToken: string,
  areaId: string,
  permanentDeviceId: string,
  serviceDeviceId: string,
  input: TechnicianDeviceCreationInput,
): Promise<TechnicianDeviceCreationResult> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.tipo_servicio !== 'PRINCIPAL' || service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'Los dispositivos solo se crean durante un servicio Principal En proceso.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, phoneId, lockToken)
  const ubicacion = input.ubicacion.trim()
  const tipoCodigo = input.tipoCodigo.trim()
  if (ubicacion.length > 500) throw new ApiError(422, 'La ubicación no puede superar 500 caracteres.', 'VALIDATION')
  if (!tipoCodigo || tipoCodigo.length > 160) throw new ApiError(422, 'Selecciona un tipo de dispositivo válido.', 'VALIDATION')
  const context = (await client.query<{
    source_area_id: string
    site_id: string
    area_without_access: boolean
    type_name: string
    classification: 'RASTREROS' | 'VOLADORES'
    pests: TechnicianPestSnapshot[]
  }>(`select sa.area_id as source_area_id,s.sede_id as site_id,sa.sin_acceso as area_without_access,
    st.tipo_dispositivo_nombre_snapshot as type_name,st.clasificacion_snapshot as classification,
    st.plagas_snapshot_json as pests
    from public.servicio_areas sa join public.servicios s on s.id=sa.servicio_id
    join public.servicio_tipos_dispositivo st on st.servicio_id=s.id and st.tipo_dispositivo_codigo_snapshot=$3
    where sa.id=$2 and sa.servicio_id=$1 for update of sa`, [serviceId, areaId, tipoCodigo])).rows[0]
  if (!context) throw new ApiError(422, 'El Área o el tipo de dispositivo no pertenece al paquete congelado del servicio.', 'DEVICE_TYPE_INVALID')
  if (context.area_without_access) throw new ApiError(409, 'Habilita el acceso al Área antes de agregar un dispositivo.', 'AREA_WITHOUT_ACCESS')
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))', [`technician-device-number:${context.site_id}`])
  let numero = input.numero
  if (numero === undefined) {
    const next = await client.query<{ consecutive: string }>(`select
      (coalesce(max(substring(upper(btrim(numero)) from '^(?:D-)?([0-9]+)$')::numeric), 0) + 1)::text as consecutive
      from public.dispositivos where sede_id=$1`, [context.site_id])
    numero = next.rows[0]!.consecutive
  } else if ((await client.query('select 1 from public.dispositivos where sede_id=$1 and lower(btrim(numero))=lower(btrim($2)) limit 1',
    [context.site_id, numero])).rowCount) {
    throw new ApiError(409, 'Ya existe un dispositivo con ese número en la Sede.', 'DEVICE_NUMBER_CONFLICT')
  }
  await client.query(`insert into public.dispositivos(id,sede_id,area_id,numero,tipo_dispositivo_codigo,ubicacion,estado_actual)
    values($1,$2,$3,$4,$5,$6,'ACTIVO')`, [permanentDeviceId, context.site_id, context.source_area_id, numero, tipoCodigo, ubicacion])
  await client.query(`insert into public.servicio_dispositivos(id,servicio_id,servicio_area_id,dispositivo_id,numero_snapshot,
    ubicacion_snapshot,tipo_dispositivo_codigo_snapshot,tipo_dispositivo_nombre_snapshot,clasificacion_snapshot,
    plagas_snapshot_json,estado_anterior_snapshot,creado_durante_servicio)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,'ACTIVO',true)`,
  [serviceDeviceId, serviceId, areaId, permanentDeviceId, numero, ubicacion, tipoCodigo, context.type_name,
    context.classification, JSON.stringify(context.pests)])
  const device: TechnicianDevice = {
    id: serviceDeviceId,
    dispositivoId: permanentDeviceId,
    numero,
    ubicacion,
    tipoCodigo,
    tipoNombre: context.type_name,
    clasificacion: context.classification,
    plagas: context.pests,
    estadoAnterior: 'ACTIVO',
    creadoDuranteServicio: true,
    revisado: false,
    revision: null,
  }
  await audit(client, userId, 'SERVICIO_DISPOSITIVO_CREADO', serviceId, {
    areaId,
    permanentDeviceId,
    serviceDeviceId,
    numero,
    tipoCodigo,
  })
  return { device }
}

type TechnicianFindingContext = {
  sourceAreaId: string
  siteId: string
  finding: TechnicianFinding
}

async function getFinding(client: PoolClient, findingId: string, serviceId: string | null = null): Promise<TechnicianFinding | null> {
  const row = (await client.query<{ record: TechnicianFinding }>(`select jsonb_build_object(
    'id',h.id,'servicioAperturaId',h.servicio_apertura_id,'fechaApertura',h.fecha_apertura,
    'descripcion',h.descripcion,'recomendacionAccion',h.recomendacion_accion,
    'criterioId',h.criterio_id,'criterioNombre',h.criterio_nombre_snapshot,'evaluacionAperturaId',h.evaluacion_apertura_id,
    'evidenciasAperturaStoragePaths',coalesce(h.evidencias_apertura_storage_paths,'[]'::jsonb),
    'estado',h.estado,
    'resultadoSeguimiento',(select seg.resultado from public.hallazgo_seguimientos seg
      where seg.hallazgo_id=h.id and seg.servicio_id=$2::uuid),
    'estadoAnteriorSeguimiento',(select seg.estado_anterior from public.hallazgo_seguimientos seg
      where seg.hallazgo_id=h.id and seg.servicio_id=$2::uuid),
    'observacionSeguimiento',(select seg.observacion from public.hallazgo_seguimientos seg
      where seg.hallazgo_id=h.id and seg.servicio_id=$2::uuid),
    'evidenciasSeguimientoStoragePaths',(select seg.evidencias_storage_paths from public.hallazgo_seguimientos seg
      where seg.hallazgo_id=h.id and seg.servicio_id=$2::uuid),
    'historialSeguimientos',(select coalesce(jsonb_agg(jsonb_build_object(
      'id',seg.id,'servicioId',visit.id,'solicitud',visit.solicitud,'fecha',seg.registrado_at,
      'resultado',seg.resultado,'observacion',seg.observacion,
      'evidenciasStoragePaths',seg.evidencias_storage_paths) order by seg.registrado_at desc),'[]'::jsonb)
      from public.hallazgo_seguimientos seg join public.servicios visit on visit.id=seg.servicio_id
      where seg.hallazgo_id=h.id),
    'responsableNombre',h.responsable_nombre,'responsableCorreo',h.responsable_correo,
    'servicioCierreId',h.servicio_cierre_id,'fechaCierre',h.fecha_cierre,
    'evidenciasCierreStoragePaths',coalesce(h.evidencias_cierre_storage_paths,'[]'::jsonb),
    'observacionCierre',h.observacion_cierre,'version',h.version
  ) as record from public.hallazgos h where h.id=$1`, [findingId, serviceId])).rows[0]
  return row?.record ?? null
}

async function editableFindingArea(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  areaId: string,
): Promise<{ sourceAreaId: string; siteId: string }> {
  const area = await authorizeTechnicianAreaChange(client, userId, serviceId, deviceId, lockToken, areaId, true)
  if (area.sinAcceso) throw new ApiError(409, 'Habilita el acceso al Área antes de registrar Hallazgos.', 'AREA_WITHOUT_ACCESS')
  const context = (await client.query<{ sourceAreaId: string; siteId: string }>(`select sa.area_id as "sourceAreaId",s.sede_id as "siteId"
    from public.servicio_areas sa join public.servicios s on s.id=sa.servicio_id
    where sa.id=$2 and sa.servicio_id=$1`, [serviceId, areaId])).rows[0]
  if (!context) throw new ApiError(404, 'El Área no pertenece a este servicio.', 'AREA_NOT_FOUND')
  return context
}

export async function authorizeTechnicianFindingChange(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  areaId: string,
  findingId: string,
): Promise<TechnicianFindingContext> {
  const context = await editableFindingArea(client, userId, serviceId, deviceId, lockToken, areaId)
  const finding = await getFinding(client, findingId)
  if (!finding || !(await client.query(`select 1 from public.hallazgos h where h.id=$1 and h.sede_id=$2 and h.area_id=$3
    and (h.servicio_apertura_id=$4 or exists(select 1 from public.servicios opening_service,public.servicios current_service
      where opening_service.id=h.servicio_apertura_id and current_service.id=$4
      and opening_service.inicio_programado<current_service.inicio_programado)) limit 1`,
  [findingId, context.siteId, context.sourceAreaId, serviceId])).rowCount) {
    throw new ApiError(404, 'El Hallazgo no pertenece a esta Área o no está disponible para seguimiento.', 'FINDING_NOT_FOUND')
  }
  return { ...context, finding }
}

export async function createTechnicianFinding(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  areaId: string,
  findingId: string,
  input: TechnicianFindingCreateInput,
  evidenceStoragePaths: string[],
): Promise<TechnicianFindingResult> {
  const context = await editableFindingArea(client, userId, serviceId, deviceId, lockToken, areaId)
  const criterion = await findingCriterion(client, serviceId, areaId, input.criterionId, evidenceStoragePaths)
  const descripcion = input.descripcion.trim(), recomendacion = input.recomendacionAccion.trim()
  if (!descripcion || descripcion.length > 2_000 || !recomendacion || recomendacion.length > 2_000) {
    throw new ApiError(422, 'Completa la descripción y la acción recomendada del Hallazgo.', 'VALIDATION')
  }
  // La responsabilidad la determina el contacto de la Sede, nunca un valor enviado por el Técnico.
  const contact = (await client.query<{ nombre: string; correo: string | null }>(
    `select contacto_principal_nombre as nombre, contacto_principal_correo as correo
      from public.sedes where id=$1`, [context.siteId]
  )).rows[0]
  const responsableNombre = contact?.nombre.trim() ?? ''
  const responsableCorreo = contact?.correo?.trim().toLowerCase() || null
  if (!responsableNombre || responsableNombre.length > 200 || (responsableCorreo &&
    (responsableCorreo.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(responsableCorreo)))) {
    throw new ApiError(409, 'Configura el contacto principal de la Sede antes de registrar Hallazgos.', 'SITE_CONTACT_INVALID')
  }
  if (evidenceStoragePaths.length > 10 || new Set(evidenceStoragePaths).size !== evidenceStoragePaths.length) {
    throw new ApiError(422, 'Las evidencias del Hallazgo no son válidas.', 'VALIDATION')
  }
  await client.query(`insert into public.hallazgos(id,sede_id,area_id,servicio_apertura_id,fecha_apertura,descripcion,
    recomendacion_accion,evidencias_apertura_storage_paths,estado,responsable_nombre,responsable_correo,
    criterio_id,criterio_nombre_snapshot,evaluacion_apertura_id)
    values($1,$2,$3,$4,now(),$5,$6,$7::jsonb,'ABIERTO',$8,$9,$10,$11,$12)`,
  [findingId, context.siteId, context.sourceAreaId, serviceId, descripcion, recomendacion,
    JSON.stringify(evidenceStoragePaths), responsableNombre, responsableCorreo,
    criterion?.criterioId ?? null, criterion?.nombre ?? null, criterion?.id ?? null])
  const finding = await getFinding(client, findingId)
  if (!finding) throw new ApiError(500, 'No fue posible recuperar el Hallazgo creado.', 'UNEXPECTED')
  await audit(client, userId, 'SERVICIO_HALLAZGO_CREADO', serviceId, { areaId, findingId, evidenceCount: evidenceStoragePaths.length })
  return { finding }
}

export async function saveTechnicianFindingStatus(
  client: PoolClient, userId: string, serviceId: string, deviceId: string,
  lockToken: string, areaId: string, findingId: string, expectedVersion: number,
  input: TechnicianFindingStatusInput, evidenceStoragePaths: string[],
): Promise<TechnicianFindingResult> {
  await authorizeTechnicianFindingChange(client, userId, serviceId, deviceId, lockToken, areaId, findingId)
  await client.query('select id from public.hallazgos where id=$1 for update', [findingId])
  const current = await getFinding(client, findingId, serviceId)
  if (!current) throw new ApiError(404, 'El Hallazgo no está disponible.', 'FINDING_NOT_FOUND')
  const criterion = await findingCriterion(client, serviceId, areaId, input.criterionId, evidenceStoragePaths)
  if (criterion && current.criterioId && criterion.criterioId !== current.criterioId) {
    throw new ApiError(422, 'Selecciona el criterio relacionado con este Hallazgo.', 'VALIDATION')
  }
  if (current.version !== expectedVersion) {
    throw new ApiError(409, 'El Hallazgo cambió. Revisa la versión sincronizada antes de continuar.', 'VERSION_CONFLICT', { remote: current })
  }
  if (current.servicioAperturaId === serviceId) {
    throw new ApiError(409, 'Un Hallazgo se evalúa desde un servicio posterior.', 'FINDING_SAME_SERVICE')
  }
  if (current.estado === 'CERRADO' && current.servicioCierreId !== serviceId) {
    throw new ApiError(409, 'Un Hallazgo cerrado en otra visita no puede editarse.', 'FINDING_CLOSED', { remote: current })
  }
  if (input.observacionCierre.length > 2_000 || evidenceStoragePaths.length > 10 ||
      new Set(evidenceStoragePaths).size !== evidenceStoragePaths.length) {
    throw new ApiError(422, 'La evaluación del Hallazgo no es válida.', 'VALIDATION')
  }
  const previous = (await client.query<{
    estado_anterior: 'ABIERTO' | 'EN_PROCESO'
    evidencias_storage_paths: string[]
  }>(`select estado_anterior,evidencias_storage_paths
      from public.hallazgo_seguimientos where hallazgo_id=$1 and servicio_id=$2 for update`,
  [findingId, serviceId])).rows[0]
  const originalState = previous?.estado_anterior ?? current.estado
  if (originalState !== 'ABIERTO' && originalState !== 'EN_PROCESO') {
    throw new ApiError(409, 'No se puede modificar la evaluación histórica.', 'FINDING_CLOSED')
  }
  const merged = [...new Set([...(previous?.evidencias_storage_paths ?? []), ...evidenceStoragePaths])]
  if (merged.length > 10 || (input.estado === 'CERRADO' && !merged.length && !input.confirmResolved)) {
    throw new ApiError(422, input.estado === 'CERRADO'
      ? 'Adjunta una fotografía para cerrar el Hallazgo.' : 'Puedes agregar hasta diez fotos por revisión.', 'VALIDATION')
  }
  const nextState = input.estado === 'SIN_CAMBIOS' ? originalState
    : input.estado === 'EN_PROCESO' ? 'EN_PROCESO' : 'CERRADO'
  await client.query(`update public.hallazgos set estado=$2,
      servicio_cierre_id=case when $2='CERRADO' then $3::uuid else null end,
      fecha_cierre=case when $2='CERRADO' then now() else null end,
      evidencias_cierre_storage_paths=case when $2='CERRADO' then $4::jsonb else null end,
      observacion_cierre=case when $2='CERRADO' then nullif($5,'') else null end,
      cierre_confirmado=($2='CERRADO' and $6::boolean)
      where id=$1`,
    [findingId, nextState, serviceId, JSON.stringify(merged), input.observacionCierre.trim(), input.confirmResolved === true])
  await client.query(`insert into public.hallazgo_seguimientos
      (hallazgo_id,servicio_id,resultado,estado_anterior,tecnico_id,observacion,evidencias_storage_paths)
      values($1,$2,$3,$4,$5,nullif($6,''),$7::jsonb)
      on conflict(hallazgo_id,servicio_id) do update set
        resultado=excluded.resultado,tecnico_id=excluded.tecnico_id,
        observacion=excluded.observacion,evidencias_storage_paths=excluded.evidencias_storage_paths,
        registrado_at=now()`,
    [findingId,serviceId,input.estado,originalState,userId,input.observacionCierre.trim(),JSON.stringify(merged)])
  const finding = await getFinding(client, findingId, serviceId)
  if (!finding) throw new ApiError(500, 'No fue posible recuperar la evaluación guardada.', 'UNEXPECTED')
  await audit(client, userId, 'SERVICIO_HALLAZGO_EVALUADO', serviceId, {
    areaId, findingId, previousOutcome: current.resultadoSeguimiento ?? null,
    outcome: input.estado, evidenceCount: merged.length, previousState: current.estado, confirmResolved: input.confirmResolved === true,
  })
  return { finding }
}

export async function authorizeTechnicianDeviceChange(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  serviceDeviceId: string,
  lockReview = false,
): Promise<TechnicianDeviceReviewContext> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.tipo_servicio !== 'PRINCIPAL' || service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'Los dispositivos solo se revisan durante un servicio Principal En proceso.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, deviceId, lockToken)
  if (lockReview) await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))', [`technician-device-review:${serviceDeviceId}`])
  const context = (await client.query<TechnicianDeviceReviewContext>(`select sd.id,sd.dispositivo_id as "dispositivoId",
    sd.numero_snapshot as numero,sd.ubicacion_snapshot as ubicacion,sd.tipo_dispositivo_codigo_snapshot as "tipoCodigo",
    sd.estado_anterior_snapshot as "estadoAnterior",sd.plagas_snapshot_json as plagas,sa.id as "areaId",sa.area_id as "sourceAreaId",
    sa.sin_acceso as "areaWithoutAccess",case when r.id is null then null else jsonb_build_object(
      'id',r.id,'estadoObservado',r.estado_observado,'capturas',r.capturas_json,
      'consumo',case when r.consumo is null then '' when jsonb_typeof(r.consumo)='string' then r.consumo #>> '{}' else r.consumo::text end,
      'productoQuimico',coalesce(r.producto_quimico,''),'antidoto',coalesce(r.antidoto,''),
      'observaciones',coalesce(r.observaciones,''),'fotoStoragePath',r.foto_storage_path,'version',r.version::integer
    ) end as revision
    from public.servicio_dispositivos sd
    join public.servicio_areas sa on sa.id=sd.servicio_area_id
    left join public.revisiones_dispositivos r on r.servicio_dispositivo_id=sd.id
    where sd.id=$2 and sd.servicio_id=$1`, [serviceId, serviceDeviceId])).rows[0]
  if (!context) throw new ApiError(404, 'El dispositivo no pertenece a este servicio.', 'DEVICE_NOT_FOUND')
  if (context.areaWithoutAccess) throw new ApiError(409, 'El Área está registrada sin acceso. Habilita el ingreso antes de revisar sus dispositivos.', 'AREA_WITHOUT_ACCESS')
  return context
}

export async function saveTechnicianDeviceReview(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  serviceDeviceId: string,
  reviewId: string,
  expectedVersion: number,
  input: TechnicianDeviceReviewInput,
  photoStoragePath: string | null,
): Promise<TechnicianDeviceReviewResult & { replacedPhotoPath: string | null }> {
  const context = await authorizeTechnicianDeviceChange(client, userId, serviceId, deviceId, lockToken, serviceDeviceId, true)
  const currentVersion = context.revision?.version ?? 0
  if (currentVersion !== expectedVersion) {
    throw new ApiError(409, 'La revisión del dispositivo cambió. Conservamos tus datos para que decidas cómo continuar.', 'VERSION_CONFLICT', { remote: context.revision })
  }
  if (context.revision && context.revision.id !== reviewId) throw new ApiError(409, 'La revisión del dispositivo cambió.', 'VERSION_CONFLICT', { remote: context.revision })
  if (!['ACTIVO', 'DANADO', 'FUERA_DE_USO'].includes(input.estadoObservado)) throw new ApiError(422, 'Selecciona un estado válido para el dispositivo.', 'VALIDATION')
  if (!Array.isArray(input.capturas) || input.capturas.length > 200) throw new ApiError(422, 'Las capturas registradas no son válidas.', 'VALIDATION')
  const pestNames = new Map(context.plagas.map(pest => [pest.codigo, pest.nombre]))
  const seen = new Set<string>()
  const captures: TechnicianDeviceCapture[] = input.capturas.map(capture => {
    const name = pestNames.get(capture.plagaCodigo)
    if (!name || seen.has(capture.plagaCodigo) || !Number.isSafeInteger(capture.cantidad) || capture.cantidad < 1 || capture.cantidad > 1_000_000) {
      throw new ApiError(422, 'Las capturas registradas no son válidas.', 'VALIDATION')
    }
    seen.add(capture.plagaCodigo)
    return { plagaCodigo: capture.plagaCodigo, plagaNombreSnapshot: name, cantidad: capture.cantidad }
  })
  const consumo = input.consumo.trim()
  const productoQuimico = input.productoQuimico.trim()
  const antidoto = input.antidoto.trim()
  const observaciones = input.observaciones.trim()
  if (consumo.length > 500 || productoQuimico.length > 500 || antidoto.length > 500 || observaciones.length > 2_000) {
    throw new ApiError(422, 'La información de la revisión supera el tamaño permitido.', 'VALIDATION')
  }
  if (technicianDevicePhotoRequired(context.estadoAnterior, input.estadoObservado) && !photoStoragePath) {
    throw new ApiError(422, 'Adjunta una fotografía del cambio de estado del dispositivo.', 'VALIDATION')
  }
  const values = [
    serviceId, serviceDeviceId, context.dispositivoId, context.sourceAreaId, context.numero, context.ubicacion, context.tipoCodigo,
    input.estadoObservado, JSON.stringify(captures), consumo || null, productoQuimico || null, antidoto || null,
    observaciones || null, photoStoragePath,
  ]
  // The UPDATE requires its own contiguous parameter list. Reusing the INSERT's 15
  // values leaves $1 and $3-$7 untyped and PostgreSQL rejects it with SQLSTATE 42P18.
  const updateValues = [
    serviceDeviceId, input.estadoObservado, JSON.stringify(captures), consumo || null,
    productoQuimico || null, antidoto || null, observaciones || null, photoStoragePath, context.revision?.id,
  ]
  const returning = `returning id,estado_observado as "estadoObservado",capturas_json as capturas,
    case when consumo is null then '' when jsonb_typeof(consumo)='string' then consumo #>> '{}' else consumo::text end as consumo,
    coalesce(producto_quimico,'') as "productoQuimico",coalesce(antidoto,'') as antidoto,
    coalesce(observaciones,'') as observaciones,foto_storage_path as "fotoStoragePath",version::integer`
  const query = context.revision
    ? `update public.revisiones_dispositivos set estado_observado=$2,capturas_json=$3::jsonb,
        consumo=case when $4::text is null then null else to_jsonb($4::text) end,producto_quimico=$5,antidoto=$6,
        observaciones=$7,foto_storage_path=$8 where id=$9 and servicio_dispositivo_id=$1
      ${returning}`
    : `insert into public.revisiones_dispositivos(id,servicio_id,servicio_dispositivo_id,dispositivo_id,area_id,
        numero_snapshot,ubicacion_snapshot,tipo_dispositivo_codigo,estado_observado,capturas_json,consumo,
        producto_quimico,antidoto,observaciones,foto_storage_path)
      values($15,$1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,case when $10::text is null then null else to_jsonb($10::text) end,$11,$12,$13,$14)
      ${returning}`
  const review = (await client.query<TechnicianDeviceReview>(query,
    context.revision ? updateValues : [...values, reviewId])).rows[0]!
  await client.query('update public.dispositivos set estado_actual=$2 where id=$1 and estado_actual<>$2', [context.dispositivoId, input.estadoObservado])
  await audit(client, userId, 'SERVICIO_DISPOSITIVO_REVISADO', serviceId, {
    serviceDeviceId,
    deviceId: context.dispositivoId,
    previousState: context.estadoAnterior,
    observedState: input.estadoObservado,
    captures: captures.length,
    hasPhoto: Boolean(photoStoragePath),
  })
  return {
    review,
    replacedPhotoPath: context.revision?.fotoStoragePath && context.revision.fotoStoragePath !== review.fotoStoragePath
      ? context.revision.fotoStoragePath
      : null,
  }
}

async function lockSnapshotSources(client: PoolClient, serviceId: string): Promise<{ areaIds: string[]; criterionIds: string[]; deviceIds: string[] }> {
  const areaIds = (await client.query<{ id: string }>(`select a.id from public.servicios s join public.areas a on a.sede_id=s.sede_id
    where s.id=$1 and a.activo order by a.id for share of a`, [serviceId])).rows.map(row => row.id)
  const criterionIds = (await client.query<{ id: string }>('select id from public.criterios_mip where activo order by id for share', [])).rows.map(row => row.id)
  const deviceIds = areaIds.length ? (await client.query<{ id: string }>(`select id from public.dispositivos
    where area_id=any($1::uuid[]) and activo order by id for share`, [areaIds])).rows.map(row => row.id) : []
  const invalidDevice = deviceIds.length ? (await client.query<{ numero: string }>(`select d.numero from public.dispositivos d
    left join public.trampas t on t.clave=d.tipo_dispositivo_codigo
    where d.id=any($1::uuid[]) and t.id is null order by lower(btrim(d.numero)),d.id limit 1`, [deviceIds])).rows[0] : undefined
  if (invalidDevice) throw new ApiError(422, `El dispositivo ${invalidDevice.numero} no tiene un tipo vigente en el catálogo MIP.`, 'DEVICE_TYPE_INVALID')
  if (deviceIds.length) {
    await client.query(`select t.id from public.dispositivos d join public.trampas t on t.clave=d.tipo_dispositivo_codigo
      where d.id=any($1::uuid[]) order by t.id for share of t`, [deviceIds])
    await client.query(`select c.id from public.dispositivos d join public.trampas t on t.clave=d.tipo_dispositivo_codigo
      join public.configuracion c on c.categoria='PLAGA' and c.activo and c.clasificacion_mip=t.clasificacion
      where d.id=any($1::uuid[]) order by c.id for share of c`, [deviceIds])
  }
  await client.query(`select p.id from public.productos_aplicados pa join public.productos p on p.id=pa.producto_id
    where pa.servicio_id=$1 order by p.id for share of pa,p`, [serviceId])
  await client.query(`select c.id from public.productos_aplicados pa
    join public.producto_metodos pm on pm.producto_id=pa.producto_id
    join public.configuracion c on c.id=pm.metodo_id and c.categoria='METODO_APLICACION' and c.activo
    where pa.servicio_id=$1 order by c.id for share of pm,c`, [serviceId])
  return { areaIds, criterionIds, deviceIds }
}

export async function startTechnicianService(client: PoolClient, userId: string, serviceId: string, expectedVersion: number, deviceId: string): Promise<TechnicianExecutionSession> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  // Serialize service start with changes to se.maneja_vehiculos on the parent site.
  // The admin update locks the same site row before checking running visits.
  await client.query(`select se.id from public.servicios s join public.sedes se on se.id=s.sede_id
    where s.id=$1 for share of se`, [serviceId])
  assertVersion(Number(service.version), expectedVersion)
  if (service.estado !== 'PROGRAMADO') throw new ApiError(409, 'El servicio ya no está Programado.', 'SERVICE_NOT_PROGRAMMED')
  if (!service.eligible) throw new ApiError(409, 'Puedes iniciar el servicio desde una hora antes de la programación.', 'SERVICE_TOO_EARLY')
  const incomplete = (await client.query<{ count: number }>(`select count(*)::integer as count from public.productos_aplicados
    where servicio_id=$1 and (nullif(btrim(lote),'') is null or fecha_vencimiento is null)`, [serviceId])).rows[0]?.count ?? 0
  if (incomplete) throw new ApiError(422, 'El Administrador debe completar lote y vencimiento de cada producto antes de iniciar.', 'PRODUCTS_INCOMPLETE')
  const mipVisit = service.tipo_servicio === 'PRINCIPAL'
  const sources = mipVisit ? await lockSnapshotSources(client, serviceId) : { areaIds: [], criterionIds: [], deviceIds: [] }
  const missingCatalog = (await client.query<{ nombre: string }>(`select p.nombre from public.productos_aplicados pa
    join public.productos p on p.id=pa.producto_id where pa.servicio_id=$1 and (
      nullif(btrim(p.dosis_aplicacion),'') is null or not exists (
        select 1 from public.producto_metodos pm join public.configuracion c on c.id=pm.metodo_id
        where pm.producto_id=p.id and c.categoria='METODO_APLICACION' and c.activo
          and nullif(btrim(coalesce(c.nombre,'')),'') is not null))
    order by p.nombre limit 1`, [serviceId])).rows[0]
  if (missingCatalog) throw new ApiError(422, `El producto ${missingCatalog.nombre} necesita dosis y método configurados en el catálogo MIP.`, 'PRODUCT_CATALOG_INCOMPLETE')
  const executionLock = await acquireLock(client, userId, serviceId, deviceId)
  if (mipVisit) {
  await client.query(`insert into public.servicio_areas(servicio_id,area_id,nombre_snapshot,es_externa_snapshot,posicion_inicial,posicion_recorrido)
    select $1,a.id,a.nombre,a.es_externa,(row_number() over(order by lower(btrim(a.nombre)),a.id)-1)::integer,
      (row_number() over(order by lower(btrim(a.nombre)),a.id)-1)::integer
    from public.servicios s join public.areas a on a.sede_id=s.sede_id where s.id=$1 and a.id=any($2::uuid[])
    order by lower(btrim(a.nombre)),a.id`, [serviceId, sources.areaIds])
  await client.query(`insert into public.evaluaciones_mip_area(servicio_id,servicio_area_id,area_id,criterio_id,criterio_nombre_snapshot,solo_area_externa_snapshot)
    select $1,sa.id,sa.area_id,c.id,c.nombre,c.solo_area_externa from public.servicio_areas sa
    cross join public.criterios_mip c where sa.servicio_id=$1 and c.id=any($2::uuid[]) and (not c.solo_area_externa or sa.es_externa_snapshot)
    order by sa.posicion_inicial,lower(btrim(c.nombre)),c.id`, [serviceId, sources.criterionIds])
  await client.query(`insert into public.servicio_tipos_dispositivo(servicio_id,tipo_dispositivo_codigo_snapshot,
    tipo_dispositivo_nombre_snapshot,clasificacion_snapshot,plagas_snapshot_json)
    select $1,t.clave,t.nombre,t.clasificacion,
      coalesce((select jsonb_agg(jsonb_build_object('codigo',c.clave,'nombre',c.nombre)
        order by lower(btrim(c.nombre)),c.clave) from public.configuracion c
        where c.categoria='PLAGA' and c.activo and c.clasificacion_mip=t.clasificacion),'[]'::jsonb)
    from public.trampas t where t.activo order by lower(btrim(t.nombre)),t.clave`, [serviceId])
  await client.query(`insert into public.servicio_dispositivos(servicio_id,servicio_area_id,dispositivo_id,numero_snapshot,ubicacion_snapshot,
    tipo_dispositivo_codigo_snapshot,tipo_dispositivo_nombre_snapshot,clasificacion_snapshot,plagas_snapshot_json,estado_anterior_snapshot)
    select $1,sa.id,d.id,d.numero,d.ubicacion,d.tipo_dispositivo_codigo,t.nombre,t.clasificacion,
      coalesce((select jsonb_agg(jsonb_build_object('codigo',c.clave,'nombre',c.nombre)
        order by lower(btrim(c.nombre)),c.clave) from public.configuracion c
        where c.categoria='PLAGA' and c.activo and c.clasificacion_mip=t.clasificacion),'[]'::jsonb),d.estado_actual
    from public.servicio_areas sa join public.dispositivos d on d.area_id=sa.area_id
    join public.trampas t on t.clave=d.tipo_dispositivo_codigo
    where sa.servicio_id=$1 and d.id=any($2::uuid[]) order by sa.posicion_inicial,lower(btrim(d.numero)),d.id`, [serviceId, sources.deviceIds])
  }
  await client.query(`update public.productos_aplicados pa set aplicado=true,producto_nombre_snapshot=p.nombre,
    principio_activo_snapshot=p.principio_activo_composicion,registro_sanitario_snapshot=p.registro_sanitario,
    dosis_referencia_snapshot=p.dosis_aplicacion,dosis=to_jsonb(p.dosis_aplicacion),
    metodo_aplicacion_codigo=null,metodo_aplicacion_nombre_snapshot=(
      select string_agg(c.nombre,', ' order by coalesce(c.orden,2147483647),c.nombre,c.id)
      from public.producto_metodos pm join public.configuracion c on c.id=pm.metodo_id
      where pm.producto_id=p.id and c.categoria='METODO_APLICACION' and c.activo)
    from public.productos p
    where pa.servicio_id=$1 and p.id=pa.producto_id`, [serviceId])
  await client.query("update public.servicios set estado='EN_PROCESO',inicio_real=now() where id=$1", [serviceId])
  await audit(client, userId, 'SERVICIO_INICIADO', serviceId, { deviceId, productosSoloLectura: true, snapshotsCongelados: mipVisit })
  return { package: await getTechnicianPackage(client, userId, serviceId), lock: executionLock }
}

export async function claimTechnicianService(client: PoolClient, userId: string, serviceId: string, deviceId: string): Promise<TechnicianExecutionSession> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.estado !== 'EN_PROCESO') throw new ApiError(409, 'Solo se recupera un servicio En proceso.', 'SERVICE_NOT_IN_PROGRESS')
  const executionLock = await acquireLock(client, userId, serviceId, deviceId)
  return { package: await getTechnicianPackage(client, userId, serviceId), lock: executionLock }
}

/** Vehicle operations live inside the service's existing authorization, lock and idempotency model. */
async function vehicleServiceSite(
  client: PoolClient, userId: string, serviceId: string, deviceId: string, lockToken: string,
): Promise<string> {
  await authorizeTechnicianServiceChange(client, userId, serviceId, deviceId, lockToken)
  const site = (await client.query<{ siteId: string; enabled: boolean }>(`select s.sede_id as "siteId",
    (s.tipo_servicio='PRINCIPAL' and se.tipo_sede='NEGOCIO' and se.maneja_vehiculos) as enabled
    from public.servicios s join public.sedes se on se.id=s.sede_id where s.id=$1`, [serviceId])).rows[0]
  if (!site?.enabled) throw new ApiError(422, 'Este servicio no requiere atención de vehículos.', 'VEHICLES_NOT_ENABLED')
  return site.siteId
}

export async function createTechnicianVehicle(
  client: PoolClient, userId: string, serviceId: string, deviceId: string, lockToken: string,
  vehicleId: string, plate: string,
): Promise<{ vehicle: { id: string; placa: string; activo: boolean }; created: boolean }> {
  const siteId = await vehicleServiceSite(client, userId, serviceId, deviceId, lockToken)
  let rows = (await client.query<{ id: string; placa: string; activo: boolean }>(`
    insert into public.vehiculos(id,sede_id,placa) values($1,$2,$3)
    on conflict do nothing returning id,placa,activo`, [vehicleId, siteId, plate])).rows
  const created = rows.length > 0
  if (!created) {
    rows = (await client.query<{ id: string; placa: string; activo: boolean }>(`
      select id,placa,activo from public.vehiculos where sede_id=$1 and lower(btrim(placa))=lower(btrim($2))
      limit 1`, [siteId, plate])).rows
  }
  const vehicle = rows[0]
  if (!vehicle) throw new ApiError(409, 'No se pudo registrar esta placa. Intenta nuevamente.', 'VEHICLE_CONFLICT')
  if (!vehicle.activo) throw new ApiError(409, 'Esta placa está inactiva. Solicita al administrador reactivarla.', 'VEHICLE_INACTIVE')
  if (created) await audit(client, userId, 'VEHICULO_CREADO_POR_TECNICO', vehicle.id, { siteId, serviceId }, 'Vehiculos')
  return { vehicle, created }
}

export async function saveTechnicianVehicles(
  client: PoolClient, userId: string, serviceId: string, deviceId: string, lockToken: string,
  ids: string[],
): Promise<{ attendedVehicleIds: string[] }> {
  const siteId = await vehicleServiceSite(client, userId, serviceId, deviceId, lockToken)
  const valid = (await client.query<{ id: string }>(`
    select v.id from public.vehiculos v join public.servicios s on s.id=$2
    where v.sede_id=$1 and v.id=any($3::uuid[])
      and (v.activo or coalesce(s.vehiculos_atendidos_ids_json,'[]'::jsonb) ? v.id::text)`,
    [siteId, serviceId, ids])).rows
  if (valid.length !== ids.length) throw new ApiError(422, 'Actualiza las placas: una ya no está disponible en la sede.', 'VEHICLES_INVALID')
  await client.query('update public.servicios set vehiculos_atendidos_ids_json=$2::jsonb where id=$1',
    [serviceId, JSON.stringify(ids)])
  await audit(client, userId, 'SERVICIO_VEHICULOS_CONFIRMADOS', serviceId, { cantidad: ids.length })
  return { attendedVehicleIds: ids }
}

export async function finalizeTechnicianService(
  client: PoolClient,
  userId: string,
  serviceId: string,
  deviceId: string,
  lockToken: string,
  technicianStoragePath: string,
  clientStoragePath: string,
  clientName: string,
  closureNotes: string[] = [],
): Promise<{ package: TechnicianServicePackage }> {
  const service = await assignedServiceState(client, userId, serviceId, true)
  if (service.estado !== 'EN_PROCESO') {
    throw new ApiError(409, 'Solo se finaliza un servicio En proceso.', 'SERVICE_NOT_IN_PROGRESS')
  }
  await assertExecutionLock(client, userId, serviceId, deviceId, lockToken)
  const incomplete = (await client.query<{ count: number }>(`select count(*)::integer as count
    from public.servicio_areas sa where sa.servicio_id=$1 and not (
      (sa.sin_acceso and nullif(btrim(sa.sin_acceso_descripcion),'') is not null and sa.sin_acceso_foto_storage_path is not null)
      or (not sa.sin_acceso
        and not exists(select 1 from public.evaluaciones_mip_area e where e.servicio_area_id=sa.id and e.evaluacion is null)
        and not exists(select 1 from public.servicio_dispositivos sd left join public.revisiones_dispositivos r
          on r.servicio_dispositivo_id=sd.id where sd.servicio_area_id=sa.id and not sd.creado_durante_servicio and (r.id is null
            or (r.estado_observado<>sd.estado_anterior_snapshot and r.estado_observado in ('DANADO','FUERA_DE_USO') and r.foto_storage_path is null))))
    )`, [serviceId])).rows[0]?.count ?? 0
  if (incomplete) throw new ApiError(422, 'Completa todas las Áreas y dispositivos antes de finalizar.', 'SERVICE_INCOMPLETE')
  const missingFollowups = (await client.query<{ count: number }>(`select count(*)::integer as count
    from public.servicio_areas sa
    join public.servicios current_service on current_service.id=sa.servicio_id
    join public.hallazgos h on h.sede_id=current_service.sede_id and h.area_id=sa.area_id
    join public.servicios opening_service on opening_service.id=h.servicio_apertura_id
    where sa.servicio_id=$1 and not sa.sin_acceso
      and opening_service.inicio_programado<current_service.inicio_programado
      and (h.estado in ('ABIERTO','EN_PROCESO') or h.servicio_cierre_id=$1)
      and not exists(select 1 from public.hallazgo_seguimientos seg
        where seg.hallazgo_id=h.id and seg.servicio_id=$1)`, [serviceId])).rows[0]?.count ?? 0
  if (missingFollowups) throw new ApiError(422, 'Evalúa los Hallazgos pendientes antes de finalizar.', 'SERVICE_FINDINGS_INCOMPLETE')
  const vehicleStatus = (await client.query<{ missing: boolean }>(`select
    (s.tipo_servicio='PRINCIPAL' and se.tipo_sede='NEGOCIO' and se.maneja_vehiculos
      and s.vehiculos_atendidos_ids_json is null) as missing
    from public.servicios s join public.sedes se on se.id=s.sede_id where s.id=$1`,
    [serviceId])).rows[0]
  if (vehicleStatus?.missing) throw new ApiError(422, 'Confirma los vehículos atendidos, incluso si fueron cero, antes de finalizar.', 'SERVICE_VEHICLES_INCOMPLETE')
  const normalizedClientName = clientName.trim()
  if (!normalizedClientName || normalizedClientName.length > 200) throw new ApiError(422, 'Indica el nombre de quien firma por el cliente.', 'VALIDATION')
  await client.query(`update public.servicios set estado='FINALIZADO',fin_real=now(),
    firma_tecnico_storage_path=$2,firma_tecnico_usuario_id=$3,
    firma_cliente_storage_path=$4,firma_cliente_nombre=$5,firma_cliente_at=now(),observaciones_cierre=$6::text[]
    where id=$1`, [serviceId, technicianStoragePath, userId, clientStoragePath, normalizedClientName, closureNotes])
  await client.query('delete from private.service_execution_locks where service_id=$1', [serviceId])
  await queueServiceCertificates(client, userId, serviceId)
  await audit(client, userId, 'SERVICIO_FINALIZADO', serviceId, { deviceId, clientSigner: normalizedClientName })
  return { package: await getTechnicianPackage(client, userId, serviceId) }
}

export async function releaseTechnicianServiceLock(client: PoolClient, adminId: string, serviceId: string, reason: string): Promise<{ serviceId: string; released: boolean }> {
  const service = (await client.query<{ estado: string }>('select estado from public.servicios where id=$1 for update', [serviceId])).rows[0]
  if (!service) throw new ApiError(404, 'El servicio no está disponible.', 'SERVICE_NOT_FOUND')
  const result = await client.query('delete from private.service_execution_locks where service_id=$1', [serviceId])
  await audit(client, adminId, 'SERVICIO_BLOQUEO_LIBERADO', serviceId, { reason, released: Boolean(result.rowCount) })
  return { serviceId, released: Boolean(result.rowCount) }
}
