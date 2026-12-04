import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PromptInput } from './PromptInput'

afterEach(() => {
  cleanup()
})

function renderInput(disabled = false) {
  const onSubmit = vi.fn<(text: string) => void>()
  render(<PromptInput disabled={disabled} onSubmit={onSubmit} />)
  return { onSubmit }
}

describe('PromptInput', () => {
  it('submits trimmed text on Enter and clears the field', () => {
    const { onSubmit } = renderInput()
    const prompt = screen.getByLabelText('Prompt')
    fireEvent.change(prompt, { target: { value: '  hello  ' } })
    fireEvent.keyDown(prompt, { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith('hello')
    expect(prompt).toHaveValue('')
  })

  it('adds a new line on Shift+Enter and ignores other keys', () => {
    const { onSubmit } = renderInput()
    const prompt = screen.getByLabelText('Prompt')
    fireEvent.change(prompt, { target: { value: 'hello' } })
    prompt.focus()
    ;(prompt as HTMLTextAreaElement).setSelectionRange(5, 5)
    fireEvent.keyDown(prompt, { key: 'a' })
    fireEvent.keyDown(prompt, { key: 'Enter', shiftKey: true })
    expect(onSubmit).not.toHaveBeenCalled()
    expect(prompt).toHaveValue('hello\n')
  })

  it('does not submit an empty prompt', () => {
    const { onSubmit } = renderInput()
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    fireEvent.keyDown(screen.getByLabelText('Prompt'), { key: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('submits from the Send button', () => {
    const { onSubmit } = renderInput()
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(onSubmit).toHaveBeenCalledWith('hello')
  })

  it('is disabled while a run is in progress', () => {
    const onSubmit = vi.fn<(text: string) => void>()
    const view = render(<PromptInput disabled={false} onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'hello' } })
    view.rerender(<PromptInput disabled onSubmit={onSubmit} />)
    const prompt = screen.getByLabelText('Prompt')
    expect(prompt).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    fireEvent.keyDown(prompt, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
