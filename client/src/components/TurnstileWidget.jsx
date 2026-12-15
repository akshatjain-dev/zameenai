import { useEffect, useRef } from 'react'

const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)

  return new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-zameen-turnstile]')
    if (!script) {
      script = document.createElement('script')
      script.src = scriptUrl
      script.async = true
      script.defer = true
      script.dataset.zameenTurnstile = 'true'
      document.head.appendChild(script)
    }

    script.addEventListener('load', () => resolve(window.turnstile), { once: true })
    script.addEventListener('error', () => reject(new Error('Turnstile could not be loaded.')), { once: true })
  })
}

export default function TurnstileWidget({ siteKey, onToken, onError, resetCount }) {
  const containerRef = useRef(null)
  const widgetIdRef = useRef(null)
  const callbacksRef = useRef({ onToken, onError })

  useEffect(() => {
    callbacksRef.current = { onToken, onError }
  }, [onToken, onError])

  useEffect(() => {
    if (!siteKey) return undefined

    let disposed = false
    loadTurnstile()
      .then((turnstile) => {
        if (disposed || !containerRef.current) return
        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action: 'lead_submission',
          callback: (token) => callbacksRef.current.onToken(token),
          'expired-callback': () => callbacksRef.current.onToken(''),
          'error-callback': () => {
            callbacksRef.current.onToken('')
            callbacksRef.current.onError('Human verification could not be completed. Please retry.')
          },
        })
      })
      .catch(() => {
        if (!disposed) callbacksRef.current.onError('Human verification is unavailable. Please try again later.')
      })

    return () => {
      disposed = true
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
  }, [siteKey])

  useEffect(() => {
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current)
    }
  }, [resetCount])

  return <div ref={containerRef} aria-label="Human verification" />
}
