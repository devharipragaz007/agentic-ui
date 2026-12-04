import { describe, expect, it } from 'vitest'

import type { A2uiOperation } from './A2UIMessageRouter'
import {
  isSurfaceMessage,
  nextSurfaceAnnouncement,
  surfaceAnnouncement,
  surfaceHasTextField,
  type AnnouncedMessage,
} from './surfaceText'

const cardOps: A2uiOperation[] = [
  { version: '1.0', createSurface: { surfaceId: 'order-card' } },
  {
    version: '1.0',
    updateComponents: {
      surfaceId: 'order-card',
      components: [
        null,
        { id: 'title', component: 'Text', text: '' },
        { id: 'status', component: 'Text', text: { '@path': '/status' } },
        { id: 'title', component: 'Text', text: 'Order 1042' },
      ],
    },
  },
]

describe('surface text', () => {
  it('announces the first literal text and detects a text field', () => {
    expect(surfaceAnnouncement(cardOps)).toBe('New interface: Order 1042')
    expect(surfaceAnnouncement([{ version: '1.0', updateComponents: [] }])).toBe('New interface')
    expect(surfaceAnnouncement([])).toBe('New interface')
    expect(surfaceHasTextField(cardOps)).toBe(false)
    expect(
      surfaceHasTextField([
        {
          version: '1.0',
          updateComponents: {
            components: [{ component: 'Text' }, { component: 'TextField', label: 'Name' }],
          },
        },
      ]),
    ).toBe(true)
    expect(
      surfaceHasTextField([{ version: '1.0', updateComponents: { components: 'nope' } }]),
    ).toBe(false)
  })

  it('announces only surfaces that have not been announced', () => {
    const card: AnnouncedMessage = { surfaceId: 'order-card', operations: cardOps }
    const form: AnnouncedMessage = { surfaceId: 'contact-form' }
    expect(isSurfaceMessage({})).toBe(false)
    expect(isSurfaceMessage({ surfaceId: 'order-card' })).toBe(false)
    expect(isSurfaceMessage(card)).toBe(true)

    expect(nextSurfaceAnnouncement(new Set(), [{ surfaceId: undefined }])).toEqual({
      announced: new Set(),
      text: null,
    })
    const first = nextSurfaceAnnouncement(new Set(), [card, form])
    expect(first.text).toBe('New interface: Order 1042 New interface')
    expect(first.announced).toEqual(new Set(['order-card', 'contact-form']))
    expect(nextSurfaceAnnouncement(first.announced, [card])).toEqual({
      announced: new Set(['order-card']),
      text: null,
    })
    expect(nextSurfaceAnnouncement(first.announced, [])).toEqual({
      announced: new Set(),
      text: '',
    })
  })
})
