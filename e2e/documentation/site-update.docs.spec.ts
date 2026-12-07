import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { completedHistory, ids, setup, upcomingHistory } from '../fixtures/site-insights'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./site-update.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: actualización y nuevo historial contextual de sede', async ({ page }) => {
  const startedAt = Date.now()
  const segments: Array<{id: string; startMs: number}> = []
  async function scene(id: string, action: () => Promise<unknown> = async () => {}) {
    const startMs = Date.now() - startedAt
    segments.push({ id, startMs })
    await showCaption(page, segmentText(narration, id))
    await page.waitForTimeout(450)
    await action()
    const remaining = startMs + segmentDuration(narration, timings, id) + 450 - (Date.now() - startedAt)
    if (remaining > 0) await page.waitForTimeout(remaining)
    await clearCaption(page)
  }

  await showIntro(page, narration)
  await scene('intro')
  await setup(page)
  let patched = false
  await page.route('https://api.example.test/api/sites/' + ids.site, async route => {
    const request = route.request()
    if (request.method()==='OPTIONS') return route.fulfill({status:204})
    const mutation = request.method()==='PATCH' ? request.postDataJSON() : {}
    patched ||= request.method()==='PATCH'
    return route.fulfill({json:{
      id:ids.site,clientId:ids.client,nombre:'Sede de prueba',direccion:'Dirección sintética',
      contactoPrincipalNombre:'Contacto de prueba',contactoPrincipalCelular:'+573000000001',
      contactoPrincipalCorreo:'sede@example.test',correos:[],heredaCorreosCliente:true,
      tipoSede:'NEGOCIO',activo:true,manejaVehiculos:true,generaCertificadoVehiculo:false,
      manejaRefuerzo:false,valorServicio:100000,periodicidadMeses:1,duracionServicioMinutos:60,
      areasCount:1,...mutation,version:patched ? 2 : 1,
    }})
  })
  await page.route(/\/api\/admin\/services\/context\?/, async route => {
    const url = new URL(route.request().url())
    const items = [upcomingHistory,completedHistory].filter(record =>
      !url.searchParams.get('estado') || record.estado===url.searchParams.get('estado'))
    await route.fulfill({json:{items,total:items.length,page:1,pageSize:20,pendingCount:0}})
  })
  await page.reload()
  const tabs = page.getByRole('navigation',{name:'Detalle de Sede'})
  await expect(tabs).toBeVisible()
  await installRecordingUi(page)
  await scene('summary',async () => {
    await pointAt(page.getByRole('heading',{name:'Contacto principal',exact:true}),470)
    await pointAt(page.getByRole('heading',{name:'Operación',exact:true}),470)
  })
  const edit = page.getByRole('dialog',{name:'Editar Sede',exact:true})
  await scene('edit',async () => {
    await demoClick(page.getByRole('button',{name:'Editar Sede',exact:true}))
    await pointAt(edit.getByRole('textbox',{name:'Correo',exact:true}),490)
  })
  await scene('operation',async () => {
    await demoType(edit.getByRole('spinbutton',{name:'Periodicidad en meses'}),'2')
    await demoType(edit.getByRole('spinbutton',{name:'Duración en minutos'}),'90')
  })
  await scene('save',async () => {
    await demoClick(edit.getByRole('button',{name:'Guardar cambios'}))
    await expect(edit).not.toBeVisible()
    await expect(page.getByText('Cada 2 meses',{exact:true})).toBeVisible()
    expect(patched).toBe(true)
  })
  await scene('history',async () => {
    await demoClick(tabs.getByRole('button',{name:'Historial de servicios'}))
    const status = page.locator('#site-services-status')
    await pointAt(status,440)
    await status.selectOption('FINALIZADO')
    await expect(page.locator('.svc-contextual-history .svc-table tbody tr')).toHaveCount(1)
  })
  await scene('related',async () => {
    await pointAt(tabs.getByRole('button',{name:'Puestos de monitoreo'}),460)
    await pointAt(tabs.getByRole('button',{name:'Vehículos',exact:true}),460)
  })
  await showOutro(page)
  await scene('outro')
  await page.waitForTimeout(600)

  mkdirSync(resolve('docs-media'), { recursive: true })
  writeFileSync(resolve('docs-media/timeline.json'), JSON.stringify({
    narration: segments,
    durationMs: Date.now() - startedAt,
  }, null, 2) + '\n')
})
