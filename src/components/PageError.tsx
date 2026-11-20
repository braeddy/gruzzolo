import { Component, type ReactNode } from 'react'
import { Button } from './ui'
import { readSetting, writeSetting } from '../lib/storage'

// Quando una pagina si rompe mentre si disegna, React toglie tutto e resta solo lo sfondo: non si capisce
// cosa sia successo e non si può fare niente. Qui si ferma l'errore alla pagina: barra e menu restano, e si
// vede cosa non è andato con «Riprova».
//
// Il caso più comune è dopo una pubblicazione: l'app aperta da prima chiede il pezzo di una pagina che sul
// server non c'è più (le pagine si scaricano a richiesta, page() in App.tsx). Lì basta ricaricare, e lo si fa
// da soli, una volta: se il problema resta si mostra il messaggio invece di ricaricare all'infinito.

const reloadKey = 'gz-ricarica-pagina'

/** il pezzo di una pagina non si scarica: versione vecchia aperta dopo un aggiornamento, o niente rete */
export function isMissingChunk(error: unknown) {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  return /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Unable to preload CSS/i.test(text)
}

function reloadOnce() {
  const last = Number(readSetting(reloadKey) ?? 0)
  if (Date.now() - last < 30_000) return false
  writeSetting(reloadKey, String(Date.now()))
  location.reload()
  return true
}

export class PageError extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error }
  }

  componentDidCatch(error: unknown) {
    console.error('Pagina non disegnata:', error)
    if (isMissingChunk(error) && navigator.onLine) reloadOnce()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const missing = isMissingChunk(error)
    return (
      <div role="alert" className="mx-auto w-full max-w-xl flex-1 px-4 pt-safe pb-28">
        <div className="mt-16 rounded-2xl bg-card p-5">
          <p className="text-lg font-semibold">Questa pagina non si è aperta</p>
          <p className="mt-1 text-base text-muted">
            {missing
              ? navigator.onLine
                ? 'C’è una versione nuova dell’app: ricarica per aprirla.'
                : 'Serve la rete per scaricare questa pagina la prima volta.'
              : 'Qualcosa è andato storto. Riprova; se succede ancora, manda questo messaggio a chi segue l’app:'}
          </p>
          {!missing && <p className="mt-3 rounded-xl bg-bad-soft p-3 font-mono text-sm break-words text-bad-ink">{error instanceof Error ? error.message : String(error)}</p>}
          <Button className="mt-4 w-full" onClick={() => (missing ? location.reload() : this.setState({ error: null }))}>
            {missing ? 'Ricarica' : 'Riprova'}
          </Button>
        </div>
      </div>
    )
  }
}
