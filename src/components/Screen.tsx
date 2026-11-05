import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ChevronLeft } from 'lucide-react'

type Props = {
  /** titolo della pagina */
  title?: ReactNode
  /** sottotitolo piccolo sotto al titolo (solo pagine principali) */
  subtitle?: ReactNode
  /** pagina a cui tornare: se c'è, la pagina è una "sottopagina" con freccia indietro e titolo piccolo */
  back?: string
  /** pulsanti a destra nella barra */
  right?: ReactNode
  /** contenuto largo (cruscotti); senza, la colonna è stretta come un modulo */
  wide?: boolean
  children: ReactNode
}

// Struttura comune delle pagine: barra in alto (titolo grande nelle sezioni, piccolo nelle sottopagine) e contenuto
export function Screen({ title, subtitle, back, right, wide, children }: Props) {
  const navigate = useNavigate()
  const location = useLocation()
  const width = wide ? 'max-w-6xl' : 'max-w-2xl'

  function goBack() {
    // 'default' indica la prima pagina aperta: non c'è una pagina precedente dell'app
    if (location.key === 'default' && back) navigate(back, { replace: true })
    else navigate(-1)
  }

  return (
    <>
      <header className="sticky top-0 z-20 bg-canvas/90 pt-safe backdrop-blur-md">
        <div className={`mx-auto flex min-h-14 items-center gap-1 px-2 lg:px-6 ${width}`}>
          {back ? (
            <>
              <button type="button" onClick={goBack} aria-label="Indietro" className={iconButtonClass}>
                <ChevronLeft className="size-6" strokeWidth={2} />
              </button>
              <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-2 pt-2 pb-1 lg:px-0 lg:pt-5">
              <h1 className="truncate text-[1.875rem] leading-tight font-extrabold tracking-tight">{title}</h1>
              {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
            </div>
          )}
          {right && <div className="flex shrink-0 items-center">{right}</div>}
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 px-4 pt-2 pb-6 lg:px-6 ${width}`}>{children}</main>
    </>
  )
}

export const iconButtonClass = 'relative grid size-11 place-items-center rounded-full text-ink hover:bg-ink/[.05] active:bg-ink/[.07]'

export function HeaderLink({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <Link to={to} aria-label={label} title={label} className={iconButtonClass}>
      {children}
    </Link>
  )
}

export function HeaderButton({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={iconButtonClass}>
      {children}
    </button>
  )
}
