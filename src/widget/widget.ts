import { normalizeCode } from '../lib/crypto'
import { fullDate, toDay, today } from '../lib/dates'
import { openVault, widgetKeys, type WidgetKeys } from './dati'
import { summary, type Summary } from './riassunto'

// Il widget per la schermata Home dell'iPhone, da incollare nell'app Scriptable.
// `npm run widget` lo mette in un file solo (widget/AuraGruzzolo.js) insieme ai calcoli dell'app.

// ---------- i pezzi di Scriptable che servono (https://docs.scriptable.app) ----------

/** colori, forme, immagini: si passano e basta */
type Opaque = object
interface Text {
  font: Opaque
  textColor: Opaque
  lineLimit: number
  minimumScaleFactor: number
}
interface Stack {
  spacing: number
  size: Opaque
  backgroundColor: Opaque
  cornerRadius: number
  url: string
  addText(text: string): Text
  addImage(image: Opaque): { resizable: boolean }
  addSpacer(length?: number): Opaque
  addStack(): Stack
  setPadding(top: number, leading: number, bottom: number, trailing: number): void
  centerAlignContent(): void
  bottomAlignContent(): void
  layoutVertically(): void
}
interface Widget extends Omit<Stack, 'centerAlignContent' | 'bottomAlignContent' | 'layoutVertically' | 'cornerRadius'> {
  backgroundGradient: Opaque
  refreshAfterDate: Date
  presentSmall(): Promise<void>
  presentMedium(): Promise<void>
  presentLarge(): Promise<void>
}
interface Files {
  documentsDirectory(): string
  joinPath(a: string, b: string): string
  fileExists(path: string): boolean
  readString(path: string): string
  writeString(path: string, text: string): void
  remove(path: string): void
}

declare const ListWidget: new () => Widget
declare const LinearGradient: new () => { colors: Opaque[]; locations: number[]; startPoint: Opaque; endPoint: Opaque }
declare const Color: new (hex: string, alpha?: number) => Opaque
declare const Point: new (x: number, y: number) => Opaque
declare const Size: new (w: number, h: number) => Opaque
declare const Rect: new (x: number, y: number, w: number, h: number) => Opaque
declare const Path: new () => { addRoundedRect(rect: Opaque, w: number, h: number): void }
declare const DrawContext: new () => {
  size: Opaque
  opaque: boolean
  respectScreenScale: boolean
  setFillColor(c: Opaque): void
  addPath(p: Opaque): void
  fillPath(): void
  getImage(): Opaque
}
declare const Font: Record<'regularRoundedSystemFont' | 'semiboldRoundedSystemFont' | 'boldRoundedSystemFont' | 'heavyRoundedSystemFont', (size: number) => Opaque>
declare const Keychain: { contains(k: string): boolean; get(k: string): string; set(k: string, v: string): void; remove(k: string): void }
declare const FileManager: { local(): Files }
declare const Request: new (url: string) => {
  headers: Record<string, string>
  timeoutInterval: number
  response: { statusCode?: number }
  loadString(): Promise<string>
}
declare const Alert: new () => {
  title: string
  message: string
  addAction(t: string): void
  addDestructiveAction(t: string): void
  addCancelAction(t: string): void
  addTextField(placeholder: string, text: string): void
  textFieldValue(i: number): string
  presentAlert(): Promise<number>
  presentSheet(): Promise<number>
}
declare const Script: { setWidget(w: Opaque): void; complete(): void }
declare const URLScheme: { forRunningScript(): string }
declare const config: { runsInWidget: boolean; runsInAccessoryWidget: boolean; widgetFamily: string | null }

/** l'indirizzo dell'app: lo scrive `vite.widget.config.ts` */
declare const __SITE__: string

// ---------- i dati ----------

const codeKey = 'auragruzzolo-codice'

/** un problema da dire a parole a chi guarda (a differenza della rete che manca, dove basta l'ultima copia) */
class Problem extends Error {}

interface Vault {
  id: string
  data: string
  updatedAt: string
}

interface Result {
  summary: Summary
  /** se la rete non c'è, di quando sono i dati */
  offline: string | null
}

const copyPath = () => FileManager.local().joinPath(FileManager.local().documentsDirectory(), 'auragruzzolo-widget.json')

/** l'ultima copia scaricata: resta cifrata anche qui */
function lastCopy(id: string): Vault | null {
  try {
    const files = FileManager.local()
    if (!files.fileExists(copyPath())) return null
    const copy = JSON.parse(files.readString(copyPath())) as Vault
    return copy.id === id ? copy : null
  } catch {
    return null
  }
}

async function download({ id, auth }: WidgetKeys): Promise<Vault> {
  const request = new Request(`${__SITE__}/api/sync/${id}`)
  request.headers = { Authorization: `Bearer ${auth}` }
  request.timeoutInterval = 15
  const text = await request.loadString()
  const status = request.response.statusCode
  if (status === 404 || status === 403) throw new Problem('Non trovo dati con questo codice. Controlla in Profilo → Sincronizzazione.')
  if (status !== 200) throw new Error(`Il server ha risposto ${status}`)
  const body = JSON.parse(text) as { data: string; updatedAt: string }
  return { id, data: body.data, updatedAt: body.updatedAt }
}

async function load(code: string): Promise<Result> {
  const keys = widgetKeys(code)
  let vault: Vault
  let offline: string | null = null
  try {
    vault = await download(keys)
    try {
      FileManager.local().writeString(copyPath(), JSON.stringify(vault))
    } catch {
      // senza copia il widget funziona lo stesso, solo non quando manca la rete
    }
  } catch (e) {
    const copy = e instanceof Problem ? null : lastCopy(keys.id)
    if (!copy) throw e instanceof Problem ? e : new Problem('Senza rete non riesco a leggere i tuoi dati. Riprovo più tardi.')
    vault = copy
    const day = toDay(new Date(copy.updatedAt))
    offline = `Senza rete, dati ${day === today() ? 'di oggi' : `del ${fullDate(day).split(' ').slice(0, 2).join(' ')}`}`
  }
  return { summary: summary(openVault(keys.key, vault.data)), offline }
}

// ---------- la grafica: il riquadro del mese, sempre scuro ----------

type FontName = keyof typeof Font

const white = (alpha = 1) => new Color('#ffffff', alpha)

function write(to: Pick<Stack, 'addText'>, text: string, size: number, font: FontName = 'regularRoundedSystemFont', color = white(0.85)) {
  const t = to.addText(text)
  t.font = Font[font](size)
  t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.5
  return t
}

function surface() {
  const w = new ListWidget()
  const g = new LinearGradient()
  g.colors = [new Color('#1a352b'), new Color('#0e1d17')]
  g.locations = [0, 1]
  g.startPoint = new Point(0, 0)
  g.endPoint = new Point(0.6, 1)
  w.backgroundGradient = g
  w.setPadding(16, 16, 16, 16)
  w.url = `${__SITE__}/`
  return w
}

/** speso, spese fisse ancora da pagare, e il vuoto è quello che resta */
function addBar(to: Pick<Stack, 'addImage'>, bar: NonNullable<Summary['bar']>, width: number) {
  // una parte piccola resta almeno un pallino, senza uscire dalla barra
  const spent = bar.spent > 0 ? Math.min(width, Math.max(barHeight, bar.spent * width)) : 0
  const fixed = bar.fixed > 0 ? Math.max(barHeight, bar.fixed * width - 2) : 0
  const start = Math.min(spent > 0 ? spent + 2 : 0, width - fixed)
  drawPills(to, width, [
    { x: 0, w: width, color: white(0.14) },
    ...(fixed > 0 ? [{ x: start, w: fixed, color: orange(0.45) }] : []),
    ...(spent > 0 ? [{ x: 0, w: spent, color: orange() }] : []),
  ])
}

/** senza budget: la stessa barra, divisa per categorie dalla più grande alla più piccola */
function addParts(to: Pick<Stack, 'addImage'>, parts: Summary['parts'], width: number) {
  const gap = 2
  const room = width - gap * (parts.length - 1)
  const widths = parts.map((p) => Math.max(barHeight, p.share * room))
  // quello che serve ai pallini lo cede la parte più grande, che è la prima
  widths[0] -= widths.reduce((sum, w) => sum + w, 0) - room
  let x = 0
  drawPills(
    to,
    width,
    widths.map((w, i) => {
      const pill = { x, w, color: orange(shades[i]) }
      x += w + gap
      return pill
    }),
  )
}

const barHeight = 10
/** quanto è piena la tinta di ogni categoria, sul fondo scuro */
const shades = [1, 0.76, 0.56, 0.4, 0.27]
const orange = (alpha = 1) => new Color('#ff7a45', alpha)

function drawPills(to: Pick<Stack, 'addImage'>, width: number, pills: { x: number; w: number; color: Opaque }[]) {
  const height = barHeight
  const ctx = new DrawContext()
  ctx.size = new Size(width, height)
  ctx.opaque = false
  ctx.respectScreenScale = true
  for (const { x, w, color } of pills) {
    const p = new Path()
    p.addRoundedRect(new Rect(x, 0, w, height), height / 2, height / 2)
    ctx.addPath(p)
    ctx.setFillColor(color)
    ctx.fillPath()
  }
  to.addImage(ctx.getImage()).resizable = true
}

function row(to: Pick<Stack, 'addStack'>) {
  const s = to.addStack()
  s.centerAlignContent()
  return s
}

/** a cosa corrisponde ogni pezzo della barra, nello stesso ordine */
function addLegend(to: Pick<Stack, 'addStack'>, parts: Summary['parts'], size: number, names: boolean) {
  const r = row(to)
  parts.forEach((p, i) => {
    if (i > 0 && !names) r.addSpacer()
    const item = row(r)
    item.spacing = 3
    write(item, p.icon, size)
    if (names) write(item, p.label, size)
    write(item, p.percent, size, 'semiboldRoundedSystemFont', white())
    if (!names) return
    // con i nomi si va su due colonne, allineate a sinistra
    if (i === 0) item.size = new Size(126, 0)
    item.addSpacer()
  })
}

function small({ summary: s, offline }: Result) {
  const w = surface()
  // con le categorie c'è una riga in più: sugli iPhone più piccoli serve spazio
  if (s.parts.length) w.setPadding(12, 16, 12, 16)
  write(w, `Speso ${s.when}`, 13)
  write(w, s.spent, 28, 'heavyRoundedSystemFont', white())
  if (s.bar) {
    w.addSpacer(6)
    addBar(w, s.bar, 126)
  } else if (s.parts.length) {
    w.addSpacer(4)
    addParts(w, s.parts, 126)
    w.addSpacer(3)
    // nel piccolo ci stanno solo le prime due
    addLegend(w, s.parts.slice(0, 2), 13, false)
  }
  w.addSpacer()
  if (s.main) {
    write(w, s.main.label, 13)
    write(w, s.main.value, s.parts.length ? 17 : 20, 'boldRoundedSystemFont', white())
  }
  if (offline) write(w, offline, 11, 'regularRoundedSystemFont', white(0.7))
  return w
}

function wide({ summary: s, offline }: Result, large: boolean) {
  const w = surface()
  // sugli iPhone più piccoli il medio è alto poco più di 140 punti
  if (!large) w.setPadding(12, 16, 12, 16)
  const top = row(w)
  write(top, `Hai speso ${s.when}`, 14)
  top.addSpacer()
  const add = row(top)
  add.backgroundColor = new Color('#3ad6a0')
  add.cornerRadius = 14
  add.setPadding(6, 12, 6, 12)
  add.url = `${__SITE__}/nuovo`
  write(add, '+ Aggiungi', 13, 'boldRoundedSystemFont', new Color('#0e1d17'))

  const amount = w.addStack()
  amount.bottomAlignContent()
  amount.spacing = 8
  write(amount, s.spent, large && !s.parts.length ? 40 : large ? 34 : 30, 'heavyRoundedSystemFont', white())
  // senza budget il posto accanto alla cifra è libero: ci va quello che sotto ha lasciato spazio alle categorie
  const aside = s.reference ?? (offline || (s.parts.length && s.fixed ? `+ ${s.fixed.value} di fisse` : null))
  if (aside && !large) write(amount, aside, 14)
  if (s.reference && large) write(w, s.reference, 15)
  if (s.bar) {
    w.addSpacer(6)
    addBar(w, s.bar, 306)
  } else if (s.parts.length) {
    w.addSpacer(6)
    addParts(w, s.parts, 306)
    w.addSpacer(5)
    if (large) for (let i = 0; i < s.parts.length; i += 2) addLegend(w, s.parts.slice(i, i + 2), 14, true)
    else addLegend(w, s.parts, 13, false)
  }
  w.addSpacer(large ? (s.parts.length ? 8 : 12) : undefined)

  const size = large ? 15 : 14
  // nel medio la riga «Senza rete» prende il posto delle spese fisse: tutte e due non ci stanno
  for (const line of [large || !(offline || s.parts.length) ? s.fixed : null, s.main]) {
    if (!line) continue
    const strong = line === s.main
    const r = row(w)
    write(r, line.label, size, strong ? 'semiboldRoundedSystemFont' : undefined, strong ? white() : undefined)
    r.addSpacer()
    write(r, line.value, strong ? size + 4 : size, strong ? 'boldRoundedSystemFont' : 'semiboldRoundedSystemFont', white())
  }
  if (large) {
    if (s.pace) write(w, s.pace, 14)
    w.addSpacer(s.parts.length ? 8 : 14)
    // le categorie prendono il posto dell'ultimo movimento
    for (const t of s.recent.slice(0, s.parts.length ? 3 : 4)) {
      const r = row(w)
      r.setPadding(4, 0, 4, 0)
      r.spacing = 8
      write(r, t.icon, 15)
      write(r, t.title, 15).minimumScaleFactor = 1
      r.addSpacer()
      write(r, t.value, 15, 'semiboldRoundedSystemFont', t.income ? new Color('#7cc4ff') : white())
    }
    w.addSpacer()
  }
  if (offline && (large || s.reference)) write(w, offline, 11, 'regularRoundedSystemFont', white(0.7))
  return w
}

/** schermata di blocco: solo testo, i colori li decide l'iPhone */
function accessory(family: string, { summary: s }: Result) {
  const w = new ListWidget()
  w.url = `${__SITE__}/`
  if (family === 'accessoryInline') write(w, s.main && s.bar ? `${s.main.label} ${s.main.value}` : `Spesi ${s.spent}`, 14)
  else if (family === 'accessoryCircular') {
    write(w, s.percent ?? s.spent, 18, 'boldRoundedSystemFont', white())
    write(w, s.percent ? 'budget' : 'spesi', 11)
  } else {
    write(w, `Speso ${s.when}`, 13)
    write(w, s.spent, 20, 'boldRoundedSystemFont', white())
    if (s.main) write(w, `${s.main.label} ${s.main.value}`, 13)
  }
  return w
}

function message(text: string, connect: boolean) {
  const w = surface()
  write(w, 'AuraGruzzolo', 15, 'boldRoundedSystemFont', white())
  w.addSpacer(6)
  const t = write(w, text, 13)
  t.lineLimit = 6
  t.minimumScaleFactor = 0.8
  // toccandolo si apre Scriptable, dove si scrive il codice
  if (connect) w.url = URLScheme.forRunningScript()
  return w
}

const build = (family: string, r: Result) => (family.startsWith('accessory') ? accessory(family, r) : family === 'small' ? small(r) : wide(r, family !== 'medium'))

const reason = (e: unknown) => (e instanceof Problem ? e.message : 'Qualcosa non ha funzionato: apri AuraGruzzolo e riprova.')

// ---------- dentro Scriptable: codice e anteprima ----------

async function say(title: string, text: string) {
  const a = new Alert()
  a.title = title
  a.message = text
  a.addCancelAction('Ho capito')
  await a.presentAlert()
}

/** chiede il codice finché non è quello giusto; null se si rinuncia */
async function askCode(): Promise<Result | null> {
  let typed = ''
  for (;;) {
    const a = new Alert()
    a.title = 'Collega AuraGruzzolo'
    a.message = 'Incolla il codice di sincronizzazione: lo trovi nell’app in Profilo → Sincronizzazione. Resta solo su questo iPhone.'
    a.addTextField('XXXX-XXXX-…', typed)
    a.addAction('Collega')
    a.addCancelAction('Annulla')
    if ((await a.presentAlert()) === -1) return null
    typed = a.textFieldValue(0)
    const code = normalizeCode(typed)
    if (code.length !== 32) {
      await say('Il codice non è completo', code.length === 24 ? 'Questo è il codice di un gruppo: serve quello di sincronizzazione, di 32 caratteri.' : `Deve avere 32 caratteri, qui ce ne sono ${code.length}.`)
      continue
    }
    try {
      const result = await load(code)
      Keychain.set(codeKey, code)
      return result
    } catch (e) {
      await say('Non riesco a collegarmi', e instanceof Problem ? e.message : 'Il codice non sembra quello giusto.')
    }
  }
}

async function inApp() {
  let result: Result | null = null
  if (Keychain.contains(codeKey)) {
    try {
      result = await load(Keychain.get(codeKey))
    } catch (e) {
      await say('Non riesco a leggere i dati', reason(e))
    }
  } else {
    result = await askCode()
    if (!result) return
  }
  const a = new Alert()
  a.title = 'Widget di AuraGruzzolo'
  a.message = result ? 'È collegato. Per averlo nella schermata Home aggiungi un widget di Scriptable e scegli questo script.' : ''
  const actions: (() => Promise<unknown>)[] = []
  const add = (title: string, run: () => Promise<unknown>) => {
    a.addAction(title)
    actions.push(run)
  }
  if (result) {
    const r = result
    add('Anteprima piccolo', () => build('small', r).presentSmall())
    add('Anteprima medio', () => build('medium', r).presentMedium())
    add('Anteprima grande', () => build('large', r).presentLarge())
  }
  add('Cambia codice', askCode)
  a.addDestructiveAction('Scollega')
  actions.push(async () => {
    Keychain.remove(codeKey)
    if (FileManager.local().fileExists(copyPath())) FileManager.local().remove(copyPath())
  })
  a.addCancelAction('Chiudi')
  const choice = await a.presentSheet()
  if (choice >= 0) await actions[choice]()
}

async function inWidget() {
  let w: Widget
  if (!Keychain.contains(codeKey)) w = message('Toccami per collegare i tuoi dati.', true)
  else {
    try {
      w = build(config.widgetFamily ?? 'small', await load(Keychain.get(codeKey)))
    } catch (e) {
      w = message(reason(e), false)
    }
  }
  // è un desiderio: quando aggiornare davvero lo decide l'iPhone
  w.refreshAfterDate = new Date(Date.now() + 20 * 60_000)
  Script.setWidget(w)
}

export async function main() {
  if (config.runsInWidget || config.runsInAccessoryWidget) await inWidget()
  else await inApp()
  Script.complete()
}
