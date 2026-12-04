import { describe, expect, it } from 'vitest'

import cardFixture from '../../../../packages/shared/fixtures/a2ui-card.jsonl?raw'
import formFixture from '../../../../packages/shared/fixtures/a2ui-form.jsonl?raw'
import updateFixture from '../../../../packages/shared/fixtures/surface-update.jsonl?raw'

import { A2UIMessageRouter, readA2uiOperations, type A2uiOperation } from './A2UIMessageRouter'

function eventsIn(jsonl: string): unknown[] {
  return jsonl
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as unknown)
}

function feed(router: A2UIMessageRouter, jsonl: string): void {
  for (const event of eventsIn(jsonl)) {
    router.ingest(event)
  }
}

function snapshot(operations: A2uiOperation[], messageId = 'a2ui-surface-1') {
  return {
    type: 'ACTIVITY_SNAPSHOT',
    messageId,
    activityType: 'a2ui-surface',
    replace: true,
    content: { a2ui_operations: operations },
  }
}

function create(surfaceId: string): A2uiOperation {
  return {
    version: '1.0',
    createSurface: {
      surfaceId,
      catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
    },
  }
}

describe('A2UIMessageRouter', () => {
  it('groups the card and form fixtures by surface id', () => {
    const card = new A2UIMessageRouter()
    feed(card, cardFixture)
    expect(card.surfaces().map((surface) => surface.surfaceId)).toEqual(['order-card'])
    expect(JSON.stringify(card.surfaces()[0]?.operations)).toContain('"component":"Card"')
    expect(JSON.stringify(card.surfaces()[0]?.operations)).toContain('Order 1042')

    const form = new A2UIMessageRouter()
    feed(form, formFixture)
    expect(form.surfaces().map((surface) => surface.surfaceId)).toEqual(['contact-form'])
    expect(JSON.stringify(form.surfaces()[0]?.operations)).toContain('"component":"TextField"')
  })

  it('keeps arrival order and replaces a surface in place', () => {
    const router = new A2UIMessageRouter()
    feed(router, updateFixture)
    expect(router.surfaces()).toHaveLength(1)
    expect(router.surfaces()[0]?.surfaceId).toBe('order-card')
    expect(JSON.stringify(router.surfaces()[0]?.operations)).toContain('Shipped')
    expect(JSON.stringify(router.surfaces()[0]?.operations)).not.toContain('Preparing')

    router.ingest(
      snapshot([
        create('second'),
        {
          version: '1.0',
          updateComponents: {
            surfaceId: 'second',
            components: [{ id: 'root', component: 'List' }],
          },
        },
      ]),
    )
    router.ingest(
      snapshot([
        create('order-card'),
        {
          version: '1.0',
          updateDataModel: { surfaceId: 'order-card', value: { status: 'Delivered' } },
        },
      ]),
    )
    expect(router.surfaces().map((surface) => surface.surfaceId)).toEqual(['order-card', 'second'])
    expect(JSON.stringify(router.surfaces()[0]?.operations)).toContain('Delivered')
  })

  it('deletes a surface, then lets a later operation recreate it', () => {
    const router = new A2UIMessageRouter()
    router.ingest(snapshot([create('order-card'), create('extra')]))
    router.ingest(snapshot([{ version: '1.0', deleteSurface: { surfaceId: 'order-card' } }]))
    expect(router.surfaces().map((surface) => surface.surfaceId)).toEqual(['extra'])
    router.ingest(
      snapshot([
        { version: '1.0', deleteSurface: { surfaceId: 'extra' } },
        create('extra'),
        {
          version: '1.0',
          updateDataModel: { surfaceId: 'extra', path: '/', value: { status: 'Back' } },
        },
      ]),
    )
    expect(router.surfaces()).toHaveLength(1)
    expect(router.surfaces()[0]?.surfaceId).toBe('extra')
    expect(JSON.stringify(router.surfaces()[0]?.operations)).toContain('Back')
    router.reset()
    expect(router.surfaces()).toEqual([])
  })

  it('ignores events that are not an a2ui surface snapshot', () => {
    const router = new A2UIMessageRouter()
    router.ingest(snapshot([create('order-card')]))
    const ignored: unknown[] = [
      null,
      'nope',
      [],
      { type: 'TEXT_MESSAGE_CONTENT', delta: 'Hi' },
      { type: 'ACTIVITY_SNAPSHOT', activityType: 'other' },
      { type: 'ACTIVITY_SNAPSHOT', activityType: 'a2ui-surface' },
      { type: 'ACTIVITY_SNAPSHOT', activityType: 'a2ui-surface', content: null },
      { type: 'ACTIVITY_SNAPSHOT', activityType: 'a2ui-surface', content: [] },
      { type: 'ACTIVITY_SNAPSHOT', activityType: 'a2ui-surface', content: { a2ui_operations: {} } },
    ]
    for (const event of ignored) {
      expect(router.ingest(event)).toBeNull()
    }
    expect(readA2uiOperations(ignored[0])).toBeNull()
    router.ingest(
      snapshot([
        null,
        { version: '1.0', createSurface: 'order-card' },
        { version: '1.0', createSurface: { surfaceId: '' } },
        { version: '1.0', createSurface: { surfaceId: 4 } },
        { version: '1.0', updateComponents: { surfaceId: 'order-card', components: 'title' } },
        create('order-card'),
      ] as unknown as A2uiOperation[]),
    )
    expect(router.surfaces()).toHaveLength(1)
    router.ingest(snapshot([]))
    expect(router.surfaces()).toHaveLength(1)
  })
})
