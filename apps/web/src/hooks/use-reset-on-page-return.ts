import { useEffect, useRef } from 'react'

/**
 * Resets transient UI state (such as OAuth redirect loading indicators) when the
 * user cancels external authentication and navigates back via browser history/bfcache
 * or returns to the visible tab.
 */
export function useResetOnPageReturn(onReturn: () => void): void {
  const onReturnRef = useRef(onReturn)
  onReturnRef.current = onReturn

  useEffect(() => {
    function handlePageShow() {
      onReturnRef.current()
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        onReturnRef.current()
      }
    }

    window.addEventListener('pageshow', handlePageShow)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.removeEventListener('pageshow', handlePageShow)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])
}
