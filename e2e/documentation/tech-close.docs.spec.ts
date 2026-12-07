import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setup } from '../fixtures/technician-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./tech-close.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: vehículos, firmas, cierre local y documentos del servicio', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-07T15:30:00Z'))
  const api = await setup(page, false, false, 'PROGRAMADO', 'PRINCIPAL', true, false, value => ({
    ...value,
    areas: value.areas.map(area => ({
      ...area,
      criterios: area.criterios.map(criterion => ({...criterion,evaluacion:'C'})),
      dispositivos: area.dispositivos.map(device => ({...device,revisado:true})),
    })),
  }))
  await page.route('https://r2.example.test/**', route=>route.fulfill({status:204,headers:{
    'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'PUT, OPTIONS','Access-Control-Allow-Headers':'Content-Type',
  }}))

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
  await page.goto('/servicios/' + ids.service + '/trabajo')
  await page.getByRole('button',{name:'Iniciar servicio'}).click()
  await installRecordingUi(page)
  await scene('pending', async () => {
    await demoClick(page.getByRole('navigation',{name:'Ruta de navegación'}).getByRole('link',{name:'Cierre'}))
    await pointAt(page.getByText('Sin confirmar',{exact:true}),620)
  })
  await scene('vehicles', async () => {
    await demoClick(page.getByRole('button',{name:/Sin confirmar/}))
    await demoClick(page.getByRole('button',{name:'ABC001',exact:true}))
    await demoClick(page.getByRole('button',{name:'Confirmar 1 atendido',exact:false}))
    await expect(page.getByRole('heading',{name:'Vehículos atendidos'})).toBeVisible()
  })
  const notes = page.getByRole('region',{name:'Observaciones y recomendaciones'})
  const reminder = 'Revisar el sello del muelle antes de la próxima visita.'
  await scene('notes', async () => {
    await demoClick(notes.getByRole('button',{name:'Agregar nota'}))
    await demoType(notes.getByLabel('Nota 1',{exact:true}),reminder)
  })
  async function drawSignature(label: string) {
    await demoClick(page.getByRole('article').filter({hasText:label}).getByRole('button',{name:'Firmar',exact:true}))
    const dialog = page.getByRole('dialog',{name:'Firma del ' + label})
    const canvas = dialog.getByLabel('Lienzo para firma')
    const box = await canvas.boundingBox()
    expect(box).not.toBeNull()
    const {x,y,width,height} = box!
    await page.mouse.move(x + width * .32, y + height * .52)
    await page.mouse.down()
    await page.mouse.move(x + width * .5, y + height * .35,{steps:8})
    await page.mouse.move(x + width * .57, y + height * .65,{steps:8})
    await page.mouse.move(x + width * .67, y + height * .48,{steps:8})
    await page.mouse.up()
    await demoClick(dialog.getByRole('button',{name:'Aceptar',exact:true}))
    await expect(dialog).not.toBeVisible()
  }
  await scene('tech-sign', () => drawSignature('Técnico'))
  await scene('client-sign', async () => {
    await drawSignature('Responsable del cliente')
    await demoType(page.getByLabel('Nombre de quien firma por el cliente'),'Responsable de demostración')
  })
  await scene('offline', async () => {
    await page.evaluate(() => {
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})
      window.dispatchEvent(new Event('offline'))
    })
    await demoClick(page.getByRole('button',{name:'Finalizar servicio',exact:true}))
    await expect(page.getByText('Cierre guardado. Se finalizará al recuperar conexión.')).toBeVisible()
    expect(api.closures).toHaveLength(0)
  })
  await scene('synced', async () => {
    await page.evaluate(() => {
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true})
      window.dispatchEvent(new Event('online'))
    })
    await expect(page.getByRole('heading',{name:'Trabajo completado'})).toBeVisible()
    expect(api.closures[0]?.closureNotes).toEqual([reminder])
  })
  await scene('send', async () => {
    await demoClick(page.getByRole('button',{name:'Enviar informe',exact:true}))
    const dialog = page.getByRole('dialog',{name:'Enviar informe'})
    await pointAt(dialog.getByText('contacto@example.invalid',{exact:true}),460)
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    expect(api.reportSends).toHaveLength(0)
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
