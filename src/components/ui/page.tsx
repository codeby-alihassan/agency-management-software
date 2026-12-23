import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/lib/cn'

export function Page({ children, className, width = 'normal' }: { children: ReactNode; className?: string; width?: 'normal' | 'wide' | 'narrow' }) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'mx-auto w-full px-4 pt-4 pb-32 md:px-8 md:pt-8 md:pb-16',
        width === 'normal' && 'max-w-5xl',
        width === 'wide' && 'max-w-7xl',
        width === 'narrow' && 'max-w-2xl',
        className,
      )}
    >
      {children}
    </motion.main>
  )
}

export function PageHeader({ title, sub, actions, back, className, children }: {
  title: ReactNode
  sub?: ReactNode
  actions?: ReactNode
  back?: string | true
  className?: string
  children?: ReactNode
}) {
  const nav = useNavigate()
  return (
    <header className={cn('mb-5 flex flex-col gap-3 md:mb-7', className)}>
      <div className="flex items-start gap-2">
        {back && (
          <button
            type="button"
            onClick={() => (back === true ? nav(-1) : nav(back))}
            className="-ml-2 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-slate hover:bg-sunk hover:text-ink"
            aria-label="Back"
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
