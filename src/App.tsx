import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useNavigationType, type Location } from 'react-router'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, type ComponentType, type ReactNode } from 'react'
import { Shell } from './components/Shell'
import { Sheet } from './components/Sheet'
import { PageError } from './components/PageError'
import { LockGate } from './components/LockGate'
import { useData } from './lib/useData'
import { HomePage } from './pages/HomePage'
import { TransactionsPage } from './pages/TransactionsPage'
import { TransactionEditPage } from './pages/TransactionEditPage'
import { Splash } from './components/Splash'

// Le pagine meno usate si scaricano solo quando servono: all'apertura il telefono legge meno codice. La cache dell'app
// le tiene comunque tutte, così funzionano anche senza rete. Mese, movimenti e «Aggiungi» restano subito pronti.
function page<M>(load: () => Promise<M>, pick: (m: M) => ComponentType) {
  return lazy(() => load().then((m) => ({ default: pick(m) })))
}

const GoalsPage = page(() => import('./pages/SavingsPage'), (m) => m.GoalsPage)
const GroupJoinPage = page(() => import('./pages/groups/GroupsPage'), (m) => m.GroupJoinPage)
const GroupNewPage = page(() => import('./pages/groups/GroupsPage'), (m) => m.GroupNewPage)
const GroupsPage = page(() => import('./pages/groups/GroupsPage'), (m) => m.GroupsPage)
const GroupPage = page(() => import('./pages/groups/GroupPage'), (m) => m.GroupPage)
const GroupExpensePage = page(() => import('./pages/groups/GroupEntryPages'), (m) => m.GroupExpensePage)
const GroupPaymentPage = page(() => import('./pages/groups/GroupEntryPages'), (m) => m.GroupPaymentPage)
const GroupReportPage = page(() => import('./pages/groups/GroupReportPage'), (m) => m.GroupReportPage)
const GroupExpensesPage = page(() => import('./pages/groups/GroupPage'), (m) => m.GroupExpensesPage)
const GroupMemberPage = page(() => import('./pages/groups/GroupMemberPage'), (m) => m.GroupMemberPage)
const GroupSettingsPage = page(() => import('./pages/groups/GroupSettingsPage'), (m) => m.GroupSettingsPage)
const PrivacyPage = page(() => import('./pages/settings/PrivacyPage'), (m) => m.PrivacyPage)
const StatsPage = page(() => import('./pages/settings/StatsPage'), (m) => m.StatsPage)
const JoinPage = page(() => import('./pages/settings/SyncPage'), (m) => m.JoinPage)
const SyncPage = page(() => import('./pages/settings/SyncPage'), (m) => m.SyncPage)
const HomeWidgetsPage = page(() => import('./pages/settings/HomeWidgetsPage'), (m) => m.HomeWidgetsPage)
const AccountPage = page(() => import('./pages/AccountPage'), (m) => m.AccountPage)
const YearReviewPage = page(() => import('./pages/YearReviewPage'), (m) => m.YearReviewPage)
const MonthReviewPage = page(() => import('./pages/MonthReviewPage'), (m) => m.MonthReviewPage)
const ShortcutPage = page(() => import('./pages/settings/ShortcutPage'), (m) => m.ShortcutPage)
const InvestPage = page(() => import('./pages/invest/InvestPage'), (m) => m.InvestPage)
const HoldingPage = page(() => import('./pages/invest/HoldingPage'), (m) => m.HoldingPage)
const StockPage = page(() => import('./pages/invest/StockPage'), (m) => m.StockPage)
const HoldingEditPage = page(() => import('./pages/invest/HoldingEditPage'), (m) => m.HoldingEditPage)
const TradeEditPage = page(() => import('./pages/invest/TradeEditPage'), (m) => m.TradeEditPage)
const ValueEditPage = page(() => import('./pages/invest/ValueEditPage'), (m) => m.ValueEditPage)
const TargetsPage = page(() => import('./pages/invest/TargetsPage'), (m) => m.TargetsPage)
const AccountEditPage = page(() => import('./pages/AccountEditPage'), (m) => m.AccountEditPage)
const OnboardingPage = page(() => import('./pages/OnboardingPage'), (m) => m.OnboardingPage)
const SettingsPage = page(() => import('./pages/settings/SettingsPage'), (m) => m.SettingsPage)
const AppearancePage = page(() => import('./pages/settings/AppearancePage'), (m) => m.AppearancePage)
const ProfileEditPage = page(() => import('./pages/settings/ProfileEditPage'), (m) => m.ProfileEditPage)
const MethodPage = page(() => import('./pages/settings/MethodPage'), (m) => m.MethodPage)
const CategoriesPage = page(() => import('./pages/settings/CategoriesPage'), (m) => m.CategoriesPage)
const BudgetsPage = page(() => import('./pages/settings/BudgetsPage'), (m) => m.BudgetsPage)
const RecurringPage = page(() => import('./pages/settings/RecurringPage'), (m) => m.RecurringPage)
const RecurringEditPage = page(() => import('./pages/settings/RecurringEditPage'), (m) => m.RecurringEditPage)
const AiPage = page(() => import('./pages/settings/AiPage'), (m) => m.AiPage)
const SecurityPage = page(() => import('./pages/settings/SecurityPage'), (m) => m.SecurityPage)
const BackupPage = page(() => import('./pages/settings/BackupPage'), (m) => m.BackupPage)
const ReminderPage = page(() => import('./pages/settings/ReminderPage'), (m) => m.ReminderPage)
const AboutPage = page(() => import('./pages/settings/AboutPage'), (m) => m.AboutPage)
const AccountsPage = page(() => import('./pages/settings/AccountsPage'), (m) => m.AccountsPage)

export function App() {
  return (
    <BrowserRouter>
      <Gate>
        <PageError>
          <Suspense fallback={<Splash />}>
            <AppRoutes />
          </Suspense>
        </PageError>
      </Gate>
    </BrowserRouter>
  )
}

/** gli indirizzi che si aprono come foglio dal basso sopra la pagina di prima: «Aggiungi» e i moduli di modifica */
const sheetPaths = [
  /^\/nuovo$/,
  /^\/movimenti\/nuovo$/,
  /^\/movimento\/[^/]+$/,
  /^\/gruppi\/[^/]+\/(spesa|pagamento)(\/[^/]+)?$/,
  /^\/gruppi\/[^/]+\/persona\/[^/]+$/,
  /^\/impostazioni\/ricorrenti\/[^/]+$/,
  /^\/conti\/nuovo$/,
  /^\/conti\/[^/]+\/modifica$/,
  /^\/investimenti\/(nuovo|obiettivi)$/,
  /^\/investimenti\/[^/]+\/(modifica|valore)$/,
  /^\/investimenti\/[^/]+\/operazione(\/[^/]+)?$/,
]
const isSheet = (path: string) => sheetPaths.some((r) => r.test(path))

/** aperto direttamente (scorciatoia di Siri, link): sotto il foglio c'è la pagina del mese */
const home: Location = { pathname: '/', search: '', hash: '', state: null, key: 'sotto' }

function AppRoutes() {
  const location = useLocation()
  const navigate = useNavigate()
  const sheet = isSheet(location.pathname)
  // l'ultima pagina normale: resta disegnata sotto il foglio, con il suo stato e il punto in cui eri
  const base = useRef<Location | null>(null)
  if (!sheet) base.current = location
  const under = sheet ? (base.current ?? home) : location
  useScrollPlace(under.key)

  function dismiss() {
    if (!base.current || location.key === 'default') navigate(under.pathname + under.search, { replace: true })
    else navigate(-1)
  }

  return (
    <>
      <div className="contents" inert={sheet}>
        <MainRoutes location={under} />
      </div>
      {sheet && (
        <Sheet onDismiss={dismiss}>
          <Routes location={location}>
            <Route path="/nuovo" element={<TransactionEditPage />} />
            {/* stesso modulo, indirizzo più chiaro: lo usano la scorciatoia di Siri e i link */}
            <Route path="/movimenti/nuovo" element={<TransactionEditPage />} />
            <Route path="/movimento/:id" element={<TransactionEditPage />} />
            <Route path="/gruppi/:id/spesa" element={<GroupExpensePage />} />
            <Route path="/gruppi/:id/spesa/:eid" element={<GroupExpensePage />} />
            <Route path="/gruppi/:id/pagamento" element={<GroupPaymentPage />} />
            <Route path="/gruppi/:id/pagamento/:pid" element={<GroupPaymentPage />} />
            <Route path="/gruppi/:id/persona/:mid" element={<GroupMemberPage />} />
            <Route path="/impostazioni/ricorrenti/nuovo" element={<RecurringEditPage />} />
            <Route path="/impostazioni/ricorrenti/:id" element={<RecurringEditPage />} />
            <Route path="/conti/nuovo" element={<AccountEditPage />} />
            <Route path="/conti/:id/modifica" element={<AccountEditPage />} />
            <Route path="/investimenti/nuovo" element={<HoldingEditPage />} />
            <Route path="/investimenti/obiettivi" element={<TargetsPage />} />
            <Route path="/investimenti/:id/modifica" element={<HoldingEditPage />} />
            <Route path="/investimenti/:id/valore" element={<ValueEditPage />} />
            <Route path="/investimenti/:id/operazione" element={<TradeEditPage />} />
            <Route path="/investimenti/:id/operazione/:tid" element={<TradeEditPage />} />
          </Routes>
        </Sheet>
      )}
    </>
  )
}

/**
 * Dove si è nella pagina. Una pagina nuova si apre dall'alto: prima restava lo scorrimento della pagina di prima, e
 * dal Profilo (lungo) «Come funziona» o «Dove finiscono i tuoi dati» si aprivano a metà. Tornando indietro si ritrova il
 * punto in cui si era. Un foglio non cambia la pagina sotto, quindi aprirlo e chiuderlo non la sposta.
 */
function useScrollPlace(key: string) {
  const type = useNavigationType()
  const places = useRef(new Map<string, number>())
  const current = useRef(key)
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    const save = () => places.current.set(current.current, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [])
  useLayoutEffect(() => {
    current.current = key
    const y = type === 'POP' ? (places.current.get(key) ?? 0) : 0
    window.scrollTo(0, y)
    // una pagina scaricata a richiesta può non essere ancora alta abbastanza: si riprova appena è disegnata
    if (y > 0) {
      const t = window.setTimeout(() => window.scrollTo(0, y), 250)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

function MainRoutes({ location }: { location: Location }) {
  return (
          <Routes location={location}>
            <Route path="/benvenuto" element={<OnboardingPage />} />
            <Route path="/collega" element={<JoinPage />} />
            <Route element={<Shell />}>
              <Route index element={<HomePage />} />
              <Route path="movimenti" element={<TransactionsPage />} />
              <Route path="gruppi" element={<GroupsPage />} />
              <Route path="gruppi/nuovo" element={<GroupNewPage />} />
              <Route path="gruppi/entra" element={<GroupJoinPage />} />
              <Route path="gruppi/:id" element={<GroupPage />} />
              <Route path="gruppi/:id/impostazioni" element={<GroupSettingsPage />} />
              <Route path="gruppi/:id/resoconto" element={<GroupReportPage />} />
              <Route path="gruppi/:id/spese" element={<GroupExpensesPage />} />
              <Route path="obiettivi" element={<GoalsPage />} />
              <Route path="investimenti" element={<InvestPage />} />
              <Route path="investimenti/titolo/:symbol" element={<StockPage />} />
              <Route path="investimenti/:id" element={<HoldingPage />} />
              {/* indirizzi delle versioni precedenti */}
              <Route path="risparmi" element={<Navigate to="/obiettivi" replace />} />
              <Route path="patrimonio/*" element={<Navigate to="/" replace />} />
              <Route path="mercati/*" element={<Navigate to="/" replace />} />
              <Route path="/conti/:id" element={<AccountPage />} />
              <Route path="/impostazioni" element={<SettingsPage />} />
              <Route path="/mese" element={<MonthReviewPage />} />
              <Route path="/mese/:month" element={<MonthReviewPage />} />
              <Route path="/anno" element={<YearReviewPage />} />
              <Route path="/anno/:year" element={<YearReviewPage />} />
              <Route path="/impostazioni/profilo" element={<ProfileEditPage />} />
              <Route path="/impostazioni/aspetto" element={<AppearancePage />} />
              <Route path="/impostazioni/metodo" element={<MethodPage />} />
              <Route path="/impostazioni/conti" element={<AccountsPage />} />
              <Route path="/impostazioni/categorie" element={<CategoriesPage />} />
              <Route path="/impostazioni/budget" element={<BudgetsPage />} />
              <Route path="/impostazioni/ricorrenti" element={<RecurringPage />} />
              <Route path="/impostazioni/ai" element={<AiPage />} />
              <Route path="/impostazioni/sicurezza" element={<SecurityPage />} />
              <Route path="/impostazioni/backup" element={<BackupPage />} />
              <Route path="/impostazioni/siri" element={<ShortcutPage />} />
              <Route path="/impostazioni/promemoria" element={<ReminderPage />} />
              <Route path="/impostazioni/info" element={<AboutPage />} />
              <Route path="/impostazioni/sincronizzazione" element={<SyncPage />} />
              <Route path="/impostazioni/home" element={<HomeWidgetsPage />} />
              <Route path="/impostazioni/privacy" element={<PrivacyPage />} />
              <Route path="/impostazioni/statistiche" element={<StatsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
  )
}

/** prima volta: accoglienza; se attivo, blocco con Face ID */
function Gate({ children }: { children: ReactNode }) {
  const data = useData()
  const location = useLocation()
  if (!data) return <Splash />
  // chi è stato invitato in un gruppo può usarlo anche prima di configurare il resto dell'app
  // la dashboard del proprietario si apre anche dove l'app non è configurata (Safari sull'iPhone, aperto da un link)
  const open = location.pathname === '/benvenuto' || location.pathname === '/collega' || location.pathname.startsWith('/gruppi') || location.pathname === '/impostazioni/statistiche'
  if (!data.settings.onboarded && !open) return <Navigate to="/benvenuto" replace />
  return <LockGate credential={data.settings.lockCredential}>{children}</LockGate>
}
