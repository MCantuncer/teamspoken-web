import {
  Cancel01Icon,
  Delete02Icon,
  Link01Icon,
  PauseIcon,
  PlayIcon,
  ShieldUserIcon,
  UserBlock01Icon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useAdminMutations, useAdminUsers, useMe } from '@/api/queries'
import type { AdminUser } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createConfirm } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { type MenuAction, MoreMenu } from '@/components/Menu'
import { Panel } from '@/components/Panel'
import { StatusDot } from '@/features/members/roles'
import { formatDate } from '@/lib/format'
import { RemovedMessages } from './RemovedMessages'
import { OnHoldBadge, Reports } from './Reports'

/**
 * `/admin`, for site admins only: everyone with an account, and what an admin does for them.
 * Open reports come first, when there are any. Make or remove admins (never the last one), make a
 * one-time sign-in link for someone locked out, put an account on hold, remove or ban an account. Anyone else is sent home, as if there were no such page.
 */
export function AdminPage() {
  const me = useMe().data
  if (!me?.account) return null
  if (!me.account.siteAdmin) return <Navigate to="/" replace />
  return <People meId={me.id} />
}

function People({ meId }: { meId: string }) {
  const { data: users = [], isPending, isError, refetch } = useAdminUsers()
  const { setSiteAdmin, signInLink, remove, hold, ban } = useAdminMutations()
  const [confirmRemove] = useState(() => createConfirm())
  const [confirmBan] = useState(() => createConfirm())
  const [confirmStepDown] = useState(() => createConfirm())
  const [target, setTarget] = useState<AdminUser | null>(null)
  const admins = users.filter((user) => user.siteAdmin).length

  const changeAdmin = async (user: AdminUser, siteAdmin: boolean) => {
    setTarget(user)
    if (user.id === meId && !(await confirmStepDown())) return
    setSiteAdmin.mutate(
      { userId: user.id, siteAdmin },
      {
        onSuccess: () =>
          toast.success(
            siteAdmin ? `${user.nickname} is an admin now` : `${user.nickname} is no longer an admin`,
          ),
        onError: (error) => toast.error('Not changed', { description: error.message }),
      },
    )
  }

  const copyLink = (user: AdminUser) =>
    signInLink.mutate(user.id, {
      onSuccess: async ({ url }) => {
        try {
          await navigator.clipboard.writeText(url)
          toast.success('Sign-in link copied', {
            description: `Send it to ${user.nickname}. It works once, for 15 minutes.`,
          })
        } catch {
          toast.info('Sign-in link', { description: url, duration: 60000 })
        }
      },
      onError: (error) => toast.error('No link made', { description: error.message }),
    })

  const askRemove = async (user: AdminUser) => {
    setTarget(user)
    if (!(await confirmRemove())) return
    remove.mutate(user.id, {
      onSuccess: () => toast.success(`${user.nickname}’s account was removed`),
      onError: (error) => toast.error('Not removed', { description: error.message }),
    })
  }

  const setHold = (user: AdminUser, onHold: boolean) =>
    hold.mutate(
      { userId: user.id, onHold },
      {
        onSuccess: () =>
          toast.success(
            onHold ? `${user.nickname} is on hold` : `${user.nickname} can write and speak again`,
          ),
        onError: (error) => toast.error('Not changed', { description: error.message }),
      },
    )

  const askBan = async (user: AdminUser) => {
    setTarget(user)
    if (!(await confirmBan())) return
    ban.mutate(user.id, {
      onSuccess: () => toast.success(`${user.nickname} was banned`),
      onError: (error) => toast.error('Not banned', { description: error.message }),
    })
  }

  const actionsFor = (user: AdminUser): (MenuAction | null)[] => {
    const lastAdmin = user.siteAdmin && admins <= 1
    return [
      user.siteAdmin
        ? lastAdmin
          ? null
          : { label: 'Remove admin', icon: UserIcon, onSelect: () => void changeAdmin(user, false) }
        : { label: 'Make admin', icon: ShieldUserIcon, onSelect: () => void changeAdmin(user, true) },
      user.id === meId
        ? null
        : { label: 'Copy sign-in link', icon: Link01Icon, onSelect: () => copyLink(user) },
      user.id === meId
        ? null
        : user.onHold
          ? { label: 'Release hold', icon: PlayIcon, onSelect: () => setHold(user, false) }
          : { label: 'Put on hold', icon: PauseIcon, onSelect: () => setHold(user, true) },
      null,
      user.id === meId || lastAdmin
        ? null
        : { label: 'Remove account', icon: Delete02Icon, onSelect: () => void askRemove(user) },
      user.id === meId || lastAdmin
        ? null
        : { label: 'Ban', icon: UserBlock01Icon, onSelect: () => void askBan(user) },
    ]
  }

  return (
    <Panel label="Admin" name="admin" className="col-span-3 min-w-0">
      <header className="flex h-10 shrink-0 items-center justify-between gap-2">
        <h1 className="text-[15px] font-medium">Admin</h1>
        <Link
          to="/"
          aria-label="Close admin"
          title="Close"
          className="ts-row -mr-3 grid size-10 place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
        >
          <Icon icon={Cancel01Icon} />
        </Link>
      </header>
      <Reports />
      <RemovedMessages />
      <section aria-labelledby="admin-people" className="mt-2 flex min-h-0 flex-1 flex-col">
        <h2 id="admin-people" className="flex h-8 items-center text-[13px] text-(--ts-text-3)">
          People
          <span className="ml-2 tabular-nums">{users.length || ''}</span>
        </h2>
        {isError && (
          <p role="alert" className="text-[13px] text-(--ts-text-2)">
            Couldn’t load people.{' '}
            <button type="button" className="underline underline-offset-4" onClick={() => void refetch()}>
              Try again
            </button>
          </p>
        )}
        <ul
          aria-busy={isPending}
          className="-mx-3 min-h-0 flex-1 overflow-y-auto px-3 [scrollbar-width:thin]"
        >
          {users.map((user) => (
            <li
              key={user.id}
              className="grid min-h-14 grid-cols-[minmax(0,1fr)_40px] items-center gap-x-4 border-b border-(--ts-line) py-2 last:border-b-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_120px_96px_40px]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="relative shrink-0">
                  <Face
                    userId={user.id}
                    name={user.nickname}
                    size={32}
                    look={{ photo: user.avatarUrl, seed: user.avatarSeed }}
                  />
                  <StatusDot online={user.online || user.id === meId} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="flex min-w-0 items-start text-[15px] leading-5">
                    <span className="truncate">
                      {user.nickname}
                      {user.id === meId && <span className="text-(--ts-text-3)"> (you)</span>}
                    </span>
                    {user.siteAdmin && <AdminBadge />}
                    {user.onHold && <OnHoldBadge />}
                  </span>
                  {/* Phone: the email under the name. */}
                  <span className="truncate text-[13px] leading-5 text-(--ts-text-3) md:hidden">
                    {user.email ?? 'No email yet'}
                  </span>
                </span>
              </span>
              <span className="hidden min-w-0 flex-col md:flex">
                <span className="truncate text-[13px] leading-5 text-(--ts-text-2)">
                  {user.email ?? 'No email yet'}
                </span>
                {user.email && (
                  <span className="text-[13px] leading-5 text-(--ts-text-3)">
                    {user.emailVerified ? 'Confirmed' : 'Not confirmed'}
                  </span>
                )}
              </span>
              <span className="hidden text-[13px] text-(--ts-text-3) md:block" title="Joined">
                {formatDate(user.createdAt)}
              </span>
              <span className="hidden text-[13px] text-(--ts-text-3) tabular-nums md:block">
                {user.channels} {user.channels === 1 ? 'channel' : 'channels'}
              </span>
              <MoreMenu label={`Options for ${user.nickname}`} actions={actionsFor(user)} className="-mr-3" />
            </li>
          ))}
        </ul>
      </section>
      <ConfirmDialog
        controller={confirmRemove.controller}
        title={`Remove ${target?.nickname ?? 'this account'}?`}
        description="Their account and messages go for good. Channels they own pass to their highest-ranked member, or are deleted if nobody else is in them."
        confirmLabel="Remove"
      />
      <ConfirmDialog
        controller={confirmBan.controller}
        title={`Ban ${target?.nickname ?? 'this account'}?`}
        description="Like removing the account, and their email can never sign up again."
        confirmLabel="Ban"
      />
      <ConfirmDialog
        controller={confirmStepDown.controller}
        title="Stop being an admin?"
        description="You lose this page. Another admin can make you one again."
        confirmLabel="Stop being admin"
      />
    </Panel>
  )
}

/** "Admin", small at the top right of the name, like the channel roles' badges. */
function AdminBadge() {
  return (
    <span className="mt-[-1px] ml-1 shrink-0 rounded-full border border-(--ts-line-lit) px-2 text-[11px] leading-4 text-(--ts-text-2)">
      Admin
    </span>
  )
}
