import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TechnicianCriterionEditor from '@/components/domain/services/TechnicianCriterionEditor.vue'
import TechnicianEvidencePicker from '@/components/domain/services/TechnicianEvidencePicker.vue'
import type { TechnicianCriterion, TechnicianCriterionEvaluationMutation } from '@/types/technicianServices'

const criterion: TechnicianCriterion = {
  id: '10000000-0000-4000-8000-000000000001',
  criterioId: '10000000-0000-4000-8000-000000000002',
  nombre: 'Mantenimiento higiénico',
  soloAreaExterna: false,
  evaluacion: null,
  observacion: null,
  evidenciasStoragePaths: [],
  version: 1,
}

describe('TechnicianCriterionEditor', () => {
  it('shows optional evidence guidance only for CP and NC, and contextual validation when pending', async () => {
    const wrapper = mount(TechnicianCriterionEditor, { props: { criterion, mutation: null, editable: true, syncing: false, validationError: 'Debes evaluar este criterio.' } })
    expect(wrapper.text()).toContain('Debes evaluar este criterio.')
    await wrapper.get('button[aria-label="No cumple"]').trigger('click')
    expect(wrapper.text()).toContain('Se recomienda agregar una observación o foto (opcional).')
    ;(wrapper.emitted('save')![0]![4] as (saved:boolean)=>void)(true)
    await wrapper.vm.$nextTick()
    await wrapper.get('button[aria-label="Cumple"]').trigger('click')
    expect(wrapper.text()).not.toContain('Se recomienda agregar una observación o foto (opcional).')
  })

  it('saves the selected evaluation and observation together and collapses after acknowledgement', async () => {
    const wrapper = mount(TechnicianCriterionEditor, { props: { criterion, mutation: null, editable: true, syncing: false } })
    await wrapper.get('.criterion-details-toggle').trigger('click')
    await wrapper.get('textarea').setValue('Limpieza parcial')
    await wrapper.get('button[aria-label="Cumple parcialmente"]').trigger('click')
    expect(wrapper.emitted('save')).toBeUndefined()
    await wrapper.get('.criterion-details-save').trigger('click')
    expect(wrapper.emitted('save')?.[0]).toEqual(['CP', 'Limpieza parcial', [], [], expect.any(Function)])
    expect(wrapper.get('.criterion-details-toggle').attributes('aria-expanded')).toBe('true')
    await (wrapper.emitted('save')![0]![4] as (saved: boolean) => Promise<void>)(true)
    expect(wrapper.get('.criterion-details-toggle').attributes('aria-expanded')).toBe('false')
    await wrapper.get('.criterion-details-toggle').trigger('click')
    expect(wrapper.get('textarea').element.value).toBe('Limpieza parcial')
  })

  it('blocks editing during a conflict and exposes explicit resolution actions', async () => {
    const mutation: TechnicianCriterionEvaluationMutation = {
      schemaVersion: 1,
      requestId: '10000000-0000-4000-8000-000000000003',
      actorId: '10000000-0000-4000-8000-000000000004',
      serviceId: '10000000-0000-4000-8000-000000000005',
      deviceId: '10000000-0000-4000-8000-000000000006',
      lockToken: '10000000-0000-4000-8000-000000000007',
      kind: 'CRITERION_EVALUATION',
      areaId: '10000000-0000-4000-8000-000000000008',
      criterionId: criterion.id,
      evaluation: 'NC',
      observation: 'Respuesta local',
      evidences: [],
      retainedEvidenceStoragePaths: [],
      version: 1,
      status: 'CONFLICT',
      createdAt: '2026-10-07T13:00:00Z',
      updatedAt: '2026-10-07T13:00:00Z',
      conflict: { ...criterion, evaluacion: 'C', version: 2 },
      error: 'La respuesta cambió.',
    }
    const wrapper = mount(TechnicianCriterionEditor, { props: { criterion: { ...criterion, evaluacion: 'NC' }, mutation, editable: true, syncing: false } })
    expect(wrapper.get('button[aria-label="Cumple"]').attributes('disabled')).toBeDefined()
    const actions = wrapper.findAll('.criterion-actions button')
    await actions[0]!.trigger('click')
    await actions[1]!.trigger('click')
    expect(wrapper.emitted('useRemote')).toHaveLength(1)
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
  it('keeps a photograph and offers retry if durable saving fails', async () => {
    const wrapper = mount(TechnicianCriterionEditor, {props:{criterion:{...criterion,evaluacion:'NC'},mutation:null,editable:true,syncing:false}})
    await wrapper.get('.criterion-details-toggle').trigger('click')
    const files=[new File(['photo'],'pending.jpg',{type:'image/jpeg'})]
    wrapper.getComponent(TechnicianEvidencePicker).vm.$emit('update:modelValue',files)
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(wrapper.text()).toContain('Escribe una observación para guardar las fotos.')
    await wrapper.get('textarea').setValue('Abertura visible')
    await wrapper.get('textarea').trigger('blur')
    expect(wrapper.emitted('save')).toBeUndefined()
    await wrapper.get('.criterion-details-save').trigger('click')
    expect(wrapper.getComponent(TechnicianEvidencePicker).props('disabled')).toBe(true)
    ;(wrapper.emitted('save')![0]![4] as (saved:boolean)=>void)(false)
    await wrapper.vm.$nextTick()
    expect(wrapper.getComponent(TechnicianEvidencePicker).props('modelValue')).toEqual(files)
    expect(wrapper.get('.criterion-details-save').text()).toBe('Guardar')
    expect(wrapper.get('.criterion-details-toggle').attributes('aria-expanded')).toBe('true')
  })
  it('clears a graded photo draft acknowledged by the parent without counting it twice', async () => {
    const files=[new File(['photo'],'pending.jpg',{type:'image/jpeg'})]
    const wrapper=mount(TechnicianCriterionEditor,{props:{criterion:{...criterion,evaluacion:'NC'},draftFiles:files,mutation:null,editable:true,syncing:false}})
    await wrapper.setProps({criterion:{...criterion,evaluacion:'NC',evidenciasLocalIds:[crypto.randomUUID()]},draftFiles:[]})
    expect(wrapper.getComponent(TechnicianEvidencePicker).props('modelValue')).toEqual([])
    expect(wrapper.get('.criterion-photo-count').text()).toBe('1/5')
  })

  it('includes the removal of an existing photo in the same explicit save', async () => {
    const first = 'services/photo-1.jpg'
    const second = 'services/photo-2.jpg'
    const wrapper = mount(TechnicianCriterionEditor, { props: {
      criterion: { ...criterion, evaluacion: 'C', observacion: 'Observación previa', evidenciasStoragePaths: [first, second] },
      mutation: null, editable: true, syncing: false,
    } })
    await wrapper.get('.criterion-details-toggle').trigger('click')
    await wrapper.findAll('button[aria-label="Quitar foto guardada"]')[0]!.trigger('click')
    expect(wrapper.get('.criterion-photo-count').text()).toBe('1/5')
    expect(wrapper.emitted('save')).toBeUndefined()
    await wrapper.get('.criterion-details-save').trigger('click')
    expect(wrapper.emitted('save')?.[0]?.slice(0, 4)).toEqual(['C', 'Observación previa', [], [second]])
  })
})
