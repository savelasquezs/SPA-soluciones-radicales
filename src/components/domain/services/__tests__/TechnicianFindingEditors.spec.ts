import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TechnicianEvidencePicker from '@/components/domain/services/TechnicianEvidencePicker.vue'
import TechnicianFindingCard from '@/components/domain/services/TechnicianFindingCard.vue'
import type { TechnicianFinding } from '@/types/technicianServices'

const finding: TechnicianFinding = {
  id: '10000000-0000-4000-8000-000000000001',
  servicioAperturaId: '10000000-0000-4000-8000-000000000002',
  fechaApertura: '2026-09-07T14:00:00Z',
  descripcion: 'Abertura junto al muro',
  recomendacionAccion: 'Sellar el paso',
  evidenciasAperturaStoragePaths: ['services/opening/photo.jpg'],
  estado: 'ABIERTO',
  responsableNombre: 'Mantenimiento',
  responsableCorreo: null,
  servicioCierreId: null,
  fechaCierre: null,
  evidenciasCierreStoragePaths: [],
  observacionCierre: null,
  version: 1,
}

describe('technician finding editors', () => {
  it('keeps multiple selected evidence files and allows removing one', async () => {
    const wrapper = mount(TechnicianEvidencePicker, { props: { modelValue: [], name: 'evidence', label: 'Evidencias' } })
    const files = [new File(['one'], 'one.jpg', { type: 'image/jpeg' }), new File(['two'], 'two.png', { type: 'image/png' })]
    const inputs = wrapper.findAll('input[type="file"]')
    expect(inputs[0]!.attributes('capture')).toBe('environment')
    expect(inputs[1]!.attributes('capture')).toBeUndefined()
    const input = inputs[1]!
    Object.defineProperty(input.element, 'files', { configurable: true, value: files })
    await input.trigger('change')
    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(files)
    await wrapper.setProps({ modelValue: files })
    await wrapper.get('button[aria-label="Quitar evidencia"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[1]?.[0]).toEqual([files[1]])
  })

  it('opens the previous finding and emits a resolution only after confirmation', async () => {
    const wrapper = mount(TechnicianFindingCard, { props: {
      finding, currentServiceId: '10000000-0000-4000-8000-000000000003', editable: true, saving: false,
    }, global: { stubs: {
      BaseDialog: { props: ['modelValue', 'title'], template: '<section v-if="modelValue"><h2>{{ title }}</h2><slot /></section>' },
      EvidenceLightbox: true,
    } } })
    const button = (name: string) => wrapper.findAll('button').find(item => item.text() === name)!
    await button('Ver hallazgo anterior').trigger('click')
    expect(wrapper.text()).toContain('Abertura junto al muro')
    await button('Resuelto').trigger('click')
    expect(wrapper.text()).toContain('¿Marcar como resuelto?')
    expect(wrapper.emitted('status')).toBeUndefined()
    await button('Volver').trigger('click')
    await button('Resuelto').trigger('click')
    await button('Confirmar resolución').trigger('click')
    expect(wrapper.emitted('status')?.[0]?.slice(0, 2)).toEqual([
      { estado: 'CERRADO', observacionCierre: '', confirmResolved: true }, [],
    ])
  })
})
