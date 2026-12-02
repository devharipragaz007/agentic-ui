import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import App from './App'

describe('App', () => {
  it('renders Agentic UI heading', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Agentic UI' })).toBeInTheDocument()
  })
})
