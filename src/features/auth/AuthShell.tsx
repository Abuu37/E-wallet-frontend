import { CreditCard } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import imgCards from '../../assets/imgs/payment-img1.jpg'
import imgPeople from '../../assets/imgs/image 2.avif'
import imgWallet from '../../assets/imgs/ewallet.webp'

const NAV: [string, string][] = [['/', 'Home'], ['/services', 'Services'], ['/fees', 'Fees'], ['/faq', 'FAQ'], ['/contact', 'Contact']]

function Logo({ light }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-brand"><CreditCard aria-hidden="true" size={18} className="text-white" /></span>
      <span className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>WalletPesa</span>
    </span>
  )
}

interface Slide { image: string; badge: string; title: string; body: string }

const SLIDE_MS = 5500

/** Three photos that slide by: the page's own message first, then two things that are true on every page. */
function slidesFor(cta: 'login' | 'register', side: AuthSide): Slide[] {
  return [
    { image: imgCards, badge: cta === 'register' ? 'Get started in minutes' : 'Welcome back', title: side.title, body: side.body },
    { image: imgPeople, badge: 'Cash where you need it', title: 'Withdraw at any WalletPesa agent.', body: 'Find an agent near you, give them their till number and approve with your own PIN.' },
    { image: imgWallet, badge: 'Your money is protected', title: 'Every wallet is backed 1:1.', body: 'Money is held in the escrow account, fees are shown before you confirm, and every payment has a receipt.' },
  ]
}

/** The photo panel: each slide pushes the last one out to the left, they stop while you point at them, and the bars jump to one. */
function Showcase({ slides }: { slides: Slide[] }) {
  const [pos, setPos] = useState({ at: 0, prev: -1 })
  const [paused, setPaused] = useState(false)
  const go = (i: number) => setPos((p) => (p.at === i ? p : { at: i, prev: p.at }))
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => setPos((p) => ({ at: (p.at + 1) % slides.length, prev: p.at })), SLIDE_MS)
    return () => window.clearTimeout(t)
  }, [paused, pos.at, slides.length])
  // The slide on show sits at 0, the one that just left is parked to the left, everything else waits on the right.
  const place = (i: number) => (i === pos.at ? 'translate-x-0' : i === pos.prev ? '-translate-x-full' : 'translate-x-full')
  const moving = (i: number) => (i === pos.at || i === pos.prev ? 'transition-transform duration-[900ms] ease-[cubic-bezier(.65,0,.35,1)]' : '')
  return (
    <aside aria-label="About WalletPesa" aria-roledescription="carousel" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      className="relative hidden min-h-[620px] overflow-hidden bg-ink text-white md:block md:min-h-[clamp(620px,calc(100vh-230px),800px)]">
      {slides.map((sl, i) => (
        <img key={sl.image} src={sl.image} alt="" aria-hidden="true" loading={i === 0 ? 'eager' : 'lazy'}
          className={`absolute inset-0 h-full w-full object-cover motion-reduce:transition-none ${place(i)} ${moving(i)}`} />
      ))}
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/90 via-[#0B1220]/30 to-[#0B1220]/50" />

      <div className="absolute left-9 top-9"><Logo light /></div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-5 p-9">
        <div className="relative h-[196px] overflow-hidden">
          {slides.map((sl, i) => (
            <div key={sl.title} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} aria-hidden={i !== pos.at}
              className={`absolute inset-x-0 bottom-0 flex flex-col items-start gap-3 motion-reduce:transition-none ${place(i)} ${moving(i)} ${i === pos.at ? 'opacity-100' : 'opacity-0'}`}>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold backdrop-blur"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-teal-300" />{sl.badge}</span>
              <h2 className="max-w-[460px] text-[34px] font-extrabold leading-[1.1] tracking-tight">{sl.title}</h2>
              <p className="max-w-[460px] text-[15px] leading-relaxed text-slate-200">{sl.body}</p>
            </div>
          ))}
        </div>
        <div role="tablist" aria-label="Choose a slide" className="flex items-center gap-2.5">
          {slides.map((sl, i) => (
            <button key={sl.title} type="button" role="tab" aria-selected={i === pos.at} aria-label={`Show slide ${i + 1}`} onClick={() => go(i)}
              className="group relative h-6 w-16 focus-visible:outline-none">
              <span className="absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 overflow-hidden rounded-full bg-white/35 transition-colors group-hover:bg-white/55 group-focus-visible:ring-2 group-focus-visible:ring-white">
                {i === pos.at && <span key={pos.at} className="absolute inset-0 origin-left rounded-full bg-white" style={{ animation: `slide-fill ${SLIDE_MS}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }} />}
              </span>
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-300">© {new Date().getFullYear()} WalletPesa</span>
      </div>
    </aside>
  )
}

export interface SideStep { label: string; sub: string; state: 'done' | 'current' | 'todo'; number: number }

export interface AuthSide {
  title: string
  body: string
  bullets?: string[]
  steps?: SideStep[]
  /** A highlighted note at the bottom of the panel. */
  note?: { title: string; text: string }
}

/**
 * The web auth frame from the design (W05–W10): public header, blue dotted backdrop, and a card with a dark
 * information panel (hidden on small screens) beside the form.
 */
export function AuthShell({ cta, side, children, wide = false }: { cta: 'login' | 'register'; side: AuthSide; children: ReactNode; /** Room for a three-column form. */ wide?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center gap-6 px-6 py-3">
          <Link to="/" aria-label="WalletPesa home"><Logo /></Link>
          <nav aria-label="Site" className="mx-auto hidden gap-[26px] md:flex">
            {NAV.map(([to, label]) => <Link key={to} to={to} className="py-2 text-sm font-medium text-slate-700 no-underline hover:text-ink">{label}</Link>)}
          </nav>
          <span className="ml-auto hidden text-sm text-slate-600 sm:inline">{cta === 'login' ? 'New to WalletPesa?' : 'Have a wallet?'}</span>
          <Link to={cta === 'login' ? '/register' : '/login'} className="ml-auto inline-flex h-[42px] items-center rounded-full bg-brand px-[22px] text-sm font-semibold text-white no-underline hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 sm:ml-0">
            {cta === 'login' ? 'Register' : 'Log in'}
          </Link>
        </div>
      </header>

      <main className="auth-backdrop flex flex-1 items-center justify-center px-4 py-6 sm:px-8 sm:py-10">
        <div className="grid w-full max-w-[1760px] grid-cols-1 overflow-hidden rounded-3xl bg-white shadow-[0_40px_80px_-30px_rgba(11,18,32,0.55)] md:grid-cols-2">
          <Showcase slides={slidesFor(cta, side)} />
          <section className="box-border flex min-h-[620px] md:min-h-[clamp(620px,calc(100vh-230px),800px)] flex-col justify-center bg-[radial-gradient(circle_at_88%_0%,rgba(37,99,235,0.16),transparent_42%)] bg-white p-5 sm:p-6">
            <div className={`mx-auto w-full ${wide ? 'max-w-[820px]' : 'max-w-[540px]'} rounded-3xl border border-white bg-white/90 p-6 shadow-[0_24px_60px_-28px_rgba(30,64,175,0.45)] ring-1 ring-slate-100 sm:p-8`}>{children}</div>
          </section>
        </div>
      </main>
    </div>
  )
}
