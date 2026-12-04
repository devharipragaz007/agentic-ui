import { useState, type KeyboardEvent } from 'react'

type PromptInputProps = {
  disabled: boolean
  onSubmit: (text: string) => void
}

export function PromptInput({ disabled, onSubmit }: PromptInputProps) {
  const [value, setValue] = useState('')

  function submit() {
    const text = value.trim()
    if (text.length === 0 || disabled) {
      return
    }
    onSubmit(text)
    setValue('')
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (disabled) {
      return
    }
    if (event.key !== 'Enter') {
      return
    }
    event.preventDefault()
    if (event.shiftKey) {
      const start = event.currentTarget.selectionStart
      const end = event.currentTarget.selectionEnd
      setValue(`${value.slice(0, start)}\n${value.slice(end)}`)
      return
    }
    submit()
  }

  return (
    <div className="prompt">
      <textarea
        aria-label="Prompt"
        value={value}
        disabled={disabled}
        rows={3}
        onChange={(event) => {
          setValue(event.target.value)
        }}
        onKeyDown={handleKeyDown}
      />
      <button type="button" disabled={disabled || value.trim().length === 0} onClick={submit}>
        Send
      </button>
    </div>
  )
}
