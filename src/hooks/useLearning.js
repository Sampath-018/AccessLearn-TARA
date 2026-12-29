import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { refreshLearning } from '../store'

export function useLearning(active = true) {
  const dispatch = useDispatch(),
    data = useSelector((state) => state.learning)
  useEffect(() => {
    if (active) dispatch(refreshLearning())
  }, [active, dispatch])
  return {
    ...data,
    loading: active && ['idle', 'loading'].includes(data.status),
    reload: () => dispatch(refreshLearning()),
    refresh: () => dispatch(refreshLearning()).unwrap(),
  }
}
