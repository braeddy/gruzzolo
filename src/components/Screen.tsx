import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ChevronLeft, X } from 'lucide-react'
import { ProfileButton } from './ProfileButton'

type Props = {
  /** titolo della pagina */
  title?: ReactNode
  /** sottotitolo piccolo sotto al titolo (solo pagine principali) */
  subtitle?: ReactNode
  /** pagina a cui tornare: se c'è, la pagina è una "sottopagina" con freccia indietro e titolo piccolo */
  back?: string
  /** pulsanti a destra nella barra */
  right?: ReactNode
  /** a sinistra nella barra, solo nelle sezioni principali (nel Mese il nome dell'app, come nella barra laterale del computer) */
  left?: ReactNode
  /** contenuto largo (cruscotti); senza, la colonna è stretta come un modulo */
  wide?: boolean
  children: ReactNode
}

/** dentro un foglio che sale dal basso (vedi Sheet.tsx): la barra ha la «X» per chiudere invece della freccia */
export const SheetContext = createContext<{
  dismiss: () => void
  titleId: string
  /** il modulo sta ancora caricando: il foglio aspetta a salire (restituisce la funzione da chiamare quando è pronto) */
  hold: () => () => void
} | null>(null)

// Struttura comune delle pagine, come nelle app di iOS 26:
//  - in alto una barra senza fondo, con i pulsanti tondi di vetro; i contenuti che ci passano sotto sfumano
//  - nelle sezioni principali il titolo grande sta sotto la barra e, scorrendo, si rimpicciolisce al centro della barra
//  - nelle sottopagine e nei fogli il titolo è piccolo al centro
export function Screen({ title, subtitle, back, right, left, wide, children }: Props) {
  const navigate = useNavigate()
  const location = useLocation()
  const sheet = useContext(SheetContext)
  const width = wide ? 'max-w-6xl' : 'max-w-2xl'
  const big = !back && !sheet
  const bar = useRef<HTMLElement>(null)
  const heading = useRef<HTMLDivElement>(null)
  // il titolo grande è uscito da sotto la barra: compare quello piccolo
  const [compact, setCompact] = useState(false)
  // i contenuti passano sotto la barra: compare il velo che li sfuma (in cima si vede la sfumatura dello sfondo, intera)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const el = bar.current
    if (!el) return
    const box = el.closest<HTMLElement>('[data-sheet-scroll]')
    const check = () => setScrolled((box ? box.scrollTop : window.scrollY) > 2)
    check()
    const target: HTMLElement | Window = box ?? window
    target.addEventListener('scroll', check, { passive: true })
    return () => target.removeEventListener('scroll', check)
  }, [])

  useEffect(() => {
    if (!big || !heading.current || !bar.current || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting), { rootMargin: `-${bar.current.offsetHeight}px 0px 0px 0px` })
    io.observe(heading.current)
    return () => io.disconnect()
  }, [big])

  function goBack() {
    if (sheet) return sheet.dismiss()
    // 'default' indica la prima pagina aperta: non c'è una pagina precedente dell'app
    if (location.key === 'default' && back) navigate(back, { replace: true })
    else navigate(-1)
  }

  const leading = sheet ? (
    <button type="button" onClick={goBack} aria-label="Chiudi" className={iconButtonClass}>
      <X className="size-5" strokeWidth={2.2} />
    </button>
  ) : back ? (
    <button type="button" onClick={goBack} aria-label="Indietro" className={iconButtonClass}>
      <ChevronLeft className="size-6" strokeWidth={2.2} />
    </button>
  ) : (
    left ?? null
  )

  return (
    <>
      <header ref={bar} data-scrolled={scrolled || undefined} className={`edge-top sticky top-0 z-20 ${sheet ? '' : 'pt-safe'}`}>
        {sheet && <span aria-hidden="true" className="mx-auto block h-[5px] w-9 translate-y-1.5 rounded-full bg-ink/20 lg:hidden" />}
        <div className={`mx-auto grid min-h-15 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 px-3 lg:px-6 ${width}`}>
          <div className="flex justify-start">{leading}</div>
          {big ? (
            <p
              aria-hidden="true"
              className={`truncate text-[1.0625rem] font-semibold transition-[opacity,transform] duration-300 ease-soft ${compact ? 'opacity-100' : 'translate-y-1 opacity-0'}`}
            >
              {title}
            </p>
          ) : (
            <h1 id={sheet?.titleId} className="truncate text-center text-[1.0625rem] font-semibold">
              {title}
            </h1>
          )}
          <div className="flex items-center justify-end gap-2">
            {right}
            {/* nelle sezioni principali, sempre per ultimo: il tuo profilo (sul computer sta nella barra laterale) */}
            {big && (
              <span className="lg:hidden">
                <ProfileButton />
              </span>
            )}
          </div>
        </div>
      </header>
      {big && (
        <div ref={heading} className={`mx-auto w-full px-5 pb-2 lg:px-6 ${width}`}>
          <h1 className="text-[2.125rem] leading-tight font-extrabold tracking-[-0.025em] text-balance">{title}</h1>
          {subtitle && <p className="text-base text-muted">{subtitle}</p>}
        </div>
      )}
      <main className={`mx-auto w-full flex-1 px-4 pt-2 lg:px-6 ${sheet ? 'pb-[calc(env(safe-area-inset-bottom)+2rem)]' : 'pb-6'} ${width}`}>{children}</main>
    </>
  )
}

/** pulsante tondo di vetro della barra in alto (indietro, impostazioni, frecce del mese, ...) */
export const iconButtonClass =
  'glass relative grid size-11 shrink-0 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90 disabled:pointer-events-none disabled:opacity-40'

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
