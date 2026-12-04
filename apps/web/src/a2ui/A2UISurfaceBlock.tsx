import { A2uiSurface, type ReactCatalogComponent } from '@a2ui/react'
import { MessageProcessor, type SurfaceModel } from '@a2ui/web_core'
import { useEffect, useRef, useState } from 'react'

import type { A2uiOperation } from './A2UIMessageRouter'
import { appCatalog, installA2uiTheme } from './catalog'
import { focusForm } from './focusField'
import { surfaceHasTextField } from './surfaceText'
import { useA2uiScheme } from './useA2uiScheme'
import './a2ui.css'

type A2UISurfaceBlockProps = {
  surfaceId: string
  operations: readonly A2uiOperation[]
}

function asReactSurface(
  surface: SurfaceModel | undefined,
): SurfaceModel<ReactCatalogComponent> | null {
  if (surface === undefined) {
    return null
  }
  // derive() widens the catalog entry type. The registered entries are the basic
  // catalog web components, which A2uiSurface renders.
  return surface as unknown as SurfaceModel<ReactCatalogComponent>
}

export function A2UISurfaceBlock({ surfaceId, operations }: A2UISurfaceBlockProps) {
  const scheme = useA2uiScheme()
  const hostRef = useRef<HTMLDivElement>(null)
  const isForm = surfaceHasTextField(operations)
  const [model, setModel] = useState<SurfaceModel<ReactCatalogComponent> | null>(null)

  useEffect(() => {
    installA2uiTheme()
    const processor = new MessageProcessor([appCatalog])
    processor.processMessages(operations)
    setModel(asReactSurface(processor.getSurface(surfaceId)))
    return () => {
      processor.dispose()
    }
  }, [operations, surfaceId])

  useEffect(() => {
    focusForm(hostRef.current, isForm && model !== null)
  }, [isForm, model])

  return (
    <div
      ref={hostRef}
      className={`a2ui-surface a2ui-${scheme}`}
      data-surface-id={surfaceId}
      data-scheme={scheme}
    >
      {model === null ? null : <A2uiSurface surface={model} />}
    </div>
  )
}
