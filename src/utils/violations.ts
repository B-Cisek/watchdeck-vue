import { isAxiosError } from 'axios'

/** The API's 422 body: messages keyed by property path. */
interface ValidationBody {
  errors?: Record<string, string[]>
}

/**
 * Validation errors from the API (422) for the given form fields; empty for any other error.
 * `aliases` maps an API property path to the form field it belongs to, when the two differ.
 */
export function fieldErrors<F extends string>(
  error: unknown,
  fields: readonly F[],
  aliases: Partial<Record<string, F>> = {},
): { name: F; message: string }[] {
  if (!isAxiosError<ValidationBody | undefined>(error) || error.response?.status !== 422) {
    return []
  }

  const errors = error.response.data?.errors
  if (!errors || typeof errors !== 'object') {
    return []
  }

  return Object.entries(errors).flatMap(([path, messages]) => {
    const name = aliases[path] ?? fields.find((field) => field === path)
    const message = Array.isArray(messages) ? messages[0] : undefined
    return name && message ? [{ name, message }] : []
  })
}
