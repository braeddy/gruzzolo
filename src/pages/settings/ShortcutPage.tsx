import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Button, Card, Notice, SectionTitle } from '../../components/ui'

// Come dire a Siri "aggiungi una spesa": l'app si apre con il modulo già compilato.
// Funziona perché la pagina del nuovo movimento legge importo, nota, categoria e data dall'indirizzo.

// l'indirizzo dell'app, qualunque sia l'account su cui è pubblicata
const base = typeof location !== 'undefined' ? location.origin : ''
const url = `${base}/movimenti/nuovo?importo=IMPORTO&nota=NOTA`

const steps = [
  'Apri l’app Comandi dell’iPhone (quella grigia con i quadrati colorati) e tocca + in alto a destra.',
  'Tocca «Aggiungi azione», cerca «Chiedi input» e scegli il tipo Numero. Come domanda scrivi: Quanto hai speso?',
  'Aggiungi un’altra azione «Chiedi input», tipo Testo, con la domanda: Per cosa?',
  'Aggiungi l’azione «Apri URL» e incolla l’indirizzo qui sotto.',
  'Nell’indirizzo cancella la parola IMPORTO e, al suo posto, scegli il primo «Input fornito»; poi cancella NOTA e metti il secondo.',
  'In alto dai il nome al comando, per esempio «Aggiungi spesa»: quello è quello che dirai a Siri.',
]

export function ShortcutPage() {
  const [copied, setCopied] = useState(false)
  return (
    <Screen title="Scorciatoia per Siri" back="/impostazioni">
      <div className="space-y-4">
        <Card>
          <p className="text-base">
            Puoi registrare una spesa senza aprire l’app: dici <strong>«Ehi Siri, aggiungi spesa»</strong>, rispondi a due domande e AuraGruzzolo si apre con il
            movimento già compilato. Tocchi Salva e hai finito.
          </p>
          <p className="mt-2 text-sm text-muted">Si prepara una volta sola, in due minuti. Serve l’app Comandi, che c’è già su ogni iPhone.</p>
        </Card>

        <Notice tone="warn">
          <strong>Importante:</strong> il comando apre AuraGruzzolo in Safari, non nell’app sulla schermata Home, e Safari tiene i suoi dati separati. Una volta sola, apri
          AuraGruzzolo in Safari e collegalo con il codice di sincronizzazione (Profilo → Sincronizzazione): così la spesa salvata lì arriva anche nell’app.
        </Notice>

        <SectionTitle>L’indirizzo da incollare</SectionTitle>
        <Card>
          <p className="font-mono text-sm break-all">{url}</p>
          <Button
            variant="secondary"
            className="mt-3 w-full"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              } catch {
                setCopied(false)
              }
            }}
          >
            {copied ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
            {copied ? 'Copiato' : 'Copia l’indirizzo'}
          </Button>
        </Card>

        <SectionTitle>Passo per passo</SectionTitle>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3 rounded-2xl bg-card p-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-base font-bold text-brand-ink">{i + 1}</span>
              <span className="min-w-0 flex-1 text-base">{s}</span>
            </li>
          ))}
        </ol>

        <Card>
          <p className="text-base font-semibold">Buono a sapersi</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
            <li>
              Puoi anche aggiungere <span className="font-mono text-sm">&categoria=Spesa</span> all’indirizzo per avere già la categoria giusta.
            </li>
            <li>Lo stesso indirizzo funziona come scorciatoia sul computer o in un segnalibro.</li>
          </ul>
        </Card>
      </div>
    </Screen>
  )
}
