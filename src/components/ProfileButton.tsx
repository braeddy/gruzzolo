import { Link, NavLink } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Profile } from '../lib/db'
import { safePhoto } from '../lib/photo'
import { icons } from './icons'
import { iconButtonClass } from './Screen'

// Il tuo profilo: la porta per tutto quello che riguarda te e l'app (pagina /impostazioni).
// Al posto dell'ingranaggio: in alto a destra in ogni sezione e, sul computer, in fondo alla barra laterale.
// Quando arriverà il login sarà anche la porta dell'account.

/** nome e foto, letti da soli: leggere tutti i dati solo per un'iniziale sarebbe uno spreco */
export function useMe() {
  return useLiveQuery(async () => {
    const [profile, photo] = await db.settings.bulkGet(['profile', 'groupPhoto'])
    const name = ((profile?.value as Profile | undefined)?.name ?? '').trim()
    return { name, photo: safePhoto((photo?.value as string | null | undefined) ?? undefined) }
  })
}

const sizes = { sm: 'size-9 text-base', md: 'size-11 text-lg', lg: 'size-16 text-[1.75rem]' }

/** la tua foto, altrimenti l'iniziale, altrimenti la sagoma */
export function MeAvatar({ name, photo, size = 'md' }: { name: string; photo?: string; size?: keyof typeof sizes }) {
  if (photo) return <img src={photo} alt="" aria-hidden="true" draggable={false} className={`shrink-0 rounded-full bg-fill object-cover ${sizes[size]}`} />
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-brand-soft font-extrabold text-brand-ink uppercase ${sizes[size]}`}>
      {name.charAt(0) || <icons.profilo className="size-[55%]" strokeWidth={2} />}
    </span>
  )
}

/** il tasto tondo in alto a destra */
export function ProfileButton() {
  const me = useMe()
  return (
    <Link to="/impostazioni" aria-label="Profilo e impostazioni" title="Profilo" className={`${iconButtonClass} overflow-hidden p-0.5`}>
      <MeAvatar name={me?.name ?? ''} photo={me?.photo} size="sm" />
    </Link>
  )
}

/** sul computer: la tua scheda in fondo alla barra laterale */
export function ProfileSideLink() {
  const me = useMe()
  return (
    <NavLink
      to="/impostazioni"
      className={({ isActive }) => `flex min-h-14 items-center gap-3 rounded-full px-2 text-base font-semibold transition ${isActive ? 'bg-ink/[.07]' : 'hover:bg-ink/[.05]'}`}
    >
      <MeAvatar name={me?.name ?? ''} photo={me?.photo} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{me?.name || 'Profilo'}</span>
        <span className="block text-sm font-normal text-muted">Profilo e impostazioni</span>
      </span>
    </NavLink>
  )
}
