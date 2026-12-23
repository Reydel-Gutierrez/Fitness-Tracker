import { useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import {
  Activity,
  Apple,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Dumbbell,
  Ellipsis,
  Flag,
  LayoutDashboard,
  LineChart,
  Settings,
  UserRound,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Loading, Sheet } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'

const today = { to: '/today', label: 'Today', icon: CalendarDays }
const workouts = { to: '/workouts', label: 'Workouts', icon: Dumbbell }
const nutrition = { to: '/nutrition', label: 'Nutrition', icon: Apple }
const progress = { to: '/progress', label: 'Progress', icon: LineChart }
const dashboard = { to: '/', label: 'Dashboard', icon: LayoutDashboard }
const program = { to: '/program', label: 'Program', icon: ClipboardList }
const exercises = { to: '/exercises', label: 'Exercises', icon: BookOpen }
const body = { to: '/body', label: 'Body', icon: UserRound }
const goals = { to: '/goals', label: 'Goals', icon: Flag }
const reports = { to: '/reports', label: 'Reports', icon: Activity }
const settings = { to: '/settings', label: 'Settings', icon: Settings }

const sideNav = [
  { title: null, items: [dashboard, today] },
  { title: 'Train', items: [workouts, program, exercises] },
  { title: 'Track', items: [nutrition, body, progress, goals, reports] },
]
const mobileNav = [today, workouts, nutrition, progress]
const moreNav = [dashboard, program, exercises, body, goals, reports, settings]

const sideLink = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex h-13 flex-col items-center justify-center gap-1 rounded-control text-[11px] font-medium text-muted transition hover:bg-bg-overlay hover:text-ink',
    'lg:h-9 lg:flex-row lg:justify-start lg:gap-3 lg:px-2.5 lg:text-sm lg:font-normal lg:pointer-coarse:h-11',
    isActive && 'bg-bg-overlay text-ink lg:font-medium',
  )

const tab = (active: boolean) =>
  cn('flex h-15 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted', active && 'text-ink')

export function AppShell() {
  const { profile, loading } = useAuth()
  const loc = useLocation()
  const [more, setMore] = useState(false)

  if (loading) return <Loading />
  if (!profile) return <Navigate to="/login" replace />
  if (!profile.onboarding_completed && loc.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />
  }

  const bare = loc.pathname.startsWith('/gym') || loc.pathname === '/onboarding'
  const onMore = moreNav.some((item) => (item.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(item.to)))

  return (
    <div className="min-h-svh bg-bg text-ink">
      {/* iOS draws white status text over the app, so this strip stays dark in both themes. */}
      <div className="fixed inset-x-0 top-0 z-40 h-(--safe-top) bg-[#08090a]" aria-hidden="true" />
      {!bare && (
        <aside className="fixed inset-y-0 left-0 hidden w-(--side-w) flex-col border-r border-line bg-bg-raised pt-(--safe-top) pb-(--safe-bottom) pl-(--safe-left) md:flex">
          <Link to="/" className="flex items-center justify-center gap-2.5 pt-5 pb-4 text-[15px] font-semibold tracking-[-0.01em] lg:justify-start lg:px-5 lg:pt-6 lg:pb-5">
            <Logo />
            <span className="sr-only lg:not-sr-only">Fitness Tracker</span>
          </Link>
          <nav aria-label="Main" className="no-scrollbar flex-1 space-y-2 overflow-y-auto px-2 lg:space-y-5 lg:px-3">
            {sideNav.map((group, i) => (
              <div key={i} className="space-y-0.5">
                {group.title && <div className="eyebrow hidden px-2.5 pb-1.5 lg:block">{group.title}</div>}
                {group.items.map((item) => (
                  <NavLink key={item.to} to={item.to} end={item.to === '/'} className={sideLink}>
                    <item.icon size={17} strokeWidth={1.75} />
                    {item.label}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="border-t border-line p-2 lg:p-3">
            <NavLink to="/settings" className={sideLink}>
              <Settings size={17} strokeWidth={1.75} />
              <span className="hidden min-w-0 flex-1 truncate lg:block">{profile.user.name}</span>
              <span className="lg:sr-only">Settings</span>
            </NavLink>
          </div>
        </aside>
      )}
      <main className={cn('pt-(--safe-top)', !bare && 'pb-(--nav-h) md:pl-(--side-w)')}>
        <Outlet />
      </main>
      {!bare && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 grid h-(--nav-h) grid-cols-5 items-start border-t border-line bg-bg-raised pb-(--safe-bottom) md:hidden"
        >
          {mobileNav.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => tab(isActive)}>
              <item.icon size={22} strokeWidth={1.75} />
              {item.label}
            </NavLink>
          ))}
          <button type="button" className={tab(onMore)} aria-haspopup="dialog" onClick={() => setMore(true)}>
            <Ellipsis size={22} strokeWidth={1.75} />
            More
          </button>
        </nav>
      )}
      {more && (
        <Sheet title="More" onClose={() => setMore(false)}>
          <div className="overflow-y-auto">
            <nav aria-label="More" className="divide-y divide-line">
              {moreNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMore(false)}
                  className={({ isActive }) => cn('flex h-13 items-center gap-3.5 text-[15px] text-ink-2', isActive && 'font-semibold text-ink')}
                >
                  <item.icon size={20} strokeWidth={1.75} className="text-muted" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <ThemeToggle className="mt-3" />
          </div>
        </Sheet>
      )}
    </div>
  )
}
