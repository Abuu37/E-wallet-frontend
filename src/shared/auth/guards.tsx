import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useSession } from './context'
import { homePathFor, type Role } from './types'

/** Shown while the session is being restored. The boot overlay draws the loader on top, so this stays blank. */
function Splash() {
  return <div className="min-h-screen bg-surface" />
}

/** Any signed-in user. A user who must change a one-time PIN is held on /change-pin. */
export function RequireSession() {
  const { status, session } = useSession()
  const location = useLocation()
  if (status === 'loading') return <Splash />
  if (status === 'anonymous' || !session) return <Navigate to="/login" replace state={location.pathname === '/change-pin' ? null : { from: location.pathname }} />
  if (session.mustChangePin && location.pathname !== '/change-pin') return <Navigate to="/change-pin" replace />
  return <Outlet />
}

export function RequireRole({ roles }: { roles: Role[] }) {
  const { session } = useSession()
  if (!session) return null
  if (!roles.some((r) => session.roles.includes(r))) return <Navigate to={homePathFor(session.roles)} replace />
  return <Outlet />
}

/** Shows a no-access state unless the signed-in person holds the permission (or, with anyOf, at least one of them). */
export function RequirePermission({ permission, anyOf }: { permission?: string; anyOf?: string[] }) {
  const { has, session } = useSession()
  if (!session) return null
  const needed = anyOf ?? (permission ? [permission] : [])
  if (!needed.some((p) => has(p))) {
    return (
      <div role="alert" className="m-6 rounded-2xl border border-line bg-white p-6 text-ink">
        <h1 className="text-lg font-bold">You do not have access to this area</h1>
        <p className="mt-1 text-sm text-muted">Ask an administrator to grant the {needed.join(' or ')} permission.</p>
      </div>
    )
  }
  return <Outlet />
}
