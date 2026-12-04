// jsdom's AbortSignal is not undici's AbortSignal, so passing it through to fetch throws.
// Listen for abort ourselves and call fetch without that signal.
export function fetchWithLocalAbort(url: string, requestInit: RequestInit): Promise<Response> {
  const { signal, ...rest } = requestInit
  if (signal?.aborted === true) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
  }
  const pending = fetch(url, rest)
  if (signal === undefined || signal === null) {
    return pending
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    pending.then(
      (response) => {
        signal.removeEventListener('abort', onAbort)
        signal.addEventListener(
          'abort',
          () => {
            cancelBody(response)
          },
          { once: true },
        )
        resolve(response)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(error instanceof Error ? error : new Error('The connection test failed.'))
      },
    )
  })
}

function cancelBody(response: Response): void {
  const body = response.body
  if (body === null) {
    return
  }
  void body.cancel().catch(() => undefined)
}
