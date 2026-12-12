import { useEffect, useState } from 'react'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
  listButton,
} from '@/components/Dialog'
import { GlassButton } from '@/components/liquid-glass'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { useShell } from '@/features/shell/shellContext'
import {
  type Binding,
  bindingFrom,
  bindingLabel,
  SHORTCUTS,
  type ShortcutId,
  sameBinding,
} from '@/features/shortcuts/keys'
import { setRecording, useBindings } from '@/features/shortcuts/useShortcuts'
import { isMac } from '@/features/switcher/useNavigationKeys'
import type { DialogController } from '@/lib/dialog'
import { getSettings, updateSettings, useSettings } from './settingsStore'

/** The shortcuts by what they act on, in the card's order. More groups come as shortcuts are added. */
const GROUPS: { title: string; ids: ShortcutId[] }[] = [
  { title: 'Voice', ids: ['mute', 'deafen'] },
  { title: 'Shared screen', ids: ['fullscreen', 'streamSound', 'pen'] },
]
const labelOf = (id: ShortcutId) => SHORTCUTS.find((shortcut) => shortcut.id === id)?.label ?? id

/** The key chip, as push to talk's: the same 24 px capsule, in mono. */
const chip =
  'ts-mono inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-2 leading-none transition-colors duration-150'

/**
 * Settings' row for the shortcuts: one line that opens their own card in Settings' place, with
 * room for more of them than Settings would have.
 */
export function ShortcutsSetting() {
  const { openShortcuts } = useShell()
  return (
    <div className="flex min-h-10 items-center justify-between gap-4">
      <span className="flex flex-col">
        <span className="text-[15px] leading-5 text-(--ts-text)">Keyboard shortcuts</span>
        <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
          Keys for your mic, deafen and shared screens.
        </span>
      </span>
      <button type="button" className={listButton} onClick={openShortcuts}>
        Change keys
      </button>
    </div>
  )
}

/**
 * The shortcuts and their keys on this device, in groups. A press on a key chip waits for the
 * new key: Backspace clears it, Escape keeps the old one. A key another shortcut had moves here,
 * and that one is left with none. Closed (Done, Escape, a press outside), it goes back to Settings.
 */
export function ShortcutsDialog({
  controller,
  onClose,
}: {
  controller: DialogController
  onClose: () => void
}) {
  const bindings = useBindings()
  const { shortcuts, pushToTalk, pushToTalkKey } = useSettings()
  const [listening, setListening] = useState<ShortcutId | null>(null)
  const [taken, setTaken] = useState(false)

  useEffect(() => {
    if (!listening) return
    setRecording(true)
    const save = (binding: Binding | null) => {
      const next = { ...getSettings().shortcuts, [listening]: binding }
      if (binding)
        for (const { id } of SHORTCUTS)
          if (id !== listening && sameBinding(bindings[id], binding)) next[id] = null
      updateSettings({ shortcuts: next })
      setListening(null)
    }
    const capture = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      if (event.code === 'Escape') return setListening(null)
      if (plain && (event.code === 'Backspace' || event.code === 'Delete')) return save(null)
      const binding = bindingFrom(event)
      if (typeof binding !== 'object') return
      if (pushToTalk && plain && event.code === pushToTalkKey) return setTaken(true)
      save(binding)
    }
    // A press anywhere else ends the wait, as Escape does.
    const away = (event: PointerEvent) => {
      if (!(event.target instanceof Element && event.target.closest('[data-shortcut-listening]')))
        setListening(null)
    }
    window.addEventListener('keydown', capture, { capture: true })
    window.addEventListener('pointerdown', away, { capture: true })
    return () => {
      setRecording(false)
      setTaken(false)
      window.removeEventListener('keydown', capture, { capture: true })
      window.removeEventListener('pointerdown', away, { capture: true })
    }
  }, [listening, bindings, pushToTalk, pushToTalkKey])

  const changed = Object.keys(shortcuts).length > 0
  return (
    <GlassDialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) return
        setListening(null)
        onClose()
      }}
    >
      <DialogContent data-shortcuts-card className="w-[min(26rem,calc(100%-2rem))] text-[13px]">
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription aria-live="polite">
          {taken
            ? 'That key is push to talk’s. Press another.'
            : listening
              ? 'Press a key. Backspace clears it, Escape cancels.'
              : 'Saved on this device. They work while this tab is focused; single keys rest while you type.'}
        </DialogDescription>
        <div className="-mx-3 flex min-h-0 flex-col gap-4 overflow-y-auto px-3 pb-1">
          {GROUPS.map((group) => (
            <section key={group.title} aria-label={group.title} className="flex flex-col">
              <h3 className="mb-1 text-[13px] leading-5 font-normal text-(--ts-text-3)">{group.title}</h3>
              <ul className="m-0 flex list-none flex-col p-0">
                {group.ids.map((id) => {
                  const label = labelOf(id)
                  const binding = bindings[id]
                  const waiting = listening === id
                  const keys = binding ? bindingLabel(binding, isMac) : 'None'
                  return (
                    <li key={id} className="flex h-8 items-center justify-between gap-4">
                      <span className="text-[13px] text-(--ts-text)">{label}</span>
                      <button
                        type="button"
                        aria-label={
                          waiting ? `Press the new key for ${label}` : `Change the key for ${label}`
                        }
                        aria-describedby={`shortcut-${id}-keys`}
                        data-shortcut-listening={waiting ? '' : undefined}
                        onClick={() => setListening(waiting ? null : id)}
                        className="group -mr-1 cursor-pointer rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
                      >
                        <kbd
                          id={`shortcut-${id}-keys`}
                          className={`${chip} ${
                            waiting
                              ? 'border-(--ts-accent) bg-(--ts-raised) text-(--ts-text-2)'
                              : binding
                                ? 'border-(--ts-line) bg-(--ts-raised) text-(--ts-text) group-hover:border-white/20'
                                : 'border-dashed border-white/15 bg-transparent text-(--ts-text-3) group-hover:border-white/25'
                          }`}
                        >
                          {waiting ? '…' : keys}
                        </kbd>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
        <DialogFooter>
          <GlassButton
            className="!h-10 !text-[13px] !font-medium"
            disabled={!changed}
            onClick={() => updateSettings({ shortcuts: {} })}
          >
            Reset
          </GlassButton>
          <DialogMain>Done</DialogMain>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
