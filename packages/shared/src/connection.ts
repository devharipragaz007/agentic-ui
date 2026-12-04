import { z } from 'zod'

export const CONNECTION_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const

export const ConnectionMethodSchema = z.enum(CONNECTION_METHODS, {
  errorMap: () => ({ message: 'Choose a request method' }),
})

export const ConnectionHeaderSchema = z.object({
  key: z.string().trim().min(1, 'Enter a header name'),
  value: z.string(),
})

const connectionHeadersSchema = z.array(ConnectionHeaderSchema).superRefine((headers, context) => {
  const seen = new Set<string>()
  for (const header of headers) {
    if (seen.has(header.key)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Header names must be unique',
      })
      return
    }
    seen.add(header.key)
  }
})

export const ConnectionSchema = z.object({
  id: z.string().trim().min(1, 'Enter an id'),
  name: z.string().trim().min(1, 'Enter a name'),
  type: z.enum(['agui-direct', 'bridge']),
  url: z.string().trim().url('Enter a valid URL'),
  method: ConnectionMethodSchema.default('POST'),
  headers: connectionHeadersSchema.optional(),
  agentId: z.string().trim().min(1, 'Enter an agent id').optional(),
})

export type ConnectionHeader = z.infer<typeof ConnectionHeaderSchema>
export type ConnectionMethod = z.infer<typeof ConnectionMethodSchema>
export type Connection = z.infer<typeof ConnectionSchema>
export type ConnectionType = Connection['type']
