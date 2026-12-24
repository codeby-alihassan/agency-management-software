import type { ReactNode } from 'react'
import { Drawer } from 'vaul'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useDesktop } from '@/lib/hooks'
import { OwnerPicker } from '@/components/shared/OwnerPicker'

/** Bottom sheet on phones, side panel on larger screens. */
export function Sheet({ open, onOpenChange, title, description, children, footer, wide, dismissible = true, askOwner = true }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  dismissible?: boolean
  /** Sheets with a footer save something, so they ask which owner is doing it. */
  askOwner?: boolean
}) {
  const desktop = useDesktop()
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} direction={desktop ? 'right' : 'bottom'} dismissible={dismissible} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40" />
        <Drawer.Content
          aria-describedby={undefined}
          className={cn(
            'fixed z-50 flex flex-col bg-paper outline-none',
            desktop
              ? cn('inset-y-2 right-2 rounded-2xl shadow-lift', wide ? 'w-[min(720px,calc(100vw-1rem))]' : 'w-[min(480px,calc(100vw-1rem))]')
              : 'inset-x-0 bottom-0 max-h-[94dvh] rounded-t-2xl',
          )}
        >
          {!desktop && <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-rule-strong" aria-hidden />}
          <div className="flex items-start gap-3 px-5 pt-4 pb-3">
            <div className="min-w-0 flex-1">
              <Drawer.Title className="text-lg font-semibold tracking-tight">{title}</Drawer.Title>
              {description && <Drawer.Description className="mt-0.5 text-sm text-slate">{description}</Drawer.Description>}
            </div>
            <Drawer.Close className="-mr-2 -mt-1 inline-flex size-9 items-center justify-center rounded-lg text-slate hover:bg-sunk hover:text-ink" aria-label="Close">
              <X className="size-5" />
            </Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5" data-vaul-no-drag={desktop ? '' : undefined}>
            {children}
          </div>
          {footer && <div className="safe-bottom border-t border-rule bg-paper px-5 py-3">{askOwner && <OwnerPicker className="mb-3" />}{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
