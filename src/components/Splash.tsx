import { useContext } from 'react'
import { AppIcon } from './Logo'
import { SheetContext } from './Screen'
import { SheetLoading } from './Sheet'

export function Splash() {
  // dentro un foglio non si mostra l'icona dell'app: il foglio aspetta il modulo (vedi Sheet.tsx)
  if (useContext(SheetContext)) return <SheetLoading />
  return (
    <div className="grid flex-1 place-items-center">
      <AppIcon className="size-20 animate-pulse" />
    </div>
  )
}
