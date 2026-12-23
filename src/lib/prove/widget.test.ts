import { expect, test } from 'vitest'
import { deriveKeys, encryptJson, formatCode, newCode } from '../crypto'
import { monthOf, shiftMonth, today } from '../dates'
import { monthSpending, type Data } from '../finance'
import { eur } from '../money'
import { openVault, widgetKeys } from '../../widget/dati'
import { catId, data, monthly, recurring, tx } from './dati'
import { runWidget, texts, type Phone } from './scriptable'

// Il widget per Scriptable: deve aprire la copia della sincronizzazione e dire gli stessi numeri dell'app.
// Le prove «dentro Scriptable» usano il file già pronto: dopo una modifica prima va rifatto con `npm run widget`.

const exact = (c: number) => eur(c, { exact: true })

const sample = (settings: Partial<Data['settings']> = {}, more: Partial<Data> = {}) =>
  data({
    transactions: [
      tx({ amount: 1250, date: today(), note: 'Pizza à la carte 🍕', categoryId: catId('Spesa') }),
      tx({ amount: 43210, date: `${monthOf(today())}-01` }),
      ...monthly(3, { amount: 90000 }),
    ],
    recurring: [recurring({ amount: 15000, note: 'Luce', nextDate: today() })],
    settings: { ...data().settings, monthlyBudget: 150000, budgetMode: 'scelto', ...settings },
    ...more,
  })

/** quello che `localPayload` in sync.ts manda al server */
async function vault(d: Data, code: string) {
  const { settings, ...tables } = d
  const keys = await deriveKeys(code)
  const payload = { v: 1, tables: { ...tables, settings: Object.entries(settings).map(([key, value]) => ({ key, value })) }, tombstones: [] }
  const sealed = await encryptJson(keys.key, payload)
  const server: Phone['server'] = (url, headers) => {
    if (!url.endsWith(`/api/sync/${keys.id}`)) return { status: 404, body: '{}' }
    if (headers.Authorization !== `Bearer ${keys.auth}`) return { status: 403, body: '{}' }
    return { status: 200, body: JSON.stringify({ version: 1, data: sealed, updatedAt: new Date().toISOString() }) }
  }
  return { sealed, server, keys, keychain: new Map([['auragruzzolo-codice', code]]) }
}

test('le chiavi e i dati sono gli stessi della sincronizzazione', async () => {
  const code = newCode()
  const d = sample()
  const { keys, sealed } = await vault(d, code)
  const mine = widgetKeys(code)
  expect([mine.id, mine.auth]).toEqual([keys.id, keys.auth])
  const read = openVault(mine.key, sealed)
  const month = monthOf(today())
  expect(monthSpending(read, month)).toEqual(monthSpending(d, month))
  expect(read.transactions.map((t) => t.note)).toContain('Pizza à la carte 🍕')
  expect(() => openVault(widgetKeys(newCode()).key, sealed)).toThrow()
})

test.each(['small', 'medium', 'large'])('il widget %s mostra speso e quanto resta', async (family) => {
  const d = sample()
  const { flow, free } = monthSpending(d, monthOf(today()))
  const { shown, done } = await runWidget({ family, ...(await vault(d, newCode())) })
  const all = texts(shown)
  expect(all).toContain(exact(flow.expense))
  expect(all).toContain('Restano')
  expect(all).toContain(exact(free))
  if (family !== 'small') expect(all).toContain(exact(flow.fixedToCome))
  if (family === 'large') expect(all).toContain('Pizza à la carte 🍕')
  expect(done).toBe(true)
})

test('la barra non esce mai dal suo spazio', async () => {
  for (const monthlyBudget of [100, 5000, 45000, 60000, 10_000_000]) {
    const { shown } = await runWidget({ family: 'small', ...(await vault(sample({ monthlyBudget }), newCode())) })
    const image = shown!.children.find((c) => c.type === 'image')!.image!
    for (const p of image.pills) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x + p.w).toBeLessThanOrEqual(image.size.width + 0.001)
    }
  }
})

test('senza budget non ne parla, e oltre il budget lo dice', async () => {
  const none = await runWidget({ family: 'medium', ...(await vault(sample({ budgetMode: 'nessuno' }), newCode())) })
  expect(texts(none.shown).join(' ')).not.toMatch(/budget|Restano/)
  expect(texts(none.shown)).toContain('Il mese scorso a oggi')
  const over = await runWidget({ family: 'small', ...(await vault(sample({ monthlyBudget: 10000 }), newCode())) })
  expect(texts(over.shown)).toContain('⚠ Oltre il budget')
})

test('senza budget la barra è divisa per categorie, e le parti fanno il totale', async () => {
  const names = ['Spesa', 'Casa e affitto', 'Trasporti', 'Ristoranti', 'Salute', 'Viaggi']
  const spread = names.map((n, i) => tx({ amount: i === 0 ? 500000 : 100 * (i + 1), date: today(), categoryId: catId(n) }))
  for (const transactions of [spread.slice(0, 1), spread]) {
    const v = await vault(sample({ budgetMode: 'nessuno' }, { transactions }), newCode())
    for (const family of ['small', 'medium', 'large']) {
      const { shown } = await runWidget({ family, ...v })
      const { pills, size } = shown!.children.find((c) => c.type === 'image')!.image!
      expect(pills.length).toBe(Math.min(5, transactions.length))
      for (const p of pills) expect(p.w).toBeGreaterThan(0)
      expect(pills.at(-1)!.x + pills.at(-1)!.w).toBeCloseTo(size.width)
      expect(texts(shown)).toContain(data().categories.find((c) => c.name === 'Spesa')!.emoji)
      if (family === 'large') expect(texts(shown)).toContain(transactions.length > 5 ? 'Il resto' : 'Spesa')
    }
  }
  // con il budget resta la barra del budget
  const { shown } = await runWidget({ family: 'large', ...(await vault(sample({}, { transactions: spread }), newCode())) })
  expect(texts(shown)).not.toContain('Il resto')
})

test('chi ha appena cominciato non vede errori', async () => {
  const empty = data({ settings: { ...data().settings, budgetMode: 'nessuno' } })
  for (const family of ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular']) {
    const { shown } = await runWidget({ family, ...(await vault(empty, newCode())) })
    expect(texts(shown).join(' ')).toContain(exact(0))
  }
})

test('senza rete mostra l’ultima copia, che resta cifrata, e lo dice', async () => {
  const d = sample()
  const phone = { family: 'small', files: new Map<string, string>(), ...(await vault(d, newCode())) }
  await runWidget(phone)
  expect([...phone.files.values()].join()).not.toContain('Pizza')
  const { shown } = await runWidget({ ...phone, server: () => null })
  expect(texts(shown)).toContain(exact(monthSpending(d, monthOf(today())).flow.expense))
  expect(texts(shown).join(' ')).toContain('Senza rete')
  // e senza nemmeno una copia, una frase chiara
  const first = await runWidget({ ...phone, files: new Map(), server: () => null })
  expect(texts(first.shown).join(' ')).toContain('Senza rete')
})

test('il codice si chiede una volta, si controlla e resta nel portachiavi', async () => {
  const code = newCode()
  const { server } = await vault(sample(), code)
  const keychain = new Map<string, string>()
  const { alerts, made } = await runWidget({
    server,
    keychain,
    // un codice di gruppo, uno sbagliato, quello giusto, poi «Anteprima piccolo»
    answers: [{ text: newCode(15), tap: 0 }, { tap: -1 }, { text: newCode(), tap: 0 }, { tap: -1 }, { text: formatCode(code).toLowerCase(), tap: 0 }, { tap: 0 }],
  })
  expect(alerts.map((a) => a.title)).toEqual(['Collega AuraGruzzolo', 'Il codice non è completo', 'Collega AuraGruzzolo', 'Non riesco a collegarmi', 'Collega AuraGruzzolo', 'Widget di AuraGruzzolo'])
  expect([...keychain.values()]).toEqual([code])
  expect(made.at(-1)?.presented).toBe('small')
  // rinunciare non salva niente, e il widget senza codice porta a scriverlo
  const quit = await runWidget({ server, answers: [{ tap: -1 }] })
  expect(quit.keychain.size).toBe(0)
  const blank = await runWidget({ server, family: 'small' })
  expect(blank.shown?.url).toContain('scriptable:')
})

test('un titolo lungo si accorcia, la cifra no', async () => {
  const long = tx({ amount: 4530, note: 'Spesa al supermercato per il pranzo di Natale', date: today() })
  const { shown } = await runWidget({ family: 'large', ...(await vault(sample({}, { transactions: [long] }), newCode())) })
  expect(texts(shown)).toContain('Spesa al supermercato…')
  expect(texts(shown)).toContain(exact(4530))
})

test('i movimenti di altri mesi non compaiono tra gli ultimi', async () => {
  const old = tx({ amount: 777, note: 'Vecchia', date: `${shiftMonth(monthOf(today()), -1)}-10` })
  const { shown } = await runWidget({ family: 'large', ...(await vault(sample({}, { transactions: [old] }), newCode())) })
  expect(texts(shown)).not.toContain('Vecchia')
})
