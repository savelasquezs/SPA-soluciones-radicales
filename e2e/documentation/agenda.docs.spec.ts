import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { fromBogotaInput } from '../../src/helpers/adminServices'
import type { ScheduleConflict } from '../../src/types/adminServices'
import { fillDate, ids, setup, uid } from '../fixtures/admin-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./agenda.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: agenda, horario, cruce y cancelación', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-10-14T08:00:00-05:00'))
  const api = await setup(page, 'ADMINISTRADOR', '2030-10-14')
  let simulateOverlap = true
  await page.route(`https://api.example.test/api/admin/services/${ids.principal}/reschedule`, async route => {
    if (route.request().method() !== 'POST' || !simulateOverlap) return route.fallback()
    simulateOverlap = false
    const inicioProgramado = fromBogotaInput('2030-10-15T10:00')
    const conflict: ScheduleConflict = {
      id: uid(50), solicitud: 'SR-0150', clienteNombre: 'Negocio de demostración', sedeNombre: 'Sede Norte',
      inicioProgramado, finProgramado: fromBogotaInput('2030-10-15T11:30'), tecnicos: ['Camilo Ruiz'],
      programacion: { inicioProgramado, duracionMinutos: 90, tecnicoResponsableId: ids.tech, tecnicosColaboradoresIds: [] },
      version: 1, conflictingTechnicianIds: [ids.tech], proposedIndex: 0,
      unavailableProposedTechnicianIds: [ids.tech], unavailableTechnicianIds: [ids.tech], existingEditable: true,
    }
    return route.fulfill({status: 409, json: {
      code: 'SCHEDULE_CONFLICT', error: 'Hay técnicos asignados a servicios simultáneos.',
      details: { conflicts: [conflict] },
    }})
  })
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
  const basicRow = page.locator(`[data-service-id="${ids.principal}"]`).first()
  await expect(basicRow).toBeVisible()
  await installRecordingUi(page)
  await scene('table', async () => {
    await pointAt(page.getByRole('tab',{name:'Agenda'}),420)
    await pointAt(basicRow.getByText('Casa Verde',{exact:false}).first(),370)
  })
  await scene('filters', async () => {
    await pointAt(page.getByRole('searchbox',{name:'Buscar'}),470)
    await pointAt(page.getByRole('combobox',{name:'Técnico'}),470)
  })
  const block = page.locator(`.svc-week-calendar__event[data-service-id="${ids.principal}"]`)
  await scene('week', async () => {
    await demoClick(page.getByRole('button',{name:'Semana',exact:true}))
    await expect(block).toBeVisible()
    await pointAt(page.getByRole('button',{name:'Semana siguiente'}),430)
  })
  const quick = page.getByRole('dialog',{name:'Reprogramar servicio'})
  await scene('open', async () => {
    await demoClick(block)
    await expect(quick).toBeVisible()
    await expect(quick.locator('#refuerzo-inicio')).toBeVisible()
  })
  const overlap = page.getByRole('dialog',{name:'Conflicto de horarios'})
  await scene('change', async () => {
    await pointAt(quick.locator('#programacion-inicio'),390)
    await fillDate(page,'#programacion-inicio','15/10/2030 10:00')
    await demoClick(quick.getByRole('button',{name:'Guardar cambios',exact:true}))
    await expect(overlap).toBeVisible()
    await pointAt(overlap.getByText('Cambiar fecha y hora',{exact:true}),450)
  })
  await scene('resolve', async () => {
    const replacement = overlap.getByRole('combobox',{name:/Nuevo técnico para/})
    await pointAt(replacement,420)
    await replacement.selectOption(ids.third)
    await demoClick(overlap.getByRole('button',{name:'Confirmar cambio',exact:true}))
    await expect(overlap).toHaveCount(0)
    await expect(quick).toHaveCount(0)
    expect(api.records[0]?.tecnicoResponsableId).toBe(ids.third)
  })
  const cancel = page.getByRole('dialog',{name:'Cancelar servicio'})
  await scene('cancel', async () => {
    await demoClick(page.getByRole('button',{name:'Tabla',exact:true}))
    await demoClick(page.getByRole('button',{name:'Cancelar SR-0101',exact:true}))
    await expect(cancel).toBeVisible()
    await demoType(cancel.locator('#service-cancel-reason'),'El cliente pidió cancelar la visita.')
  })
  await scene('history', async () => {
    await demoClick(cancel.getByRole('button',{name:'Cancelar servicio',exact:true}))
    await expect(cancel).toHaveCount(0)
    await demoClick(page.getByRole('tab',{name:'Historial',exact:true}))
    await expect(basicRow.getByText('Cancelado',{exact:true}).first()).toBeVisible()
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
