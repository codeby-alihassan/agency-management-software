import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BellOff, BellRing, Send, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAction, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { currentEndpoint, deviceName, turnOffPush, usePushState, type PushPrefs, type PushState } from '@/lib/push'
import { useTurnOn } from '@/features/notifications/PushPrompt'
import { Panel, RowsSkeleton, Section, Switch } from '@/components/ui/bits'
import { Button, IconButton } from '@/components/ui/button'

const sections = [
  { key: 'work', label: 'Work', hint: 'Tasks, projects, clients and meetings' },
  { key: 'money', label: 'Money', hint: 'Entries, bills, loans and profit splits' },
  { key: 'ideas', label: 'Ideas', hint: 'New ideas, replies and voice notes' },
  { key: 'plans', label: 'Plans', hint: 'Goals, decisions and docs' },
]

const about: Record<PushState, { title: string; text: string }> = {
  loading: { title: 'Checking this device…', text: '' },
  on: { title: 'On for this device', text: 'You hear about changes even when the app is closed.' },
  off: { title: 'Off for this device', text: 'Turn them on to hear about changes even when the app is closed.' },
  blocked: { title: 'Blocked on this device', text: 'Notifications for this app are blocked. Open your browser or phone settings, allow notifications for Betterflow, then reopen the app.' },
  install: { title: 'Add the app to your Home Screen first', text: 'On iPhone, open this page in Safari, tap Share, then “Add to Home Screen”. Open Betterflow from the new icon and come back here to turn notifications on.' },
  unsupported: { title: 'Not available in this browser', text: 'Open the app in Chrome, Edge, Firefox or Safari to get notifications. New things still show up in the Inbox.' },
}

export default function NotificationSettings() {
  const { backend } = useCompany()
  if (!backend.push) {
    return (
      <Panel className="p-5">
        <h2 className="font-medium">Notifications need the online version</h2>
        <p className="mt-1 text-sm text-slate">This copy keeps everything on this device only. New things show up in the Inbox.</p>
      </Panel>
    )
  }
  return <CloudSettings />
}

function CloudSettings() {
  const { backend } = useCompany()
  const qc = useQueryClient()
  const state = usePushState()
  const { turnOn, busy } = useTurnOn()
  const [working, setWorking] = useState<'off' | 'test' | null>(null)
  const q = useApi<PushPrefs>('push_prefs')
  const save = useAction<PushPrefs>('save_push_prefs')
  const remove = useAction('push_unsubscribe', { success: 'Device removed' })
  const prefs = q.data
  const here = currentEndpoint()

  async function run(kind: 'off' | 'test', job: () => Promise<void>) {
    setWorking(kind)
    try {
      await job()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setWorking(null)
      qc.invalidateQueries({ queryKey: ['push_prefs'] })
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <Panel className="p-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-soft text-indigo">
            {state === 'on' ? <BellRing className="size-[18px]" /> : <BellOff className="size-[18px]" />}
          </span>
          <div className="min-w-0">
            <h2 className="font-medium">{about[state].title}</h2>
            <p className="mt-1 text-sm text-slate">{about[state].text}</p>
          </div>
        </div>
        {state === 'off' && <Button variant="primary" block className="mt-4" loading={busy} data-help="push.on" onClick={turnOn}>Turn on notifications</Button>}
        {state === 'on' && (
          <div className="mt-4 flex flex-col gap-2">
            <Button block icon={<Send className="size-4" />} loading={working === 'test'} data-help="push.test"
              onClick={() => run('test', async () => {
                await backend.push!.test(here ?? undefined)
                toast.success('Test sent. It should appear in a few seconds.')
              })}>Send a test</Button>
            <Button variant="quiet" block loading={working === 'off'} data-help="push.off" onClick={() => run('off', () => turnOffPush(backend))}>Turn off on this device</Button>
          </div>
        )}
      </Panel>

      {q.isLoading && <RowsSkeleton rows={4} />}
      {q.error && <p className="text-sm text-khata">{q.error.message}</p>}
      {prefs && (
        <Section title="What you hear about" sub="These choices follow you on every device.">
          <Panel className="flex flex-col gap-3 p-5">
            <div data-help="push.everything">
              <Switch
                checked={prefs.everything}
                disabled={save.isPending}
                onChange={(everything) => save.mutate({ everything })}
                label="Every change in the company"
                hint="When this is off, you only hear about things meant for you, like a task given to you or a reply."
              />
            </div>
            {prefs.everything && (
              <div className="border-t border-rule pt-3" data-help="push.own">
                <Switch
                  checked={prefs.own}
                  disabled={save.isPending}
                  onChange={(own) => save.mutate({ own })}
                  label="My own changes too"
                  hint="Get a notification for what you do yourself, not only for what others do."
                />
              </div>
            )}
            {prefs.everything && sections.map((s) => (
              <div key={s.key} className="border-t border-rule pt-3" data-help={`push.section.${s.key}`}>
                <Switch
                  checked={prefs.sections.includes(s.key)}
                  disabled={save.isPending}
                  onChange={(on) => save.mutate({ sections: on ? [...prefs.sections, s.key] : prefs.sections.filter((x) => x !== s.key) })}
                  label={s.label}
                  hint={s.hint}
                />
              </div>
            ))}
          </Panel>
        </Section>
      )}

      {!!prefs?.devices.length && (
        <Section title="Your devices">
          <Panel className="divide-y divide-rule px-5">
            {prefs.devices.map((d) => (
              <div key={d.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{deviceName(d.user_agent)}</p>
                  <p className="text-sm text-slate">{d.endpoint === here ? 'This device' : `Added ${new Date(d.created_at).toLocaleDateString()}`}</p>
                </div>
                {d.endpoint !== here && (
                  <IconButton label="Remove this device" data-help="push.remove" disabled={remove.isPending} onClick={() => remove.mutate({ id: d.id })}><Trash2 className="size-4" /></IconButton>
                )}
              </div>
            ))}
          </Panel>
        </Section>
      )}
    </div>
  )
}
