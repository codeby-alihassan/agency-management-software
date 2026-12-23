import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { AlertDialog } from 'radix-ui'
import { Button } from './button'
import { Textarea } from './field'

interface Opts {
  title: string
  body?: ReactNode
  confirm?: string
  danger?: boolean
  /** ask for a reason; resolves with the text */
  reason?: string
}
type Ask = (o: Opts) => Promise<string | false>

const Ctx = createContext<Ask>(async () => false)
export const useConfirm = () => useContext(Ctx)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Opts | null>(null)
  const [text, setText] = useState('')
  const resolver = useRef<(v: string | false) => void>(null)
  const ask = useCallback<Ask>((o) => {
    setText('')
    setOpts(o)
    return new Promise((res) => {
      resolver.current = res
    })
  }, [])
  const close = (v: string | false) => {
    resolver.current?.(v)
    setOpts(null)
  }
  return (
    <Ctx.Provider value={ask}>
      {children}
      <AlertDialog.Root open={!!opts} onOpenChange={(o) => !o && close(false)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[60] bg-[rgb(13_19_34/0.45)]" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-[61] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-sheet p-5 shadow-lift">
            <AlertDialog.Title className="text-lg font-semibold tracking-tight">{opts?.title}</AlertDialog.Title>
            {opts?.body ? (
              <AlertDialog.Description asChild>
                <div className="mt-2 text-slate">{opts.body}</div>
              </AlertDialog.Description>
            ) : (
              <AlertDialog.Description className="sr-only">{opts?.title}</AlertDialog.Description>
            )}
            {opts?.reason && (
              <Textarea className="mt-4" rows={2} autoFocus placeholder={opts.reason} value={text} onChange={(e) => setText(e.target.value)} />
            )}
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="ghost">Cancel</Button>
              </AlertDialog.Cancel>
              <Button
                variant={opts?.danger ? 'danger' : 'primary'}
                disabled={!!opts?.reason && !text.trim()}
                onClick={() => close(opts?.reason ? text.trim() : 'yes')}
              >
                {opts?.confirm ?? 'Confirm'}
              </Button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </Ctx.Provider>
  )
}
