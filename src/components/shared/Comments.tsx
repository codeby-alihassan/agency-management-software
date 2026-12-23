import { useState, type ReactNode } from 'react'
import { Send } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { ago } from '@/lib/dates'
import type { Comment } from '@/lib/types'
import { Avatar } from '@/components/ui/bits'
import { IconButton } from '@/components/ui/button'
import { VoiceNote } from './VoiceNote'

/** Discussion on any record. `extra` lets a page add a voice-reply button next to the text box. */
export function Comments({ entityType, entityId, canComment = true, extra, placeholder = 'Write a comment' }: {
  entityType: string
  entityId: string
  canComment?: boolean
  extra?: ReactNode
  placeholder?: string
}) {
  const { me } = useCompany()
  const list = useApi<Comment[]>('list_comments', { entity_type: entityType, entity_id: entityId })
  const [text, setText] = useState('')
  const add = useAction<Comment>('add_comment', { onSuccess: () => setText('') })
  const send = () => text.trim() && add.mutate({ entity_type: entityType, entity_id: entityId, body: text.trim() })

  return (
    <div className="flex flex-col gap-4">
      {(list.data ?? []).length > 0 && (
        <ul className="flex flex-col gap-4">
          {list.data!.map((c) => (
            <li key={c.id} className="flex gap-3">
              <Avatar name={c.author_name} color={c.author_color} size={30} />
              <div className="min-w-0 flex-1">
                <p className="text-sm"><span className="font-medium">{c.created_by === me.id ? 'You' : c.author_name}</span> <span className="text-faint">{ago(c.created_at)}</span></p>
                {c.body && <p className="mt-0.5 whitespace-pre-wrap break-words">{c.body}</p>}
                {c.voice && <div className="mt-1.5"><VoiceNote file={c.voice} compact /></div>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canComment && (
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send() }}
            rows={1}
            placeholder={placeholder}
            className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-rule-strong bg-sheet px-3 py-2.5 text-base placeholder:text-faint focus:border-indigo focus:outline-none"
          />
          {extra}
          <IconButton label="Send" onClick={send} disabled={!text.trim() || add.isPending} className="size-11 bg-ink text-on-ink hover:bg-ink hover:text-on-ink disabled:opacity-30"><Send className="size-4" /></IconButton>
        </div>
      )}
    </div>
  )
}
