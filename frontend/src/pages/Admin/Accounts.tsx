import { Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../auth/useAuth'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { messageFrom } from '../../lib/apiError'
import { changeAccount, listAccounts } from '../../services/adminApi'
import type { AdminUser, AdminUserChange } from '../../types/Admin'
import { AccountRow } from './AccountRow'

const PAGE_SIZE = 50

function describe(account: AdminUser, change: AdminUserChange): string {
  const name = account.display_name
  if (change.role === 'admin') return `${name} is now an owner.`
  if (change.role === 'user') return `${name} is now a member.`
  if (change.is_active === false) return `${name} was turned off and signed out.`
  return `${name} was turned on.`
}

/** The owner's list of accounts. Members who find the address get a sentence and no request. */
export function Accounts() {
  const { user } = useAuth()
  return (
    <div>
      <PageHeader path="/admin/users" title="Accounts" icon={Users} accent="violet" />
      {user?.role === 'admin' ? (
        <AccountList myId={user.id} />
      ) : (
        <p className="mt-4 rounded-xl border border-stone-200 bg-white p-6 text-stone-600">
          Only an owner can manage accounts.
        </p>
      )}
    </div>
  )
}

function AccountList({ myId }: { myId: number }) {
  const { refresh } = useAuth()
  const [items, setItems] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const token = useRef(0) // each (re)load takes a new number; an answer that carries an older one is ignored

  // Fetches the first page. It sets state only when the answer arrives, so it can be called from an effect.
  const fetchFirst = useCallback(() => {
    const mine = ++token.current
    listAccounts(PAGE_SIZE, 0)
      .then((result) => {
        if (mine !== token.current) return
        setItems(result.items)
        setTotal(result.total)
        setError(null)
      })
      .catch((problem) => {
        if (mine === token.current) setError(messageFrom(problem, 'Could not load the accounts. Try again.'))
      })
      .finally(() => {
        if (mine === token.current) setLoading(false)
      })
  }, [])

  useEffect(() => {
    fetchFirst()
  }, [fetchFirst])

  // After a change: ask for the first page again. A "load more" still in flight belongs to the old list.
  const reload = () => {
    setMoreError(null)
    setLoadingMore(false)
    fetchFirst()
  }

  const retry = () => {
    setError(null)
    if (items.length === 0) setLoading(true)
    reload()
  }

  const loadMore = () => {
    const mine = token.current
    setLoadingMore(true)
    setMoreError(null)
    listAccounts(PAGE_SIZE, items.length)
      .then((result) => {
        if (mine !== token.current) return
        setItems((current) => [...current, ...result.items.filter((a) => !current.some((c) => c.id === a.id))])
        setTotal(result.total)
      })
      .catch(() => {
        if (mine === token.current)
          setMoreError('Could not load more accounts. The ones above are still here; try again.')
      })
      .finally(() => {
        if (mine === token.current) setLoadingMore(false)
      })
  }

  // One change at a time: every button is disabled while it runs, and this refuses a second call as well.
  const apply = async (account: AdminUser, next: AdminUserChange) => {
    if (working) return
    setWorking(true)
    setActionError(null)
    setNotice(null)
    try {
      await changeAccount(account.id, next)
      setNotice(describe(account, next))
      if (account.id === myId)
        refresh() // you may have lost owner access or been signed out: ask who you are now
      else reload()
    } catch (problem) {
      setActionError(messageFrom(problem, 'Could not change the account. Try again.'))
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      <p className="mb-6 text-sm text-stone-500">
        Everyone who has an account. You can turn an account off or on and choose who is an owner; you cannot see
        anyone’s quizzes or documents.
      </p>

      {error ? (
        <LoadError onRetry={retry}>{error}</LoadError>
      ) : (
        actionError && (
          <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {actionError}
          </p>
        )
      )}
      {notice && (
        <p
          role="status"
          className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <p className="text-stone-500">Loading accounts…</p>
      ) : error && items.length === 0 ? null : (
        <>
          <p className="mb-3 text-xs text-stone-500">
            Showing {items.length} of {total}
          </p>
          <ul className="space-y-3">
            {items.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                isMe={account.id === myId}
                busy={working}
                onChange={(next) => apply(account, next)}
              />
            ))}
          </ul>
          {moreError && (
            <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {moreError}
            </p>
          )}
          {items.length < total && (
            <div className="mt-5 text-center">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="rounded-md border border-stone-300 bg-white px-5 py-2 text-sm font-medium hover:bg-stone-50 disabled:opacity-50"
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
