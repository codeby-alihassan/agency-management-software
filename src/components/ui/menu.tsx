import type { ReactNode } from 'react'
import { DropdownMenu } from 'radix-ui'
import { MoreHorizontal } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  hidden?: boolean
  disabled?: boolean
}

export function Menu({ items, trigger, label = 'More actions', align = 'end' }: { items: MenuItem[]; trigger?: ReactNode; label?: string; align?: 'start' | 'end' }) {
  const shown = items.filter((i) => !i.hidden)
  if (!shown.length) return null
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        {trigger ?? (
          <button type="button" aria-label={label} className="inline-flex size-10 items-center justify-center rounded-lg text-slate hover:bg-sunk hover:text-ink">
            <MoreHorizontal className="size-5" />
          </button>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          className="z-50 min-w-48 rounded-xl border border-rule bg-sheet p-1 shadow-lift data-[state=open]:animate-in"
        >
          {shown.map((i) => (
            <DropdownMenu.Item
              key={i.label}
              disabled={i.disabled}
              onSelect={i.onSelect}
              className={cn(
                'flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-base outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-sunk',
                i.danger && 'text-khata',
              )}
            >
              {i.icon && <span className="text-faint [&>svg]:size-4">{i.icon}</span>}
              {i.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
