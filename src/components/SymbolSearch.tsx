import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { searchSymbols, typeLabels, type SearchResult } from '../lib/markets'

/** cerca un titolo per nome, sigla o ISIN (es. "vwce", "apple", "bitcoin", "IE00BK5BQT80") */
export function SymbolSearch({ onPick, autoFocus }: { onPick: (r: SearchResult) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const text = q.trim()
    if (text.length < 2) {
      setResults([])
      return
    }
    let alive = true
    const id = setTimeout(() => {
      setState('loading')
      searchSymbols(text)
        .then((r) => {
          if (!alive) return
          setResults(r)
          setState('idle')
        })
        .catch((e: Error) => {
          if (!alive) return
          setMessage(e.message)
          setState('error')
        })
    }, 350)
    return () => {
      alive = false
      clearTimeout(id)
    }
  }, [q])

  return (
    <div>
      <label className="flex h-12 items-center gap-2 rounded-xl border border-line bg-card px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
        <Search className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus={autoFocus}
          placeholder="Nome, sigla o ISIN (es. VWCE, Apple, Bitcoin)"
          aria-label="Cerca un titolo"
          className="min-w-0 flex-1 bg-transparent text-base outline-none"
        />
      </label>
      {state === 'loading' && <p className="mt-2 px-1 text-sm text-muted">Cerco…</p>}
      {state === 'error' && <p className="mt-2 px-1 text-sm text-bad-ink">{message}</p>}
      {state === 'idle' && q.trim().length >= 2 && results.length === 0 && (
        <p className="mt-2 px-1 text-sm text-muted">Nessun risultato. Prova con la sigla (es. SWDA) o il nome dell’emittente (iShares, Vanguard…).</p>
      )}
      {results.length > 0 && (
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {results.map((r) => (
            <li key={r.symbol}>
              <button type="button" onClick={() => onPick(r)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-fill/60 active:bg-fill">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{r.name}</span>
                  <span className="block truncate text-sm text-muted">
                    {r.symbol} · {typeLabels[r.type] ?? r.type}
                    {r.exchange ? ` · ${r.exchange}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 px-1 text-sm text-muted">Per gli ETF scegli la borsa dove li compri (Milano, Xetra…): i prezzi sono in euro.</p>
    </div>
  )
}
