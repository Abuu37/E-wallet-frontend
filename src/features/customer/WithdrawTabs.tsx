import { Landmark, Store } from 'lucide-react'

export type WithdrawMode = 'agent' | 'bank'

/** The two ways to withdraw: cash at an agent, or to your own bank. The blue pill slides to the chosen one. */
export function WithdrawTabs({ mode, onChange }: { mode: WithdrawMode; onChange: (mode: WithdrawMode) => void }) {
  const tab = (id: WithdrawMode, label: string, Icon: typeof Store) => (
    <button type="button" role="tab" aria-selected={mode === id} onClick={() => onChange(id)}
      className={`relative z-10 flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${mode === id ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>
      <Icon aria-hidden="true" size={16} />{label}
    </button>
  )
  return (
    <div role="tablist" aria-label="How to withdraw" className="relative grid grid-cols-2 rounded-full border border-line bg-white p-1">
      <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-brand shadow-sm transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${mode === 'bank' ? 'translate-x-full' : 'translate-x-0'}`} />
      {tab('agent', 'Cash at an agent', Store)}
      {tab('bank', 'To my bank', Landmark)}
    </div>
  )
}
