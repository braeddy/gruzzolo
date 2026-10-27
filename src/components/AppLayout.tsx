import { Outlet } from 'react-router'
import { TabBar } from './TabBar'

// Pagine principali: contenuto e barra delle schede che fluttua in basso
export function AppLayout() {
  return (
    <>
      <Outlet />
      {/* spazio vuoto alto quanto la barra, così l'ultimo contenuto non finisce sotto */}
      <div aria-hidden="true" className="h-[calc(5rem+env(safe-area-inset-bottom))] shrink-0" />
      <TabBar />
    </>
  )
}
