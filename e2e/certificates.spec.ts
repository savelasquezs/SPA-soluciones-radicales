import { expect, test, type Page } from '@playwright/test'
import { templateFixture } from '../functions/api/certificates/testing/fixture'
import { id, vehicle, setup, chooseService } from './fixtures/certificates'

async function capture(page: Page, path: string) {
  for (const close of (await page.getByRole('button', { name: 'Cerrar notificación', exact: true }).all()).reverse()) await close.click()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path, fullPage: true, animations: 'disabled' })
}

test('plantillas: guarda sin recargar, muestra prueba y funciona en claro, oscuro y móvil', async ({ page }, info) => {
  const calls = await setup(page, { empty: true })
  const card = page.locator('.template-card').first()
  await card.locator('input[type=file]').setInputFiles({ name: 'nueva.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: templateFixture() })
  await card.getByRole('button', { name: 'Guardar plantilla', exact: true }).click()
  // The selected filename is visible before upload; wait for persisted success.
  await expect(page.getByText('Plantilla guardada', { exact: true })).toBeVisible()
  await expect(card.getByText('nueva.docx', { exact: true })).toBeVisible()
  expect(calls.settingsSaves).toBe(1)
  await card.getByRole('button', { name: 'Probar PDF' }).click()
  await expect(page.getByRole('dialog', { name: 'Prueba de certificado' })).toBeVisible()
  await expect(page.getByTitle('Vista previa del certificado de prueba')).toBeVisible()
  expect(calls.generations).toHaveLength(0); expect(calls.mails).toHaveLength(0)
  await page.getByRole('dialog', { name: 'Prueba de certificado' }).locator('footer').getByRole('button', { name: 'Cerrar', exact: true }).click()
  await capture(page, info.outputPath('templates-light-desktop.png'))
  await page.getByLabel('Apariencia').selectOption('dark')
  await capture(page, info.outputPath('templates-dark-desktop.png'))
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await capture(page, info.outputPath('templates-dark-mobile.png'))
})

test('generación y envío manual: datos reutilizados, confirmaciones y mensaje editable', async ({ page }, info) => {
  const calls = await setup(page)
  await chooseService(page)
  await page.getByRole('button', { name: 'Generar PDF', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Certificados del servicio' })).toBeVisible()
  expect(calls.contextCalls).toBe(1)
  expect(calls.mails).toHaveLength(0)
  await page.getByRole('button', { name: 'Regenerar PDF', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Regenerar certificados' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Regenerar', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Enviar certificados', exact: true })).toBeEnabled()
  expect(calls.generations).toHaveLength(2)
  expect(calls.generations[1]!.confirmReplace).toBe(true)
  expect(calls.generations[1]!.previousPaths.ESTABLECIMIENTO).toContain('/1.pdf')
  await page.getByRole('textbox', { name: 'Asunto', exact: true }).fill('Asunto personalizado')
  await page.getByRole('textbox', { name: 'Mensaje', exact: true }).fill('Buen día. Adjuntamos el certificado solicitado.')
  await page.getByRole('button', { name: 'Enviar certificados', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Enviar certificados' })).toContainText('uno@example.test')
  await page.getByRole('dialog').getByRole('button', { name: 'Enviar correo', exact: true }).click()
  await expect(page.getByText('Correo enviado', { exact: true })).toBeVisible()
  expect(calls.mails[0]).toMatchObject({ subject: 'Asunto personalizado', text: 'Buen día. Adjuntamos el certificado solicitado.', recipients: ['dos@example.test', 'uno@example.test'] })
  expect(calls.mails[0]!.documents).toHaveLength(1)
  expect(calls.contextCalls).toBe(1)
  await capture(page, info.outputPath('generation-light-desktop.png'))
  await page.setViewportSize({ width: 360, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  // Responsive sizes transition briefly; assert the final real touch target.
  const sendButton = page.getByRole('button', { name: 'Enviar certificados', exact: true })
  await expect(sendButton).toHaveCSS('min-height', '44px')
  expect((await sendButton.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await capture(page, info.outputPath('generation-light-mobile.png'))
})

test('fallos: conserva selección, reutiliza idempotencia y bloquea reenvío ambiguo', async ({ page }) => {
  const calls = await setup(page, { generationFailure: true, sendUnknown: true })
  await chooseService(page)
  await page.getByLabel('Tipo de certificado', { exact: true }).selectOption('VEHICULO')
  await page.getByRole('button', { name: 'Vehículos atendidos' }).click()
  await page.getByRole('option', { name: 'ABC-123' }).click()
  await page.getByRole('button', { name: 'Vehículos atendidos' }).click()
  await page.getByRole('button', { name: 'Generar PDF', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'No fue posible convertir' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Generar PDF', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Certificados del servicio' })).toBeVisible()
  expect(calls.generations[0]!.vehicleIds).toEqual([vehicle])
  expect(calls.generations[0]!.requestId).toBe(calls.generations[1]!.requestId)
  await page.getByRole('button', { name: 'Enviar certificados', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Enviar correo', exact: true }).click()
  await expect(page.getByText('No repitas el envío sin revisar primero la carpeta Enviados de Gmail.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enviar certificados', exact: true })).toBeDisabled()
  expect(calls.mails).toHaveLength(1)
})

test('sin autorización de Drive permite configurar Word pero no muestra una prueba ficticia como PDF real', async ({ page }) => {
  await setup(page, { unavailable: true })
  await expect(page.getByText(/La integración empresarial de Google debe volver a autorizarse/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Probar PDF' }).first()).toBeDisabled()
})

test('el PDF vencido usa el generador existente sin confirmar reemplazo y puede volver a descargarse', async ({ page }) => {
  const calls = await setup(page, { expiredPdf: true })
  await page.getByRole('button', { name: 'Generar y enviar', exact: true }).click()
  await page.getByLabel('Negocio', { exact: true }).selectOption(id)
  await page.getByLabel('Sede', { exact: true }).selectOption(id)
  await page.getByLabel('Servicio finalizado', { exact: true }).selectOption(id)
  await expect(page.getByRole('button', { name: 'Regenerar PDF vencido', exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Descargar PDF Establecimiento' })).toBeDisabled()
  await page.getByRole('button', { name: 'Regenerar PDF vencido', exact: true }).click()
  await expect.poll(() => calls.generations.length).toBe(1)
  expect(calls.generations[0]).toMatchObject({
    confirmReplace: false,
    previousPaths: { ESTABLECIMIENTO: `certificates/${id}/${id}/expired.pdf` },
  })
  await expect(page.getByRole('button', { name: 'Descargar PDF Establecimiento' })).toBeEnabled()
})
