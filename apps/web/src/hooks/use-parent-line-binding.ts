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
  loading: boolean
  isConnectedAndFriend: boolean
  setBinding: (next: ParentLineBinding | null) => void
}

export function useParentLineBinding(
  parentId: string | null | undefined,
  initialBound?: boolean,
): UseParentLineBindingResult {
  const skipFetch = !parentId || initialBound !== undefined
  const [binding, setBindingState] = useState<ParentLineBinding | null>(null)
  const [loading, setLoading] = useState(!skipFetch)

  useEffect(() => {
    if (skipFetch || !parentId) {
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)

    void fetchParentLineBinding(parentId).then((row) => {
      if (!active) return
      setBindingState(row)
      setLoading(false)
    })

    const handleChange: BindingListener = (changedParentId, nextBinding) => {
      if (changedParentId !== parentId) return
      setBindingState(nextBinding)
      setLoading(false)
    }
    listeners.add(handleChange)

    return () => {
      active = false
      listeners.delete(handleChange)
    }
  }, [parentId, skipFetch])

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
    loading: skipFetch ? false : loading,
    isConnectedAndFriend,
    setBinding,
  }
}
