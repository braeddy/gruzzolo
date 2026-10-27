import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { Shell } from './components/Shell'
import { LockGate } from './components/LockGate'
import { useData } from './lib/useData'
import { HomePage } from './pages/HomePage'
import { TransactionsPage } from './pages/TransactionsPage'
import { TransactionEditPage } from './pages/TransactionEditPage'
import { InvestmentsPage } from './pages/InvestmentsPage'
import { HoldingPage } from './pages/HoldingPage'
import { HoldingEditPage } from './pages/HoldingEditPage'
import { ConsultantPage } from './pages/ConsultantPage'
import { SavingsPage } from './pages/SavingsPage'
import { MarketSearchPage, QuotePage } from './pages/MarketPages'
import { JoinPage, SyncPage } from './pages/settings/SyncPage'
import { HomeWidgetsPage } from './pages/settings/HomeWidgetsPage'
import { ChatPage } from './pages/ChatPage'
import { AffordPage } from './pages/AffordPage'
import { AccountPage } from './pages/AccountPage'
import { AccountEditPage } from './pages/AccountEditPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { SettingsPage } from './pages/settings/SettingsPage'
import { ProfileEditPage } from './pages/settings/ProfileEditPage'
import { MethodPage } from './pages/settings/MethodPage'
import { CategoriesPage } from './pages/settings/CategoriesPage'
import { BudgetsPage } from './pages/settings/BudgetsPage'
import { RecurringPage } from './pages/settings/RecurringPage'
import { RecurringEditPage } from './pages/settings/RecurringEditPage'
import { AiPage } from './pages/settings/AiPage'
import { MemoriesPage } from './pages/settings/MemoriesPage'
import { SecurityPage } from './pages/settings/SecurityPage'
import { BackupPage } from './pages/settings/BackupPage'
import { AboutPage } from './pages/settings/AboutPage'
import { AccountsPage } from './pages/settings/AccountsPage'
import { Splash } from './components/Splash'

export function App() {
  return (
    <BrowserRouter>
      <Gate>
        <Routes>
          <Route path="/benvenuto" element={<OnboardingPage />} />
          <Route path="/collega" element={<JoinPage />} />
          <Route element={<Shell />}>
            <Route index element={<HomePage />} />
            <Route path="movimenti" element={<TransactionsPage />} />
            <Route path="consulente" element={<ConsultantPage />} />
            <Route path="risparmi" element={<SavingsPage />} />
            <Route path="investimenti" element={<InvestmentsPage />} />
            <Route path="mercati/cerca" element={<MarketSearchPage />} />
            <Route path="mercati/:symbol" element={<QuotePage />} />
            <Route path="nuovo" element={<TransactionEditPage />} />
            <Route path="/movimento/:id" element={<TransactionEditPage />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/posso" element={<AffordPage />} />
            <Route path="/conti/nuovo" element={<AccountEditPage />} />
            <Route path="/conti/:id" element={<AccountPage />} />
            <Route path="/conti/:id/modifica" element={<AccountEditPage />} />
            <Route path="/investimenti/nuovo" element={<HoldingEditPage />} />
            <Route path="/investimenti/:id" element={<HoldingPage />} />
            <Route path="/investimenti/:id/modifica" element={<HoldingEditPage />} />
            <Route path="/impostazioni" element={<SettingsPage />} />
            <Route path="/impostazioni/profilo" element={<ProfileEditPage />} />
            <Route path="/impostazioni/metodo" element={<MethodPage />} />
            <Route path="/impostazioni/conti" element={<AccountsPage />} />
            <Route path="/impostazioni/categorie" element={<CategoriesPage />} />
            <Route path="/impostazioni/budget" element={<BudgetsPage />} />
            <Route path="/impostazioni/ricorrenti" element={<RecurringPage />} />
            <Route path="/impostazioni/ricorrenti/nuovo" element={<RecurringEditPage />} />
            <Route path="/impostazioni/ricorrenti/:id" element={<RecurringEditPage />} />
            <Route path="/impostazioni/ai" element={<AiPage />} />
            <Route path="/impostazioni/memorie" element={<MemoriesPage />} />
            <Route path="/impostazioni/sicurezza" element={<SecurityPage />} />
            <Route path="/impostazioni/backup" element={<BackupPage />} />
            <Route path="/impostazioni/info" element={<AboutPage />} />
            <Route path="/impostazioni/sincronizzazione" element={<SyncPage />} />
            <Route path="/impostazioni/home" element={<HomeWidgetsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Gate>
    </BrowserRouter>
  )
}

/** prima volta: accoglienza; se attivo, blocco con Face ID */
function Gate({ children }: { children: ReactNode }) {
  const data = useData()
  const location = useLocation()
  if (!data) return <Splash />
  if (!data.settings.onboarded && location.pathname !== '/benvenuto' && location.pathname !== '/collega') return <Navigate to="/benvenuto" replace />
  return <LockGate credential={data.settings.lockCredential}>{children}</LockGate>
}
