type Size = 'xs' | 'sm' | 'md' | 'lg'

const sizes: Record<Size, string> = {
  xs: 'size-7 text-[11px]',
  sm: 'size-10 text-sm',
  md: 'size-14 text-lg',
  lg: 'size-[86px] text-3xl',
}

/** cerchio con le iniziali; con ring mostra l'anello come nelle storie di Instagram */
export function Avatar({ name, size = 'md', ring }: { name: string; size?: Size; ring?: 'story' | 'active' }) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('') || '€'
  const inner = (
    <span className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-soft to-sky-100 font-bold text-brand-strong ${sizes[size]}`}>
      {initials}
    </span>
  )
  if (!ring) return inner
  return (
    <span className={`rounded-full p-[2px] ${ring === 'story' ? 'bg-ring' : 'bg-ink'}`}>
      <span className="block rounded-full bg-white p-[2px]">{inner}</span>
    </span>
  )
}
