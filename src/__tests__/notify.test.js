import { describe, it, expect, vi, afterEach } from 'vitest'
import { notify } from '../utils/notify.js'

afterEach(() => vi.unstubAllGlobals())

describe('notify', () => {
  it('uses the service worker when one is registered', async () => {
    const showNotification = vi.fn()
    vi.stubGlobal('window', { Notification: {} })
    vi.stubGlobal('Notification', { permission: 'granted' })
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ showNotification }) } })
    expect(await notify('T', 'B', 'k')).toBe(true)
    expect(showNotification).toHaveBeenCalledWith('T', { body: 'B', tag: 'k' })
  })

  it('reports failure instead of throwing when the platform refuses', async () => {
    vi.stubGlobal('window', { Notification: {} })
    vi.stubGlobal('Notification', Object.assign(function () { throw new TypeError('Illegal constructor') }, { permission: 'granted' }))
    vi.stubGlobal('navigator', {})
    expect(await notify('T', 'B')).toBe(false)
  })

  it('does nothing without permission', async () => {
    vi.stubGlobal('window', { Notification: {} })
    vi.stubGlobal('Notification', { permission: 'denied' })
    expect(await notify('T', 'B')).toBe(false)
  })
})
