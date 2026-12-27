import { useEffect, useState } from 'react'
import { fetchParentLineBinding, type ParentLineBinding } from '../lib/social-auth'

type BindingListener = (parentId: string, binding: ParentLineBinding | null) => void

const listeners = new Set<BindingListener>()

export function notifyParentLineBindingChanged(parentId: string, binding: ParentLineBinding | null): void {
  for (const listener of listeners) {
    listener(parentId, binding)
  }
}

export function isLineBindingConnectedAndFriend(binding: ParentLineBinding | null): boolean {
  return Boolean(binding && binding.is_friend && !binding.unfollowed_at)
}

export type UseParentLineBindingResult = {
  binding: ParentLineBinding | null
  failed: boolean
  retry: () => void
  loading: boolean
  isConnectedAndFriend: boolean
  setBinding: (next: ParentLineBinding | null) => void
}

export function useParentLineBinding(
  parentId: string | null | undefined,
  initialBound?: boolean,
): UseParentLineBindingResult {
  const skipFetch = !parentId || initialBound !== undefined
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const [binding, setBindingState] = useState<ParentLineBinding | null>(null)
  const [loading, setLoading] = useState(!skipFetch)

  useEffect(() => {
    if (skipFetch || !parentId) {
      setLoading(false)
      return
    }

    let active = true
    setFailed(false)
    setLoading(true)

    void fetchParentLineBinding(parentId).then((row) => {
      if (!active) return
      setBindingState(row)
    }).catch(() => {
      if (active) setFailed(true)
    }).finally(() => {
      if (!active) return
      setLoading(false)
    })

    const handleChange: BindingListener = (changedParentId, nextBinding) => {
      if (changedParentId !== parentId) return
      active = false
      setFailed(false)
      setBindingState(nextBinding)
      setLoading(false)
    }
    listeners.add(handleChange)

    return () => {
      active = false
      listeners.delete(handleChange)
    }
  }, [parentId, skipFetch, attempt])

  const setBinding = (next: ParentLineBinding | null) => {
    setBindingState(next)
    if (parentId) {
      notifyParentLineBindingChanged(parentId, next)
    }
  }

  const isConnectedAndFriend = initialBound !== undefined
    ? Boolean(initialBound)
    : isLineBindingConnectedAndFriend(binding)

  return {
    binding,
    failed: !skipFetch && failed,
    retry: () => setAttempt(n => n + 1),
    loading: skipFetch ? false : loading,
    isConnectedAndFriend,
    setBinding,
  }
}
