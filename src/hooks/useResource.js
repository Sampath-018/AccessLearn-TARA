import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
const empty = { data: null, error: '', loading: true }
export function useResource(path) {
  const [state, setState] = useState(empty)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const update = (result) => {
      if (!controller.signal.aborted) setState({ path, revision, loading: false, ...result })
    }
    api(path, { signal: controller.signal })
      .then((data) => update({ data, error: '' }))
      .catch((e) => update({ data: null, error: e.message }))
    return () => controller.abort()
  }, [path, revision])
  // A different lesson can reuse the same component. Never expose the last
  // lesson with a new ID, even while React is waiting to run the next effect.
  const current = state.path === path && state.revision === revision
  return {
    ...(current ? state : { ...empty, loading: !!path }),
    reload: useCallback(() => setRevision((r) => r + 1), []),
  }
}
