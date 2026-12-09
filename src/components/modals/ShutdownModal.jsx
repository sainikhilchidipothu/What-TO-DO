// End-of-day review: decide what happens to every task still open today, so
// nothing slides into overdue without a decision.

import { ModalShell } from '../common/ModalShell.jsx'
import { Btn, MRow, MTitle } from '../common/Primitives.jsx'

export function ShutdownModal({ tasks, onDone, onMove, onMoveAll, onFinish }) {
  return (
    <ModalShell onClose={onFinish}>
      <MTitle>END-OF-DAY REVIEW</MTitle>
      {tasks.length === 0 ? (
        <p className="font-sans text-sm text-zinc-300 mb-5">Everything due today is handled. Nice work.</p>
      ) : (
        <>
          <p className="font-sans text-xs text-zinc-400 mb-4">Still open from today. Finish it, or move it to tomorrow.</p>
          <ul className="flex flex-col gap-2 mb-5">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2 bg-zinc-900 rounded-lg px-3 py-2.5">
                <span className="flex-1 min-w-0 truncate font-sans text-sm text-white font-semibold">{t.name}</span>
                <button onClick={() => onDone(t.id)} aria-label={`Mark ${t.name} as done`} className="px-2.5 py-1.5 rounded-md border-none bg-emerald-900/60 text-emerald-300 text-[11px] font-bold cursor-pointer">✓ DONE</button>
                <button onClick={() => onMove(t.id)} aria-label={`Move ${t.name} to tomorrow`} className="px-2.5 py-1.5 rounded-md border-none bg-zinc-800 text-zinc-300 text-[11px] font-bold cursor-pointer">→ TOMORROW</button>
              </li>
            ))}
          </ul>
        </>
      )}
      <MRow>
        {tasks.length > 0 && <Btn variant="ghost" onClick={onMoveAll}>MOVE ALL TO TOMORROW</Btn>}
        <Btn onClick={onFinish}>DONE FOR TODAY</Btn>
      </MRow>
    </ModalShell>
  )
}
