import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { Wordmark } from './Logo'

type Props = {
  /** Titolo al centro; senza titolo la barra mostra il logo scritto a sinistra */
  title?: ReactNode
  /** Pagina a cui tornare se questa è stata aperta direttamente (es. da un link) */
  back?: string
  /** Pulsanti a destra nella barra */
  right?: ReactNode
  /** titolo a sinistra in grassetto, come il nome utente nel profilo di Instagram */
  leftTitle?: boolean
  children: ReactNode
}

// Struttura comune delle pagine: barra bianca in alto, stile Instagram, e contenuto
export function Screen({ title, back, right, leftTitle, children }: Props) {
  const navigate = useNavigate()
  const location = useLocation()

  function goBack() {
    // 'default' indica la prima pagina aperta: non c'è una pagina precedente dell'app
    if (location.key === 'default' && back) navigate(back, { replace: true })
    else navigate(-1)
  }

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-black/[.06] bg-white/90 pt-safe backdrop-blur-md">
        <div className="relative mx-auto flex h-12 max-w-xl items-center px-2">
          {back && (
            <button type="button" onClick={goBack} aria-label="Indietro" className={iconButtonClass}>
              <ChevronLeft className="size-7" strokeWidth={1.8} />
            </button>
          )}
          {title === undefined ? (
            <h1 className="px-2">
              <Wordmark className="text-[28px]" />
            </h1>
          ) : leftTitle ? (
            <h1 className="truncate px-2 text-[22px] font-bold tracking-tight">{title}</h1>
          ) : (
            <h1 className="pointer-events-none absolute inset-x-24 truncate text-center text-[17px] font-semibold">{title}</h1>
          )}
          <div className="ml-auto flex items-center">{right}</div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-4">{children}</main>
    </>
  )
}

export const iconButtonClass = 'relative grid size-10 place-items-center rounded-full text-ink active:bg-black/[.05]'

export function HeaderLink({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <Link to={to} aria-label={label} className={iconButtonClass}>
      {children}
    </Link>
  )
}

export function HeaderButton({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={iconButtonClass}>
      {children}
    </button>
  )
}
