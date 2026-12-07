import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setup, fillDate } from '../fixtures/admin-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./scheduling.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: programación de principal, refuerzo y visita residencial', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-10-14T08:00:00-05:00'))
  const api = await setup(page, 'ADMINISTRADOR', '2030-10-14')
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
  await page.goto('/servicios?from=2030-10-14&to=2030-11-20')
  const create = page.getByRole('button', {name:'Programar servicio', exact:true})
  await expect(create).toBeVisible()
  await installRecordingUi(page)
  await scene('open', () => demoClick(create))
  const client = page.locator('#servicio-cliente')
  const clientOptions = page.getByRole('listbox', {name:'Cliente'})
  const site = page.locator('#servicio-sede')
  await scene('site', async () => {
    await demoType(client, 'Casa')
    await demoClick(clientOptions.getByRole('option', {name:'Casa Verde',exact:true}))
    await pointAt(site,380)
    await site.selectOption(ids.site)
  })
  const responsible = page.locator('#programacion-responsable')
  await scene('schedule', async () => {
    const date = page.locator('#programacion-inicio')
    await pointAt(date,360)
    await fillDate(page, '#programacion-inicio', '16/10/2030 10:00')
    await demoType(page.locator('#programacion-duracion'), '95')
    await pointAt(responsible,360)
    await responsible.selectOption(ids.tech)
  })
  const collaborators = page.getByRole('button', {name:'Colaboradores',exact:true}).first()
  await scene('team', async () => {
    await demoClick(collaborators)
    await demoClick(page.getByRole('listbox', {name:'Colaboradores',exact:true}).getByRole('option', {name:/Mateo Díaz/}))
    await demoClick(collaborators)
  })
  await scene('reinforcement', async () => {
    await pointAt(page.getByRole('heading', {name:/Refuerzo ·/}),400)
    await pointAt(page.locator('#refuerzo-inicio'),380)
    await fillDate(page, '#refuerzo-inicio', '07/11/2030 14:00')
  })
  await scene('products', async () => {
    await demoClick(page.getByRole('button', {name:'Productos a utilizar',exact:true}))
    await demoType(page.getByRole('searchbox', {name:'Buscar productos'}), 'Prueba')
    await demoClick(page.getByRole('option', {name:/Producto de prueba/}))
    await demoClick(page.getByRole('button', {name:'Aceptar',exact:true}))
  })
  await scene('lot', async () => {
    await demoType(page.locator('#producto-0-lote'), 'LOTE-DEMO')
    await pointAt(page.locator('#producto-0-vencimiento'),340)
    await fillDate(page, '#producto-0-vencimiento', '01/12/2035')
  })
  const save = page.getByRole('button', {name:'Agendar servicio',exact:true}).first()
  await scene('save', async () => {
    await pointAt(page.getByRole('complementary', {name:'Resumen de programación'}),480)
    await demoClick(save)
    await expect(page).toHaveURL(url => url.pathname === '/servicios')
    const principal = api.records.find(item => item.id !== ids.principal && item.tipoServicio === 'PRINCIPAL')
    expect(principal?.refuerzo).toBeTruthy()
  })
  await scene('residential', async () => {
    await demoClick(create)
    await demoType(client, 'Casa')
    await demoClick(clientOptions.getByRole('option', {name:'Casa de Demostración',exact:true}))
    await expect(site).toHaveCount(0)
    await pointAt(page.getByText('Dirección de la visita:', {exact:false}))
  })
  await scene('price', async () => {
    await demoType(page.locator('#servicio-valor'), '85000')
    await responsible.selectOption(ids.other)
  })
  await scene('save-home', async () => {
    await demoClick(save)
    await expect(page).toHaveURL(url => url.pathname === '/servicios')
    expect(api.records.find(item => item.sedeId === ids.homeSite)).toMatchObject({
      tipoSede: 'RESIDENCIAL', valorServicio: 85000, refuerzo: null,
    })
  })
  await showOutro(page)
  await scene('outro')
  await page.waitForTimeout(600)

  mkdirSync(resolve('docs-media'), { recursive: true })
  writeFileSync(resolve('docs-media/timeline.json'), JSON.stringify({
    narration: segments, durationMs: Date.now() - startedAt,
  }, null, 2) + '\n')
})
