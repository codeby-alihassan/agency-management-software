import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ArrowLeft, Menu } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/lib/cn'
import { useDesktop } from '@/lib/hooks'
import { drawer } from '@/app/drawer'
import { locate } from '@/app/nav'

export function Page({ children, className, width = 'normal' }: { children: ReactNode; className?: string; width?: 'normal' | 'wide' | 'narrow' }) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'mx-auto w-full px-4 pb-32 md:px-8 md:pt-8 md:pb-16',
        width === 'normal' && 'max-w-3xl',
        width === 'wide' && 'max-w-5xl',
        width === 'narrow' && 'max-w-2xl',
        className,
      )}
    >
      {children}
    </motion.main>
  )
}

/**
 * The page title. On a phone it is the sticky top bar, Discord style: the menu button (or back
 * on a detail page), the title, and the page's own actions. On a computer it is a large heading.
 */
export function PageHeader({ title, sub, actions, back, className, children }: {
  title: ReactNode
  sub?: ReactNode
  actions?: ReactNode
  back?: string | true
  className?: string
  children?: ReactNode
}) {
  const nav = useNavigate()
  const desktop = useDesktop()
  const loc = useLocation()
  // the open sub-page (e.g. "Done" under Bills) shows under the title on a phone
  const child = back ? undefined : locate(loc)?.child
  const goBack = () => (back === true ? nav(-1) : nav(back!))

  if (!desktop) {
    return (
      <header className={cn('mb-4', className)}>
        <div className="safe-top sticky top-0 z-30 -mx-4 border-b border-rule/70 bg-paper/90 backdrop-blur-md">
          <div className="flex h-14 items-center gap-1 px-1.5">
            {back ? (
              <button type="button" onClick={goBack} aria-label="Back" data-help="common.back"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate active:bg-sunk">
                <ArrowLeft className="size-[22px]" />
              </button>
            ) : (
              <button type="button" onClick={drawer.open} aria-label="Open menu" data-help="common.menu"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate active:bg-sunk">
                <Menu className="size-[22px]" />
              </button>
            )}
            <div className="min-w-0 flex-1 px-1">
              <h1 className="truncate text-[17px] leading-tight font-semibold tracking-tight">{title}</h1>
              {child && <p className="truncate text-xs text-slate">{child.label}</p>}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-1 pr-1">{actions}</div>}
          </div>
        </div>
        {sub && <div className="mt-3 text-slate">{sub}</div>}
        {children && <div className="mt-4 flex flex-col gap-3">{children}</div>}
      </header>
    )
  }

  return (
    <header className={cn('mb-7 flex flex-col gap-3', className)}>
      <div className="flex items-start gap-2">
        {back && (
          <button
            type="button"
            onClick={goBack}
            className="-ml-2 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-slate hover:bg-sunk hover:text-ink"
            aria-label="Back"
            data-help="common.back"
          >
            <ArrowLeft className="size-5" />
          </button>
        )}
        <div className="min-w-0 flex-1 pt-1">
          <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">{title}</h1>
          {sub && <div className="mt-1 text-slate">{sub}</div>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1.5 pt-0.5">{actions}</div>}
      </div>
      {children}
    </header>
  )
}
