import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { templateFixture } from '../../functions/api/certificates/testing/fixture'
import { id, setup } from '../fixtures/certificates'
import {
  clearCaption, demoClick, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./certificates.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: plantillas, prueba PDF, generación y salidas de certificados', async ({ page }) => {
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
  const calls = await setup(page,{empty:true})
  await installRecordingUi(page)
  const card = page.locator('.template-card').first()
  await scene('templates', async () => {
    await pointAt(page.getByRole('heading',{name:'Establecimiento',exact:true}),490)
    await pointAt(page.getByRole('heading',{name:'Vehículo',exact:true}),490)
  })
  await scene('variables',async () => {
    await demoClick(page.locator('summary').filter({hasText:'Variables y bloques para Word'}))
    await pointAt(page.getByText('{{solicitud}}',{exact:true}).first(),690)
  })
  await scene('word', async () => {
    await card.locator('input[type=file]').setInputFiles({
      name:'plantilla-demo.docx',
      mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer:templateFixture(),
    })
    await demoClick(card.getByRole('button',{name:'Guardar plantilla',exact:true}))
    await expect(page.getByText('Plantilla guardada',{exact:true})).toBeVisible()
  })
  const preview = page.getByRole('dialog',{name:'Prueba de certificado'})
  await scene('preview', async () => {
    await demoClick(card.getByRole('button',{name:'Probar PDF',exact:true}))
    await expect(preview.getByTitle('Vista previa del certificado de prueba')).toBeVisible()
    await pointAt(preview.getByRole('heading',{name:'Prueba de certificado'}),470)
  })
  await scene('select', async () => {
    await demoClick(preview.locator('footer').getByRole('button',{name:'Cerrar',exact:true}))
    await demoClick(page.getByRole('button',{name:'Generar y enviar',exact:true}))
    for (const name of ['Negocio','Sede','Servicio finalizado']) {
      const select = page.getByLabel(name,{exact:true})
      await pointAt(select,350)
      await select.selectOption(id)
    }
  })
  await scene('generate',async () => {
    await demoClick(page.getByRole('button',{name:'Generar PDF',exact:true}))
    await expect(page.getByRole('heading',{name:'Certificados del servicio'})).toBeVisible()
  })
  await scene('replace',async () => {
    await demoClick(page.getByRole('button',{name:'Regenerar PDF',exact:true}))
    const replace = page.getByRole('dialog',{name:'Regenerar certificados'})
    await pointAt(replace.getByRole('heading',{name:'Regenerar certificados'}),500)
    await demoClick(replace.getByRole('button',{name:'Regenerar',exact:true}))
    expect(calls.generations).toHaveLength(2)
  })
  await scene('send',async () => {
    await demoClick(page.getByRole('button',{name:'Enviar certificados',exact:true}))
    const send = page.getByRole('dialog',{name:'Enviar certificados'})
    await expect(send).toContainText('uno@example.test')
    await pointAt(send.getByRole('button',{name:'Enviar correo',exact:true}),430)
    await demoClick(send.getByRole('button',{name:'Cancelar',exact:true}))
    expect(calls.mails).toHaveLength(0)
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
