import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { isUrdu } from './VoiceNote'

/**
 * A small, safe Markdown renderer for plans and notes: headings, lists, checkboxes,
 * bold, italic, code, links and quotes. It builds React elements, never raw HTML.
 */
export function Markdown({ text, className }: { text: string; className?: string }) {
  const lines = text.replace(/\r/g, '').split('\n')
  const out: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const h = /^(#{1,3})\s+(.*)$/.exec(line)
    if (h) {
      const lvl = h[1].length
      const cls = lvl === 1 ? 'text-2xl font-semibold mt-6' : lvl === 2 ? 'text-xl font-semibold mt-6' : 'text-lg font-semibold mt-4'
      out.push(<p key={i} role="heading" aria-level={lvl} dir="auto" className={cls}>{inline(h[2])}</p>)
      i++
      continue
    }
    if (/^>\s?/.test(line)) {
      const block: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i])) block.push(lines[i++].replace(/^>\s?/, ''))
      out.push(<blockquote key={i} dir="auto" className="border-l-2 border-rule-strong pl-4 text-slate">{inline(block.join(' '))}</blockquote>)
      continue
    }
    if (/^\s*([-*]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: string[] = []
      while (i < lines.length && /^\s*([-*]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+[.)])\s+/, ''))
      const Tag = ordered ? 'ol' : 'ul'
      out.push(
        <Tag key={i} className={cn('flex flex-col gap-1 pl-6', ordered ? 'list-decimal' : 'list-disc')}>
          {items.map((it, j) => {
            const box = /^\[( |x)\]\s*(.*)$/i.exec(it)
            return box
              ? <li key={j} dir="auto" className="-ml-6 flex list-none items-start gap-2"><input type="checkbox" checked={box[1] !== ' '} readOnly className="mt-1.5 size-4 accent-[var(--rupee)]" /><span className={cn(box[1] !== ' ' && 'text-faint line-through')}>{inline(box[2])}</span></li>
              : <li key={j} dir="auto">{inline(it)}</li>
          })}
        </Tag>,
      )
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>|\s*([-*]|\d+[.)])\s)/.test(lines[i])) para.push(lines[i++])
    const t = para.join('\n')
    out.push(<p key={i} dir="auto" className={cn('whitespace-pre-wrap', isUrdu(t) && 'urdu leading-loose')}>{inline(t)}</p>)
  }
  return <div className={cn('flex flex-col gap-3 leading-relaxed', className)}>{out}</div>
}

function inline(s: string): ReactNode {
  const parts: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(s))) {
    if (m.index > last) parts.push(s.slice(last, m.index))
    const tok = m[0]
    if (tok.startsWith('**')) parts.push(<strong key={k++}>{tok.slice(2, -2)}</strong>)
    else if (tok.startsWith('`')) parts.push(<code key={k++} className="rounded bg-sunk px-1 py-0.5 text-[0.9em]">{tok.slice(1, -1)}</code>)
    else if (tok.startsWith('[')) {
      const label = tok.slice(1, tok.indexOf(']'))
      parts.push(<a key={k++} href={m[2]} target="_blank" rel="noreferrer" className="text-indigo underline">{label}</a>)
    } else parts.push(<em key={k++}>{tok.slice(1, -1)}</em>)
    last = m.index + tok.length
  }
  if (last < s.length) parts.push(s.slice(last))
  return <Fragment>{parts}</Fragment>
}
