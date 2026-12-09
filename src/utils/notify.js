// Shows a system notification. Goes through the service worker when there is
// one, because Android Chrome throws on `new Notification()`. `tag` stops two
// open tabs from showing the same reminder twice.
export async function notify(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, { body, tag })
    else new Notification(title, { body, tag })
    return true
  } catch {
    return false
  }
}

// Browsers ignore or silently deny permission prompts that are not tied to a
// click, so ask on the first interaction instead of on page load.
export function askPermissionOnFirstClick() {
  if (!('Notification' in window) || Notification.permission !== 'default') return
  const ask = () => Notification.requestPermission().catch(() => {})
  // 'click', not 'pointerdown': a touch pointerdown does not count as a user gesture on mobile.
  document.addEventListener('click', ask, { once: true })
}
