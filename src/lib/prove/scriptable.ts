import file from '../../../widget/AuraGruzzolo.js?raw'

// Un finto Scriptable per provare il file del widget così com'è, quello che si incolla sull'iPhone.
// I pezzi del browser che Scriptable non ha (cifratura, fetch…) sono spenti: se il widget li usasse, le prove fallirebbero.

export interface Piece {
  type: 'widget' | 'stack' | 'text' | 'image' | 'spacer'
  children: Piece[]
  text?: string
  image?: { size: { width: number; height: number }; pills: { x: number; w: number; color: { hex: string; alpha: number } }[] }
  length?: number
  vertical?: boolean
  [k: string]: unknown
}

export interface Phone {
  family?: string | null
  /** cosa c'è nel portachiavi di Scriptable */
  keychain?: Map<string, string>
  files?: Map<string, string>
  /** la risposta del server; null: manca la rete */
  server: (url: string, headers: Record<string, string>) => { status: number; body: string } | null
  /** cosa si scrive e si tocca negli avvisi, in ordine */
  answers?: { text?: string; tap: number }[]
}

function piece(type: Piece['type'], more: Partial<Piece> = {}): Piece {
  const p: Piece = { type, children: [], ...more }
  const add = (child: Piece) => (p.children.push(child), child)
  return Object.assign(p, {
    addText: (text: string) => {
      if (typeof text !== 'string') throw new Error('addText vuole un testo')
      return add(piece('text', { text }))
    },
    addImage: (image: Piece['image']) => add(piece('image', { image })),
    addSpacer: (length?: number) => add(piece('spacer', { length })),
    addStack: () => add(piece('stack')),
    setPadding: (...padding: number[]) => void (p.padding = padding),
    layoutVertically: () => void (p.vertical = true),
    centerAlignContent: () => void (p.align = 'center'),
    bottomAlignContent: () => void (p.align = 'end'),
    presentSmall: async () => void (p.presented = 'small'),
    presentMedium: async () => void (p.presented = 'medium'),
    presentLarge: async () => void (p.presented = 'large'),
  })
}

export async function runWidget(phone: Phone) {
  const keychain = phone.keychain ?? new Map<string, string>()
  const files = phone.files ?? new Map<string, string>()
  const answers = [...(phone.answers ?? [])]
  const alerts: { title: string; message: string; actions: string[] }[] = []
  const made: Piece[] = []
  let shown: Piece | null = null
  let done = false

  const globals: Record<string, unknown> = {
    ListWidget: function () {
      const w = piece('widget', { vertical: true })
      made.push(w)
      return w
    },
    LinearGradient: class {},
    Color: class {
      hex: string
      alpha: number
      constructor(hex: string, alpha = 1) {
        this.hex = hex
        this.alpha = alpha
      }
    },
    Point: class {},
    Size: class {
      width: number
      height: number
      constructor(width: number, height: number) {
        this.width = width
        this.height = height
      }
    },
    Rect: class {
      x: number
      w: number
      constructor(x: number, _y: number, w: number) {
        this.x = x
        this.w = w
      }
    },
    Path: class {
      rect: unknown
      addRoundedRect(rect: unknown) {
        this.rect = rect
      }
    },
    DrawContext: class {
      size = { width: 0, height: 0 }
      pills: unknown[] = []
      color: unknown
      path: { rect: object } | null = null
      setFillColor(c: unknown) {
        this.color = c
      }
      addPath(p: { rect: object }) {
        this.path = p
      }
      fillPath() {
        this.pills.push({ ...this.path!.rect, color: this.color })
        this.path = null
      }
      getImage() {
        return { size: this.size, pills: this.pills }
      }
    },
    Font: Object.fromEntries(['regular', 'semibold', 'bold', 'heavy'].map((w) => [`${w}RoundedSystemFont`, (size: number) => ({ weight: w, size })])),
    Keychain: {
      contains: (k: string) => keychain.has(k),
      get: (k: string) => keychain.get(k),
      set: (k: string, v: string) => void keychain.set(k, v),
      remove: (k: string) => void keychain.delete(k),
    },
    FileManager: {
      local: () => ({
        documentsDirectory: () => '/documenti',
        joinPath: (a: string, b: string) => `${a}/${b}`,
        fileExists: (p: string) => files.has(p),
        readString: (p: string) => files.get(p),
        writeString: (p: string, t: string) => void files.set(p, t),
        remove: (p: string) => void files.delete(p),
      }),
    },
    Request: class {
      url: string
      headers: Record<string, string> = {}
      response: { statusCode?: number } = {}
      constructor(url: string) {
        this.url = url
      }
      async loadString() {
        const answer = phone.server(this.url, this.headers)
        if (!answer) throw new Error('The Internet connection appears to be offline.')
        this.response = { statusCode: answer.status }
        return answer.body
      }
    },
    Alert: class {
      title = ''
      message = ''
      actions: string[] = []
      text = ''
      addAction(t: string) {
        this.actions.push(t)
      }
      addDestructiveAction(t: string) {
        this.actions.push(t)
      }
      addCancelAction() {}
      addTextField() {}
      textFieldValue() {
        return this.text
      }
      async presentAlert() {
        alerts.push(this)
        const a = answers.shift() ?? { tap: -1 }
        this.text = a.text ?? ''
        return a.tap
      }
      presentSheet() {
        return this.presentAlert()
      }
    },
    Script: { setWidget: (w: Piece) => void (shown = w), complete: () => void (done = true) },
    URLScheme: { forRunningScript: () => 'scriptable:///run/AuraGruzzolo' },
    config: { runsInWidget: !!phone.family && !phone.family.startsWith('accessory'), runsInAccessoryWidget: !!phone.family?.startsWith('accessory'), widgetFamily: phone.family ?? null },
  }
  for (const missing of ['TextEncoder', 'TextDecoder', 'DecompressionStream', 'crypto', 'fetch', 'atob', 'btoa', 'window', 'document', 'navigator', 'localStorage', 'indexedDB', 'process', 'self', 'setTimeout', 'structuredClone', 'URL'])
    globals[missing] = undefined

  // Scriptable esegue lo script come il corpo di una funzione «async»
  const AsyncFunction = (async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<void>
  await new AsyncFunction(...Object.keys(globals), file)(...Object.values(globals))
  return { shown: shown as Piece | null, made, alerts, keychain, files, done }
}

/** tutte le scritte, dall'alto in basso */
export function texts(p: Piece | null): string[] {
  return p ? [...(p.text !== undefined ? [p.text] : []), ...p.children.flatMap(texts)] : []
}
