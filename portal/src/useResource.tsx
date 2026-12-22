import { useEffect, useState } from 'react'
import { explain } from './api'

type Resource<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; value: T }
export function useResource<T>(load: () => Promise<T>) {
  const [state, set] = useState<Resource<T>>({ status: 'loading' })
  const [attempt, next] = useState(0)
  useEffect(() => {
    let active = true
    set({ status: 'loading' })
    void load().then(value => { if (active) set({ status: 'ready', value }) })
      .catch(error => { if (active) set({ status: 'error', message: explain(error) }) })
    return () => { active = false }
  }, [attempt, load])
  const refresh = () => next(n => n + 1)
  if (state.status === 'ready') return { value: state.value, refresh, fallback: null }
  const fallback = state.status === 'loading' ? <div className="skeleton" role="status">Carregando…</div> : <section className="card">
    <p role="alert">{state.message}</p><button onClick={refresh}>Tentar novamente</button>
  </section>
  return { value: undefined, refresh, fallback }
}
