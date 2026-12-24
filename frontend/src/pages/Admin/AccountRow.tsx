import { useState } from 'react'
import { isRepeatClick } from '../../lib/clicks'
import { formatDate } from '../../lib/format'
import type { AdminUser, AdminUserChange } from '../../types/Admin'

const BUTTON =
  'rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-50 disabled:opacity-50'

type Asking = 'demote' | 'off' | null

/**
 * One account and what an owner can do to it. Turning an account off and taking the owner role away both ask first, in
 * words that say what will happen (and, on your own row, what you will lose). The work itself is done by the page, which
 * runs one action at a time; `busy` disables every button while one runs.
 */
export function AccountRow({
  account,
  isMe,
  busy,
  onChange,
}: {
  account: AdminUser
  isMe: boolean
  busy: boolean
  onChange: (change: AdminUserChange) => void
}) {
  const [asking, setAsking] = useState<Asking>(null)
  const [kept, setKept] = useState<Asking>(null) // cancelled: focus goes back to the button that asked
  const owner = account.role === 'admin'
  const name = account.display_name

  const confirm = (change: AdminUserChange) => {
    setAsking(null)
    setKept(null)
    onChange(change)
  }

  const question =
    asking === 'demote'
      ? isMe
        ? 'Make yourself a member? You will lose owner access and this page.'
        : `Make ${name} a member? They will lose access to this page.`
      : isMe
        ? 'Turn off your own account? You will be signed out and cannot sign in again until another owner turns it back on.'
        : `Turn off ${name}? They will be signed out everywhere and cannot sign in until you turn the account back on.`

  return (
    <li className={`rounded-xl border border-stone-200 bg-white p-4 ${account.is_active ? '' : 'opacity-80'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium text-stone-900">
            <span className="break-words">{name}</span>
            {isMe && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                You
              </span>
            )}
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                owner ? 'border-leaf-300 bg-leaf-50 text-leaf-800' : 'border-stone-300 bg-stone-100 text-stone-600'
              }`}
            >
              {owner ? 'Owner' : 'Member'}
            </span>
            {!account.is_active && (
              <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                Off
              </span>
            )}
          </p>
          <p className="break-all text-sm text-stone-600">{account.email}</p>
          <p className="mt-0.5 text-xs text-stone-500">
            Joined {formatDate(account.created_at)} ·{' '}
            {account.last_login_at ? `Last signed in ${formatDate(account.last_login_at)}` : 'Never signed in'}
          </p>
        </div>
      </div>

      {asking ? (
        <div
          key="confirm"
          role="alertdialog"
          aria-label={asking === 'demote' ? `Make ${name} a member?` : `Turn off ${name}?`}
          className="motion-pop mt-3 flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2"
        >
          <p className="text-sm text-red-700">{question}</p>
          <button
            onClick={(e) => !isRepeatClick(e) && confirm(asking === 'demote' ? { role: 'user' } : { is_active: false })}
            disabled={busy}
            className="rounded-md bg-red-800 px-3 py-1 text-xs font-semibold text-white hover:bg-red-900 disabled:opacity-50"
          >
            {asking === 'demote' ? 'Yes, make member' : 'Yes, turn off'}
          </button>
          <button
            autoFocus
            onClick={(e) => {
              if (isRepeatClick(e)) return
              setKept(asking)
              setAsking(null)
            }}
            className={BUTTON}
          >
            Cancel
          </button>
        </div>
      ) : (
        <div key="actions" className="mt-3 flex flex-wrap gap-2">
          {owner ? (
            <button
              autoFocus={kept === 'demote'}
              onClick={() => setAsking('demote')}
              disabled={busy}
              aria-label={`Make ${name} a member`}
              className={BUTTON}
            >
              Make member
            </button>
          ) : (
            <button
              onClick={() => onChange({ role: 'admin' })}
              disabled={busy}
              aria-label={`Make ${name} an owner`}
              className={BUTTON}
            >
              Make owner
            </button>
          )}
          {account.is_active ? (
            <button
              autoFocus={kept === 'off'}
              onClick={() => setAsking('off')}
              disabled={busy}
              aria-label={`Turn off ${name}`}
              className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Turn off
            </button>
          ) : (
            <button
              onClick={() => onChange({ is_active: true })}
              disabled={busy}
              aria-label={`Turn on ${name}`}
              className={BUTTON}
            >
              Turn on
            </button>
          )}
        </div>
      )}
    </li>
  )
}
