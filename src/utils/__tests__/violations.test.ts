import { describe, expect, test } from 'bun:test'
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios'
import { fieldErrors } from '@/utils/violations'

function httpError(status: number, data: unknown): AxiosError {
  const config = { headers: new AxiosHeaders() }
  const response = { status, statusText: '', headers: {}, config, data } as AxiosResponse
  return new AxiosError('failed', undefined, config, undefined, response)
}

describe('fieldErrors', () => {
  test('maps validation errors to form fields', () => {
    const error = httpError(422, {
      message: 'Validation failed.',
      errors: { groupId: ['Service group not found.', 'Second.'] },
    })

    expect(fieldErrors(error, ['name', 'groupId'])).toEqual([
      { name: 'groupId', message: 'Service group not found.' },
    ])
  })

  test('leaves out errors of fields the form does not have', () => {
    const error = httpError(422, { errors: { other: ['Wrong.'] } })

    expect(fieldErrors(error, ['name'])).toEqual([])
  })

  test('maps an aliased property path to its form field', () => {
    const error = httpError(422, { errors: { plainPassword: ['Too short.'] } })

    expect(fieldErrors(error, ['newPassword'], { plainPassword: 'newPassword' })).toEqual([
      { name: 'newPassword', message: 'Too short.' },
    ])
  })

  test.each([
    ['another status', httpError(500, { errors: { name: ['x'] } })],
    ['no errors', httpError(422, { message: 'nope' })],
    ['an HTML body', httpError(422, '<html></html>')],
    ['a network error', new AxiosError('Network Error')],
    ['another error', new Error('x')],
  ])('is empty for %s', (_, error) => {
    expect(fieldErrors(error, ['name'])).toEqual([])
  })
})
