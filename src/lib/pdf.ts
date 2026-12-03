import { jsPDF } from 'jspdf'

// I PDF dei resoconti (mese, anno, viaggio di un gruppo), disegnati qui senza passare dalla pagina: si salvano in una
// cartella e si rileggono anche tra anni. Un resoconto è un elenco di blocchi; questo file li mette su fogli A4.
// Si carica solo quando serve (import dinamico dalla pagina del resoconto).

export type Block =
  | { type: 'title'; text: string; sub?: string }
  | { type: 'hero'; label: string; value: string; note?: string }
  | { type: 'stats'; items: { label: string; value: string }[] }
  | { type: 'heading'; text: string }
  | { type: 'bars'; items: { label: string; value: number; right: string }[] }
  | { type: 'compare'; items: { label: string; value: number; usual: number; highlight: boolean; note: string }[] }
  | { type: 'pace'; daily: number[]; days: number; budget: number | null; note: string }
  | { type: 'split'; income: number; needs: number; wants: number; saved: number }
  | { type: 'columns'; items: { label: string; value: number; ref?: number | null }[]; note?: string }
  | { type: 'list'; items: { left: string; right: string; sub?: string }[] }
  | { type: 'text'; text: string; muted?: boolean }
  | { type: 'pagebreak' }

const ink = '#14201b'
const muted = '#4d5a54'
const fill = '#f0f0ea'
const grid = '#d9d8d0'
const out = '#eb6834'
const outLight = '#f4a585'
const saved = '#1baf7a'

const page = { w: 210, h: 297, m: 16 }
const width = page.w - page.m * 2

/** i caratteri dei font standard del PDF: niente emoji, segni tipografici semplificati */
export function pdfText(s: string) {
  return s
    .replace(/[−–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/→/g, '->')
    .replace(/[  ]/g, ' ')
    .replace(/[^\u0000-ÿ€]/gu, '')
    .replace(/ {2,}/g, ' ')
    .trim()
}

export function buildPdf(title: string, blocks: Block[]) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.setProperties({ title: pdfText(title), creator: 'AuraGruzzolo' })
  let y = page.m
  let pageNo = 1

  const color = (hex: string, what: 'fill' | 'draw' | 'text') => {
    if (what === 'fill') doc.setFillColor(hex)
    else if (what === 'draw') doc.setDrawColor(hex)
    else doc.setTextColor(hex)
  }
  const font = (size: number, bold = false, c = ink) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    color(c, 'text')
  }
  const footer = () => {
    font(8, false, muted)
    doc.text(pdfText(`AuraGruzzolo - ${title} - pagina ${pageNo}`), page.m, page.h - 8)
  }
  const newPage = () => {
    footer()
    doc.addPage()
    pageNo++
    y = page.m
  }
  const ensure = (h: number) => {
    if (y + h > page.h - 16) newPage()
  }
  const lines = (text: string, size: number, maxW = width) => {
    doc.setFontSize(size)
    return doc.splitTextToSize(pdfText(text), maxW) as string[]
  }
  const textRight = (text: string, x: number, yy: number) => doc.text(pdfText(text), x, yy, { align: 'right' })

  for (const b of blocks) {
    switch (b.type) {
      case 'title': {
        ensure(20)
        font(20, true)
        doc.text(pdfText(b.text), page.m, y + 7)
        y += 10
        if (b.sub) {
          font(10, false, muted)
          doc.text(pdfText(b.sub), page.m, y + 4)
          y += 7
        }
        y += 4
        break
      }
      case 'hero': {
        ensure(28)
        color(fill, 'fill')
        doc.roundedRect(page.m, y, width, b.note ? 28 : 22, 3, 3, 'F')
        font(10, false, muted)
        doc.text(pdfText(b.label), page.m + 5, y + 7)
        font(22, true)
        doc.text(pdfText(b.value), page.m + 5, y + 17)
        if (b.note) {
          font(9.5, false, muted)
          doc.text(lines(b.note, 9.5, width - 10)[0] ?? '', page.m + 5, y + 24)
        }
        y += (b.note ? 28 : 22) + 5
        break
      }
      case 'stats': {
        ensure(16)
        const w = width / b.items.length
        b.items.forEach((it, i) => {
          font(9, false, muted)
          doc.text(pdfText(it.label), page.m + i * w, y + 4)
          font(13, true)
          doc.text(pdfText(it.value), page.m + i * w, y + 11)
        })
        y += 17
        break
      }
      case 'heading': {
        ensure(14)
        y += 2
        font(13, true)
        doc.text(pdfText(b.text), page.m, y + 5)
        y += 9
        break
      }
      case 'bars': {
        const max = Math.max(1, ...b.items.map((i) => i.value))
        for (const it of b.items) {
          ensure(10)
          font(10)
          doc.text(pdfText(it.label), page.m, y + 4)
          font(10, true)
          textRight(it.right, page.m + width, y + 4)
          color(fill, 'fill')
          doc.roundedRect(page.m, y + 6, width, 2.2, 1.1, 1.1, 'F')
          color(out, 'fill')
          doc.roundedRect(page.m, y + 6, Math.max(1.5, (it.value / max) * width), 2.2, 1.1, 1.1, 'F')
          y += 11
        }
        y += 2
        break
      }
      case 'compare': {
        const max = Math.max(1, ...b.items.map((i) => Math.max(i.value, i.usual)))
        for (const it of b.items) {
          ensure(14)
          font(10)
          doc.text(pdfText(it.label), page.m, y + 4)
          font(9.5, it.highlight, it.highlight ? '#b3401e' : muted)
          textRight(it.note, page.m + width, y + 4)
          color(fill, 'fill')
          doc.roundedRect(page.m, y + 6, width, 3, 1.5, 1.5, 'F')
          color(it.highlight ? out : '#b4b2a9', 'fill')
          doc.roundedRect(page.m, y + 6, Math.max(1.5, (it.value / max) * width), 3, 1.5, 1.5, 'F')
          if (it.usual > 0) {
            color(ink, 'fill')
            doc.rect(page.m + (it.usual / max) * width - 0.4, y + 4.8, 0.8, 5.4, 'F')
          }
          y += 13
        }
        y += 1
        break
      }
      case 'pace': {
        const h = 46
        ensure(h + 12)
        const last = b.daily.at(-1) ?? 0
        const max = Math.max(1, last, b.budget ?? 0) * 1.08
        const X = (day: number) => page.m + (width * day) / b.days
        const Y = (v: number) => y + h - (h * v) / max
        color(grid, 'draw')
        doc.setLineWidth(0.3)
        doc.line(page.m, y + h, page.m + width, y + h)
        if (b.budget !== null) {
          color(muted, 'draw')
          doc.setLineDashPattern([1.6, 1.2], 0)
          doc.line(X(0), Y(0), X(b.days), Y(b.budget))
          doc.setLineDashPattern([], 0)
        }
        color(out, 'draw')
        doc.setLineWidth(0.8)
        let px = X(0)
        let py = Y(0)
        b.daily.forEach((v, i) => {
          const nx = X(i + 1)
          const ny = Y(v)
          doc.line(px, py, nx, ny)
          px = nx
          py = ny
        })
        color(out, 'fill')
        doc.circle(px, py, 1.2, 'F')
        doc.setLineWidth(0.2)
        font(8, false, muted)
        doc.text('1', X(0), y + h + 4)
        textRight(String(b.days), X(b.days), y + h + 4)
        y += h + 7
        font(9.5, false, muted)
        for (const l of lines(b.note, 9.5)) {
          ensure(5)
          doc.text(l, page.m, y + 3)
          y += 4.5
        }
        y += 3
        break
      }
      case 'split': {
        ensure(26)
        const base = Math.max(1, b.income, b.needs + b.wants + b.saved)
        const parts = [
          { label: 'Necessità', v: b.needs, c: out, ref: 'max 50%' },
          { label: 'Desideri', v: b.wants, c: outLight, ref: 'max 30%' },
          { label: 'Risparmio', v: b.saved, c: saved, ref: 'almeno 20%' },
        ]
        color(fill, 'fill')
        doc.roundedRect(page.m, y + 2, width, 8, 2, 2, 'F')
        let x = page.m
        for (const p of parts) {
          const w = (p.v / base) * width
          if (w > 0.3) {
            color(p.c, 'fill')
            doc.rect(x, y + 2, w, 8, 'F')
            x += w
          }
        }
        color(ink, 'fill')
        for (const ref of [0.5, 0.8]) doc.rect(page.m + width * ref - 0.3, y, 0.6, 12, 'F')
        const colW = width / 3
        parts.forEach((p, i) => {
          color(p.c, 'fill')
          doc.rect(page.m + i * colW, y + 15, 3, 3, 'F')
          font(9.5, true)
          doc.text(pdfText(`${p.label} ${Math.round((p.v / base) * 100)}%`), page.m + i * colW + 5, y + 17.6)
          font(8.5, false, muted)
          doc.text(pdfText(`consigliato ${p.ref}`), page.m + i * colW + 5, y + 21.6)
        })
        y += 27
        break
      }
      case 'columns': {
        const h = 44
        ensure(h + 14)
        const max = Math.max(1, ...b.items.map((i) => Math.max(i.value, i.ref ?? 0))) * 1.1
        const slot = width / Math.max(1, b.items.length)
        const bw = Math.min(9, slot * 0.6)
        color(grid, 'draw')
        doc.setLineWidth(0.3)
        doc.line(page.m, y + h, page.m + width, y + h)
        b.items.forEach((it, i) => {
          const cx = page.m + slot * i + slot / 2
          const bh = (it.value / max) * h
          color(out, 'fill')
          if (bh > 0.2) doc.rect(cx - bw / 2, y + h - bh, bw, bh, 'F')
          if (it.ref) {
            color(ink, 'fill')
            doc.rect(cx - bw / 2 - 1, y + h - (it.ref / max) * h - 0.3, bw + 2, 0.6, 'F')
          }
          font(8, false, muted)
          doc.text(pdfText(it.label), cx, y + h + 4, { align: 'center' })
        })
        y += h + 8
        if (b.note) {
          font(9.5, false, muted)
          for (const l of lines(b.note, 9.5)) {
            ensure(5)
            doc.text(l, page.m, y + 3)
            y += 4.5
          }
        }
        y += 3
        break
      }
      case 'list': {
        for (const it of b.items) {
          const subLines = it.sub ? lines(it.sub, 9, width - 40) : []
          ensure(7 + subLines.length * 4.2)
          font(10.5)
          doc.text(lines(it.left, 10.5, width - 42)[0] ?? '', page.m, y + 4)
          font(10.5, true)
          textRight(it.right, page.m + width, y + 4)
          y += 5.5
          font(9, false, muted)
          for (const l of subLines) {
            doc.text(l, page.m, y + 3)
            y += 4.2
          }
          color(grid, 'draw')
          doc.setLineWidth(0.2)
          doc.line(page.m, y + 1.5, page.m + width, y + 1.5)
          y += 3.5
        }
        y += 2
        break
      }
      case 'text': {
        font(10.5, false, b.muted ? muted : ink)
        for (const l of lines(b.text, 10.5)) {
          ensure(6)
          doc.text(l, page.m, y + 4)
          y += 5.2
        }
        y += 3
        break
      }
      case 'pagebreak': {
        newPage()
        break
      }
    }
  }
  footer()
  return doc.output('blob')
}

/**
 * Sul telefono si apre il menu di condivisione («Salva su File», Google Drive...), sul computer si scarica.
 * Va chiamata dal tocco: il telefono permette di condividere solo subito dopo un tocco.
 */
export async function deliverPdf(blob: Blob, name: string): Promise<'condiviso' | 'scaricato' | 'annullato'> {
  const file = new File([blob], name, { type: 'application/pdf' })
  const touch = 'ontouchstart' in window
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return 'condiviso'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'annullato'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'scaricato'
}
