import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration, pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro, type SceneClock } from './video-helpers'
import type { Page } from '@playwright/test'

const uuid = (n: number) => '10000000-0000-4000-8000-' + String(n).padStart(12, '0')
const ids = { client: uuid(1), site: uuid(2), template: uuid(3), area: uuid(4), newArea: uuid(5) }
const date = '2026-10-22T12:00:00.000Z'
const client = {
  id: ids.client, nombre: 'Restaurante Demo', tipoCliente: 'NEGOCIO', nit: '900000001',
  correos: [], activo: true, version: 1, vigenciaCertificadoMeses: 12, sedesCount: 1,
  residenciaDireccion: null, residenciaCelular: null, residenciaValorServicio: null,
}
const initialTemplate = {
  id: ids.template, nombre: 'Restaurante estándar', alcance: 'GLOBAL', clientId: null, clientName: null,
  activo: true, version: 1,
  areas: [{ nombre: 'Cocina', esExterna: false }, { nombre: 'Patio', esExterna: true }],
}
const initialSite = {
  id: ids.site, clientId: ids.client, nombre: 'Sede Centro Demo', direccion: 'Calle 1',
  correos: [], heredaCorreosCliente: true, contactoPrincipalNombre: 'Contacto de prueba',
  contactoPrincipalCorreo: null, contactoPrincipalCelular: '+573005550198', valorServicio: 100000,
  periodicidadMeses: 1, manejaRefuerzo: false, tipoSede: 'NEGOCIO', planoStoragePath: null,
  manejaVehiculos: false, generaCertificadoVehiculo: false, vigenciaCertificadoVehiculoMeses: null,
  duracionServicioMinutos: 120, activo: true, version: 1, areasCount: 1, proximoServicio: null,
}

async function setup(page: Page) {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
  const templates = [{ ...initialTemplate, areas: initialTemplate.areas.map(a => ({ ...a })) }]
  let site = { ...initialSite }
  let areas = [{ id: ids.area, siteId: ids.site, nombre: 'Cocina', esExterna: false, activo: true, version: 1, dispositivosCount: 0 }]
  let applyCount = 0
  let nextArea = 20
  let nextTemplate = 30
  let siteCreatePayload: Record<string, unknown> | null = null
  await page.route('**/get-session', route => route.fulfill({ json: {
    session: { id: 'session', userId: 'auth-1', token: 'e2e-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: date, updatedAt: date },
    user: { id: 'auth-1', name: 'Admin de prueba', email: 'admin@example.test', emailVerified: true, createdAt: date, updatedAt: date },
  } }))
  await page.route('https://api.example.test/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method()
    if (method === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    const send = (value: unknown, status = 200) => route.fulfill({ status, json: value })
    if (path === '/api/session') {
      await send({ id: uuid(9), nombreCompleto: 'Admin de prueba', correoGoogle: 'admin@example.test', esAdmin: true, esTecnico: false, rolActivo: 'ADMINISTRADOR', requiereSeleccionRol: false }); return
    }
    if (path === '/api/clients') { await send(url.searchParams.get('active') === 'false' ? [] : [client]); return }
    if (path === '/api/clients/' + ids.client) { await send(client); return }
    if (path === '/api/clients/' + ids.client + '/sites') {
      if (method === 'POST') {
        siteCreatePayload = request.postDataJSON()
        await send({ ...site, ...siteCreatePayload, id: uuid(7), areasCount: templates.find(t => t.id === siteCreatePayload?.areaTemplateId)?.areas.length ?? 0, version: 1 }, 201)
      } else await send([site])
      return
    }
    if (path === '/api/sites/' + ids.site) { await send(site); return }
    if (path === '/api/sites/' + ids.site + '/areas') {
      if (method === 'POST') {
        const next = { ...request.postDataJSON(), id: uuid(nextArea++), siteId: ids.site, version: 1, dispositivosCount: 0 }
        areas.push(next); site = { ...site, areasCount: areas.length }; await send(next, 201)
      } else await send(areas)
      return
    }
    if (path.startsWith('/api/areas/')) {
      const area = areas.find(item => item.id === path.split('/').at(-1))
      if (!area) { await send({ error: 'No existe' }, 404); return }
      if (method === 'PATCH') { Object.assign(area, request.postDataJSON(), { version: area.version + 1 }); await send(area); return }
      if (method === 'DELETE') {
        areas = areas.filter(item => item.id !== area.id); site = { ...site, areasCount: areas.length }
        await route.fulfill({ status: 204 }); return
      }
    }
    if (path === '/api/area-templates' && method === 'GET') {
      await send(templates.filter(item => (url.searchParams.get('active') !== 'true' || item.activo) && (url.searchParams.get('clientId') === null || item.alcance === 'GLOBAL' || item.clientId === url.searchParams.get('clientId')))); return
    }
    if (path === '/api/area-templates' && method === 'POST') {
      const data = request.postDataJSON()
      const next = { ...data, id: uuid(nextTemplate++), version: 1, clientName: data.clientId ? client.nombre : null }
      templates.push(next); await send(next, 201); return
    }
    if (path.startsWith('/api/area-templates/') && method === 'PATCH') {
      const template = templates.find(item => item.id === path.slice('/api/area-templates/'.length))
      if (!template) { await send({ error: 'No existe' }, 404); return }
      Object.assign(template, request.postDataJSON(), { version: template.version + 1 })
      await send(template); return
    }
    if (path === '/api/area-templates/sites/' + ids.site + '/apply' && method === 'POST') {
      applyCount += 1
      const template = templates.find(item => item.id === request.postDataJSON().templateId)!
      let created = 0
      for (const area of template.areas) {
        if (areas.some(existing => existing.nombre.toLocaleLowerCase('es-CO') === area.nombre.toLocaleLowerCase('es-CO'))) continue
        areas = [...areas, { id: uuid(nextArea++), siteId: ids.site, nombre: area.nombre, esExterna: area.esExterna, activo: true, version: 1, dispositivosCount: 0 }]
        created += 1
      }
      site = { ...site, areasCount: areas.length }
      await send({ created, skipped: template.areas.length - created }); return
    }
    await send({ error: 'Endpoint no previsto en la prueba' }, 404)
  })
  return { getApplyCount: () => applyCount, getSiteCreatePayload: () => siteCreatePayload }
}

const narration=loadNarration(new URL('./area-templates.narration.json',import.meta.url))
const audioTimings=loadAudioTimings()
test('video: áreas y plantillas',async({page})=>{
  const track=await setup(page)
  const startedAt=Date.now()
  const timeline:{narration:Array<{id:string;startMs:number}>}={narration:[]}
  const editor=()=>page.getByRole('dialog',{name:/^(Nueva|Editar) plantilla$/})
  const area=(name:string)=>page.locator('.areas-table-scroll').getByRole('button',{name,exact:true})
  async function narrate(id:string,action:(clock:SceneClock)=>Promise<void>){
    const sceneStartedAt=Date.now(),durationMs=segmentDuration(narration,audioTimings,id)
    timeline.narration.push({id,startMs:sceneStartedAt-startedAt})
    await showCaption(page,segmentText(narration,id))
    const clock:SceneClock={durationMs,until:async fraction=>{const remaining=sceneStartedAt+fraction*durationMs-Date.now();if(remaining>0)await page.waitForTimeout(remaining)}}
    await action(clock)
    await clock.until(1)
    await page.waitForTimeout(450)
    await clearCaption(page)
  }
  await showIntro(page,narration)
  await narrate('intro',async clock=>{await clock.until(1)})
  await page.goto('/configuracion/plantillas-areas'); await expect(page.getByRole('heading',{name:'Plantillas de áreas'})).toBeVisible(); await installRecordingUi(page)
  await narrate('catalog',async clock=>{await pointAt(page.getByRole('heading',{name:'Plantillas de áreas'}),700)})
  await narrate('new',async clock=>{await clock.until(.48); await demoClick(page.getByRole('button',{name:'Nueva plantilla',exact:true}))})
  await narrate('name',async clock=>{await clock.until(.25); await demoType(editor().getByLabel('Nombre de la plantilla'),'Distribución comercial')})
  await narrate('global',async clock=>{await pointAt(editor().getByLabel('Disponibilidad'),850)})
  await narrate('private',async clock=>{await clock.until(.20); await editor().getByLabel('Disponibilidad').selectOption('PRIVADA'); await editor().getByLabel('Cliente').selectOption(ids.client); await pointAt(editor().getByLabel('Cliente'),500)})
  await narrate('area',async clock=>{await demoType(editor().locator('input[name="template-area-0"]'),'Cocina')})
  await narrate('add',async clock=>{await clock.until(.35); await demoClick(editor().getByRole('button',{name:'Agregar',exact:true}))})
  await narrate('outdoor',async clock=>{await demoType(editor().locator('input[name="template-area-1"]'),'Patio'); await clock.until(.60); await demoClick(editor().locator('input[name="template-external-1"]'))})
  await narrate('save',async clock=>{await clock.until(.40); await demoClick(editor().getByRole('button',{name:'Crear plantilla',exact:true})); await expect(editor()).toBeHidden(); await expect(page.getByRole('button',{name:'Distribución comercial',exact:true})).toBeVisible()})
  await narrate('edit',async clock=>{await clock.until(.40); await demoClick(page.getByRole('button',{name:'Editar Distribución comercial',exact:true}))})
  await narrate('edit-save',async clock=>{await demoType(editor().getByLabel('Nombre de la plantilla'),'Distribución revisada'); await clock.until(.60); await demoClick(editor().getByRole('button',{name:'Guardar cambios',exact:true})); await expect(editor()).toBeHidden(); await expect(page.getByRole('button',{name:'Distribución revisada',exact:true})).toBeVisible()})
  await narrate('deactivate',async clock=>{await clock.until(.25); await demoClick(page.getByRole('button',{name:'Desactivar Distribución revisada',exact:true})); await expect(page.getByRole('dialog',{name:'Desactivar plantilla'})).toBeVisible()})
  await narrate('confirm',async clock=>{await demoClick(page.getByRole('dialog',{name:'Desactivar plantilla'}).getByRole('button',{name:'Desactivar',exact:true})); await clock.until(.55); await demoClick(page.getByRole('button',{name:'Inactivas',exact:true})); await expect(page.getByRole('button',{name:'Distribución revisada',exact:true})).toBeVisible()})
  await narrate('reactivate',async clock=>{await demoClick(page.getByRole('button',{name:'Reactivar Distribución revisada',exact:true})); await clock.until(.55); await demoClick(page.getByRole('dialog',{name:'Reactivar plantilla'}).getByRole('button',{name:'Reactivar',exact:true})); await expect(page.getByRole('button',{name:'Distribución revisada',exact:true})).toBeHidden()})
  await page.goto('/clientes/'+ids.client+'/sedes/'+ids.site); await expect(page.getByRole('navigation',{name:'Detalle de Sede'})).toBeVisible(); await installRecordingUi(page)
  await narrate('site',async clock=>{await clock.until(.35); await demoClick(page.getByRole('navigation',{name:'Detalle de Sede'}).getByRole('button',{name:'Áreas',exact:true})); await expect(area('Cocina')).toBeVisible()})
  await narrate('apply',async clock=>{await clock.until(.45); await demoClick(page.getByRole('button',{name:'Aplicar plantilla',exact:true}))})
  await narrate('select',async clock=>{await page.getByRole('dialog',{name:'Aplicar plantilla'}).getByLabel('Plantilla').selectOption(ids.template); await pointAt(page.getByRole('dialog',{name:'Aplicar plantilla'}).getByLabel('Plantilla'),700)})
  await narrate('copy',async clock=>{await clock.until(.40); await demoClick(page.getByRole('dialog',{name:'Aplicar plantilla'}).getByRole('button',{name:'Aplicar',exact:true})); await expect(area('Patio')).toBeVisible(); await expect(area('Cocina')).toHaveCount(1)})
  await narrate('repeat',async clock=>{await demoClick(page.getByRole('button',{name:'Aplicar plantilla',exact:true})); await page.getByRole('dialog',{name:'Aplicar plantilla'}).getByLabel('Plantilla').selectOption(ids.template); await clock.until(.48); await demoClick(page.getByRole('dialog',{name:'Aplicar plantilla'}).getByRole('button',{name:'Aplicar',exact:true})); await expect.poll(()=>track.getApplyCount()).toBe(2); await expect(area('Patio')).toHaveCount(1)})
  await narrate('manual',async clock=>{await clock.until(.40); await demoClick(page.getByRole('button',{name:'Agregar Área',exact:true})); await expect(page.getByRole('dialog',{name:'Agregar Área'})).toBeVisible()})
  await narrate('manual-name',async clock=>{const d=page.getByRole('dialog',{name:'Agregar Área'}); await demoType(d.getByLabel('Nombre del Área'),'Bodega'); await clock.until(.60); await pointAt(d.getByLabel('Zona exterior o perimetral'),500)})
  await narrate('manual-save',async clock=>{await clock.until(.35); await demoClick(page.getByRole('dialog',{name:'Agregar Área'}).getByRole('button',{name:'Agregar Área',exact:true})); await expect(area('Bodega')).toBeVisible()})
  await narrate('area-edit',async clock=>{await clock.until(.35); await demoClick(page.locator('.areas-table-scroll').getByRole('button',{name:'Editar Bodega',exact:true})); await expect(page.getByRole('dialog',{name:'Editar Área'})).toBeVisible()})
  await narrate('area-save',async clock=>{const d=page.getByRole('dialog',{name:'Editar Área'}); await demoType(d.getByLabel('Nombre del Área'),'Bodega auxiliar'); await clock.until(.55); await demoClick(d.getByRole('button',{name:'Guardar cambios',exact:true})); await expect(area('Bodega auxiliar')).toBeVisible()})
  await narrate('area-delete',async clock=>{await clock.until(.38); await demoClick(page.locator('.areas-table-scroll').getByRole('button',{name:'Eliminar Bodega auxiliar',exact:true})); await expect(page.getByRole('dialog',{name:'Eliminar Área'})).toBeVisible()})
  await narrate('delete-confirm',async clock=>{await clock.until(.72); await demoClick(page.getByRole('dialog',{name:'Eliminar Área'}).getByRole('button',{name:'Cancelar',exact:true}))})
  await narrate('delete-empty',async clock=>{await demoClick(page.locator('.areas-table-scroll').getByRole('button',{name:'Eliminar Bodega auxiliar',exact:true})); await clock.until(.52); await demoClick(page.getByRole('dialog',{name:'Eliminar Área'}).getByRole('button',{name:'Eliminar',exact:true})); await expect(area('Bodega auxiliar')).toBeHidden()})
  await page.goto('/clientes/'+ids.client); await expect(page.getByRole('button',{name:'Agregar Sede',exact:true}).first()).toBeVisible(); await installRecordingUi(page)
  await narrate('new-site',async clock=>{await clock.until(.40); await demoClick(page.getByRole('button',{name:'Agregar Sede',exact:true}).first()); await expect(page.getByRole('dialog',{name:'Crear Sede'})).toBeVisible()})
  await narrate('site-fields',async clock=>{const d=page.getByRole('dialog',{name:'Crear Sede'}); await demoType(d.locator('input[name="site-name"]'),'Sede Norte Demo'); await demoType(d.getByLabel('Dirección'),'Calle Demo 20'); await demoType(d.getByLabel('Contacto principal'),'Contacto Demo'); await demoType(d.getByLabel('Celular'),'3005550199')})
  await narrate('site-template',async clock=>{const p=page.getByRole('dialog',{name:'Crear Sede'}).getByLabel('Plantilla de áreas'); await p.selectOption(ids.template); await pointAt(p,700)})
  await narrate('site-save',async clock=>{await clock.until(.40); await demoClick(page.getByRole('dialog',{name:'Crear Sede'}).getByRole('button',{name:'Crear Sede',exact:true})); await expect(page.getByRole('dialog',{name:'Crear Sede'})).toBeHidden(); expect(track.getSiteCreatePayload()).toMatchObject({nombre:'Sede Norte Demo',areaTemplateId:ids.template})})
  await showOutro(page)
  await narrate('outro',async clock=>{await clock.until(1)})
  await page.waitForTimeout(650)
  mkdirSync(resolve(process.cwd(),'docs-media'),{recursive:true})
  writeFileSync(resolve(process.cwd(),'docs-media/timeline.json'),JSON.stringify({...timeline,durationMs:Date.now()-startedAt},null,2)+'\n')
})
