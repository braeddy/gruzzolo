import { useId, useState } from 'react'
import { Search } from 'lucide-react'
import { typeLabel, useSymbolSearch, type FoundSymbol } from '../lib/markets'

/**
 * Cerca un titolo per nome, sigla o ISIN: chi non lo trova va avanti lo stesso, scrivendo il valore a mano.
 * Con `browse` è la barra in cima agli investimenti: apre la pagina del titolo, quindi niente frasi del modulo.
 */
export function SymbolSearch({ onPick, browse }: { onPick: (s: FoundSymbol) => void; browse?: boolean }) {
  const id = useId()
  const [text, setText] = useState('')
  const { active, loading, results, error } = useSymbolSearch(text)
  return (
    <div>
      <label htmlFor={id} className={browse ? 'sr-only' : 'mb-1.5 block text-base font-semibold'}>
        {browse ? 'Cerca un titolo' : 'Cerca il titolo'}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute inset-y-0 left-4 my-auto size-5 text-muted" aria-hidden="true" />
        <input
          id={id}
          type="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={(e) => setText(e.target.value)}
          // «Invio» qui cerca, non salva il modulo
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          placeholder={browse ? 'Cerca un titolo' : 'Nome, sigla o ISIN (VWCE, Apple…)'}
          className={`h-12 w-full border pr-4 pl-11 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 ${browse ? 'rounded-full border-transparent bg-card' : 'rounded-xl border-line bg-field'}`}
        />
      </div>
      {active && (
        <div className="mt-2" aria-live="polite">
          {loading && <p className="px-1 py-2 text-base text-muted">Cerco…</p>}
          {!loading && error && <p className="px-1 py-2 text-base text-bad-ink">{error}</p>}
          {!loading && !error && results.length === 0 && (
            <p className="px-1 py-2 text-base text-muted">{browse ? 'Nessun risultato. Prova con la sigla.' : 'Nessun risultato. Prova con la sigla, oppure vai avanti: il valore lo scrivi tu.'}</p>
          )}
          {!loading && results.length > 0 && (
            <>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {results.map((r) => (
                  <li key={r.symbol}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(r)
                        setText('')
                      }}
                      className="flex min-h-14 w-full flex-col justify-center px-4 py-2.5 text-left hover:bg-fill/60 active:bg-fill"
                    >
                      <span className="text-base font-semibold">{r.name}</span>
                      <span className="text-sm text-muted">{[r.symbol, typeLabel(r.type), r.exchange].filter(Boolean).join(' · ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 px-1 text-sm text-muted">Lo stesso ETF sta in più borse: {browse ? 'guarda' : 'scegli'} quella dove lo compri (Milano, Xetra…).</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
