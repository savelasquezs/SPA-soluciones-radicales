import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setup } from '../fixtures/admin-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./upcoming.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: seguimiento y confirmación de una visita sugerida', async ({ page }) => {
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
  await page.goto('/servicios?from=2030-10-14&to=2030-11-10')
  const upcoming = page.getByRole('tab',{name:/Próximos por confirmar/})
  const row = page.locator(`[data-upcoming-id="${ids.upcoming}"]`)
  await expect(upcoming).toBeVisible()
  await installRecordingUi(page)
  await scene('open', async () => {
    await demoClick(upcoming)
    await expect(row).toBeVisible()
  })
  await scene('row', async () => {
    await pointAt(row.getByText('Casa Verde · Laureles',{exact:true}),540)
    await pointAt(row.getByText('Sin contacto registrado'),490)
  })
  const followUp = page.getByRole('dialog',{name:'Seguimiento de próxima visita'})
  await scene('follow-up', async () => {
    await demoClick(row.getByRole('button',{name:/Gestionar seguimiento/}))
    const status = followUp.getByRole('combobox',{name:'Seguimiento'})
    await pointAt(status,370)
    await status.selectOption('CONTACTADO')
    const channel = followUp.getByRole('combobox',{name:'Registrar contacto realizado'})
    await pointAt(channel,370)
    await channel.selectOption('WHATSAPP')
    await demoType(followUp.getByRole('textbox',{name:'Nota'}),'Cliente contactado. Confirmará el horario.')
  })
  await scene('save-follow-up', async () => {
    await demoClick(followUp.getByRole('button',{name:'Guardar seguimiento'}))
    await expect(followUp).toHaveCount(0)
    await expect(row.getByText('Contactado',{exact:true})).toBeVisible()
  })
  const email = page.getByRole('dialog',{name:'Correo de confirmación'})
  await scene('email', async () => {
    await demoClick(row.getByRole('button',{name:'Enviar correo de confirmación',exact:true}))
    await expect(email).toContainText('Esta fecha es una propuesta.')
    await pointAt(email.locator('.svc-email-preview'),680)
  })
  await scene('schedule', async () => {
    await demoClick(email.getByRole('button',{name:'Volver',exact:true}))
    await demoClick(row.getByRole('button',{name:'Agendar',exact:true}))
    await expect(page.getByLabel('El cliente confirmó la fecha y la hora de esta visita',{exact:false})).not.toBeChecked()
  })
  await scene('confirm', async () => {
    const responsible = page.locator('#programacion-responsable')
    await pointAt(responsible,360)
    await responsible.selectOption(ids.tech)
    await demoClick(page.getByLabel('El cliente confirmó la fecha y la hora de esta visita',{exact:false}))
    await demoClick(page.getByRole('button',{name:'Agendar servicio',exact:true}).first())
    await expect(row).toHaveCount(0)
    expect(api.upcoming.servicioAgendadoId).toBeTruthy()
    expect(api.calls.filter(call=>call.method==='POST' && call.path.endsWith('/email'))).toHaveLength(0)
  })
  await scene('result', async () => {
    await pointAt(page.getByText('Sin próximas visitas en este rango'),480)
    await demoClick(page.getByRole('tab',{name:'Agenda',exact:true}))
    await demoClick(page.getByRole('button',{name:'Este mes',exact:true}))
    await expect(page.locator(`[data-service-id="${api.upcoming.servicioAgendadoId}"]`).first()).toBeVisible()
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
