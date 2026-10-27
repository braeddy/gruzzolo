import { useState, type ReactNode } from 'react'
import { glossary, type GlossaryKey } from '../lib/labels'

/** parola difficile sottolineata a puntini: toccandola appare la spiegazione in parole semplici */
export function Term({ word, children }: { word: GlossaryKey; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline font-[inherit] text-[length:inherit] underline decoration-muted decoration-dotted decoration-2 underline-offset-4"
      >
        {children ?? glossary[word].word}
      </button>
      {open && (
        <span role="note" className="my-2 block rounded-xl bg-fill p-3 text-base font-normal text-ink">
          <strong>{glossary[word].word}:</strong> {glossary[word].text}
        </span>
      )}
    </>
  )
}
