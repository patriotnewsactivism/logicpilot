import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from "react"
import { Mic } from "lucide-react"
import { FADER_MAX_DB, FADER_MIN_DB, METER_PERIOD_MS, STIMULI } from "@/lib/autopilot/constants"
import { floorDb, guardLive, type LogKind } from "@/lib/autopilot/engine"
import { faderPercent, formatClock, formatDb, formatSeconds, meterPercent } from "@/lib/autopilot/format"
import { interpret, STEER_CHIPS, type SteerCommand } from "@/lib/autopilot/interpret"
import { steerWithGrok } from "@/lib/autopilot/steer.functions"
import { useAutopilot } from "@/lib/autopilot/store"
import { speakReadback, useVoiceInput } from "@/components/fader-guard/use-voice"

const METER_MARKS = [6, 0, -1, -12, -24]

export function Console() {
  useEffect(() => {
    const id = window.setInterval(() => useAutopilot.getState().tick(), METER_PERIOD_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target
      const typing =
        target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      if (event.key === "Escape") {
        if (typing) target.blur()
        useAutopilot.getState().pause()
        return
      }
      if (typing) return
      if (event.key === "k" || event.key === "K") {
        event.preventDefault()
        useAutopilot.getState().pause()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <main className="min-h-screen bg-bg text-fg">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8">
        <Header />
        <Desk />
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="flex flex-col gap-6 lg:col-span-3">
            <Rules />
            <Proof />
          </div>
          <div className="flex flex-col gap-6 lg:col-span-2">
            <Translator />
            <Log />
          </div>
        </div>
      </div>
    </main>
  )
}

function Header() {
  return (
    <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-xl">
        <p className="font-mono text-xs tracking-widest text-accent uppercase">Master bus</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">LogicPilot</h1>
        <p className="mt-2 text-pretty text-muted">
          Speak or type. It steers the master and retunes the auto-correction to the spec you name. It never raises the fader on its own.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
        <GuardSwitch />
        <KillButton />
      </div>
    </header>
  )
}

function GuardSwitch() {
  const live = useAutopilot((s) => guardLive(s))
  const engage = useAutopilot((s) => s.engage)
  const pause = useAutopilot((s) => s.pause)
  return (
    <button
      type="button"
      role="switch"
      aria-checked={live}
      onClick={() => (live ? pause() : engage())}
      className={
        "flex min-h-11 items-center justify-center gap-3 rounded-sm border px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
        (live ? "border-accent bg-accent text-accent-fg" : "border-line bg-surface text-fg")
      }
    >
      <span className={"size-2.5 rounded-full " + (live ? "bg-accent-fg" : "bg-line")} aria-hidden="true" />
      Autopilot
    </button>
  )
}

function KillButton() {
  const live = useAutopilot((s) => guardLive(s))
  const pause = useAutopilot((s) => s.pause)
  return (
    <button
      type="button"
      onClick={() => pause()}
      className={
        "min-h-11 rounded-sm px-4 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
        (live ? "bg-clip text-clip-fg" : "border border-line bg-surface text-muted")
      }
    >
      {live ? "Kill" : "Paused"}
    </button>
  )
}

function Desk() {
  return (
    <section className="well rounded-sm p-4 sm:p-5" aria-label="Master desk">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-stretch">
        <div className="flex h-80 min-w-0 flex-1 gap-3">
          <Scale />
          <Meters />
          <MasterFader />
        </div>
        <Readout />
      </div>
      <div className="mt-6 flex flex-col gap-4">
        <StimulusPicker />
        <Transport />
        <FloorNote />
        <MidiLine />
      </div>
    </section>
  )
}

function Scale() {
  return (
    <div className="flex h-full w-12 shrink-0 flex-col">
      <span className="mb-2 h-4" />
      <div className="relative min-h-0 flex-1">
        {METER_MARKS.map((mark) => (
          <span
            key={mark}
            className="absolute right-0 -translate-y-1/2 font-mono text-xs text-muted tabular-nums"
            style={{ bottom: `${meterPercent(mark)}%` }}
          >
            {formatDb(mark)}
          </span>
        ))}
      </div>
    </div>
  )
}

function Meters() {
  const peak = useAutopilot((s) => s.peakDb)
  const hold = useAutopilot((s) => s.peakHoldDb)
  return (
    <div className="flex min-w-0 flex-1 gap-3">
      <Meter label="L" db={peak} hold={hold} />
      <Meter label="R" db={peak} hold={hold} />
    </div>
  )
}

function Meter({ label, db, hold }: { label: string; db: number; hold: number }) {
  const shown = db <= -90 ? -48 : db
  const held = hold <= -90 ? -48 : hold
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col items-center">
      <span className="mb-2 font-mono text-xs text-muted">{label}</span>
      <div
        className="relative h-full w-full max-w-14 overflow-hidden rounded-sm border border-line bg-bg"
        role="meter"
        aria-label={`${label} peak`}
        aria-valuemin={-48}
        aria-valuemax={6}
        aria-valuenow={Math.max(-48, Math.min(6, Math.round(db)))}
        aria-valuetext={`${formatDb(db)} dBFS`}
      >
        <div className="meter-fill absolute inset-x-0 bottom-0" style={{ height: `${meterPercent(shown)}%` }} />
        <div className="absolute inset-x-0 h-px bg-fg" style={{ bottom: `${meterPercent(held)}%` }} />
        <div className="absolute inset-x-0 h-px bg-clip" style={{ bottom: `${meterPercent(0)}%` }} />
      </div>
    </div>
  )
}

function MasterFader() {
  const faderDb = useAutopilot((s) => s.faderDb)
  const armedDb = useAutopilot((s) => s.armedDb)
  const maxDrop = useAutopilot((s) => s.law.maxDropDb)
  const setFader = useAutopilot((s) => s.setFader)
  const trackRef = useRef<HTMLDivElement>(null)
  const cap = faderPercent(faderDb)
  const unity = faderPercent(0)
  const floor = armedDb == null ? null : faderPercent(floorDb(armedDb, maxDrop))

  function dbFromPointer(clientY: number) {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.height <= 0) return faderDb
    const travel = rect.height - 24
    const t = 1 - (clientY - rect.top - 12) / travel
    const db = FADER_MIN_DB + Math.min(1, Math.max(0, t)) * (FADER_MAX_DB - FADER_MIN_DB)
    return Math.round(db * 10) / 10
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    setFader(dbFromPointer(event.clientY))
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    setFader(dbFromPointer(event.clientY))
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 1.5 : 0.5
    if (event.key === "ArrowUp" || event.key === "ArrowRight") {
      event.preventDefault()
      setFader(faderDb + step)
    } else if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
      event.preventDefault()
      setFader(faderDb - step)
    } else if (event.key === "Home") {
      event.preventDefault()
      setFader(FADER_MIN_DB)
    } else if (event.key === "End") {
      event.preventDefault()
      setFader(FADER_MAX_DB)
    }
  }

  return (
    <div className="flex h-full w-16 shrink-0 flex-col items-center">
      <span className="mb-2 font-mono text-xs text-muted">M</span>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Master fader"
        aria-valuemin={FADER_MIN_DB}
        aria-valuemax={FADER_MAX_DB}
        aria-valuenow={faderDb}
        aria-valuetext={`${formatDb(faderDb)} decibels`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onKeyDown={onKeyDown}
        className="relative h-full w-full touch-none rounded-sm border border-line bg-bg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <div className="absolute inset-x-5 top-3 bottom-3 rounded-sm bg-raised" />
        <div className="absolute inset-x-2 top-3 bottom-3">
          <div className="absolute right-0 left-0 h-px bg-line" style={{ bottom: `${unity}%` }} />
          {floor != null && (
            <div className="absolute right-0 left-0 h-px bg-clip" style={{ bottom: `${floor}%` }} />
          )}
          <div
            className="fader-cap absolute right-0 left-0 h-4 rounded-sm bg-fg"
            style={{ bottom: `${cap}%`, transform: "translateY(50%)" }}
          />
        </div>
      </div>
    </div>
  )
}

function Readout() {
  const peak = useAutopilot((s) => s.peakDb)
  const fader = useAutopilot((s) => s.faderDb)
  const over = peak >= 0 && peak > -90
  const hot = !over && peak >= -1 && peak > -90
  return (
    <div className="flex shrink-0 flex-row gap-8 lg:w-44 lg:flex-col lg:justify-end lg:gap-6">
      <div>
        <p className="font-mono text-xs tracking-widest text-muted uppercase">Peak</p>
        <p className={"font-mono text-5xl tabular-nums " + (over ? "text-clip" : hot ? "text-accent" : "text-fg")}>
          {formatDb(peak)}
        </p>
        <p className="font-mono text-sm text-muted">dBFS</p>
      </div>
      <div>
        <p className="font-mono text-xs tracking-widest text-muted uppercase">Master</p>
        <p className="font-mono text-3xl tabular-nums">{formatDb(fader)}</p>
        <p className="font-mono text-sm text-muted">dB</p>
      </div>
    </div>
  )
}

function StimulusPicker() {
  const stimulusDb = useAutopilot((s) => s.stimulusDb)
  const setStimulus = useAutopilot((s) => s.setStimulus)
  return (
    <div role="radiogroup" aria-label="Test tone into the master" className="grid gap-2 sm:grid-cols-3">
      {STIMULI.map((item) => {
        const on = item.db === stimulusDb
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setStimulus(item.db)}
            className={
              "min-h-11 rounded-sm border px-3 py-3 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
              (on ? "border-accent bg-raised" : "border-line bg-surface")
            }
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{item.label}</span>
              <span className="font-mono text-sm tabular-nums text-muted">{formatDb(item.db)}</span>
            </span>
            <span className="mt-1 block text-sm text-pretty text-muted">{item.hint}</span>
          </button>
        )
      })}
    </div>
  )
}

function Transport() {
  const playing = useAutopilot((s) => s.playing)
  const setPlaying = useAutopilot((s) => s.setPlaying)
  return (
    <button
      type="button"
      aria-pressed={playing}
      onClick={() => setPlaying(!playing)}
      className={
        "min-h-11 rounded-sm px-4 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
        (playing ? "bg-fg text-bg" : "bg-accent text-accent-fg")
      }
    >
      {playing ? "Stop playback" : "Play tone"}
    </button>
  )
}

function FloorNote() {
  const armed = useAutopilot((s) => s.armedDb)
  const handed = useAutopilot((s) => s.handedOff)
  const maxDrop = useAutopilot((s) => s.law.maxDropDb)
  if (armed == null) {
    return <p className="text-sm text-pretty text-muted">Autopilot is off. Turning it on snapshots this fader and sets the floor under it.</p>
  }
  return (
    <p className="text-sm text-pretty text-muted">
      Armed at {formatDb(armed)} dB. Floor {formatDb(floorDb(armed, maxDrop))} dB.
      {handed ? " Your hand has the fader — arm it again to take a new floor." : ""}
    </p>
  )
}

function MidiLine() {
  const midi = useAutopilot((s) => s.lastMidi)
  return (
    <p className="font-mono text-xs text-pretty text-muted">
      {midi
        ? `Last MIDI ${midi}. Channel 9 pitch bend. Preview map, not a measured Logic curve.`
        : "No MIDI yet. A move is channel 9 pitch bend. The preview map is not calibrated to Logic."}
    </p>
  )
}

function Rules() {
  const law = useAutopilot((s) => s.law)
  const rows = [
    [`${formatDb(law.clipDbfs)} dBFS`, `Pull the master down ${law.pullDb.toFixed(1)} dB`],
    [`${formatDb(law.warnDbfs)} dBFS`, "Warn and log. Do not touch the fader"],
    [`${formatSeconds(law.pullIntervalMs)} s`, "Soonest the next automatic pull"],
    [`${law.maxDropDb.toFixed(1)} dB under arm`, "Stop and say so, even if it is still over"],
  ]
  return (
    <section aria-label="Guard rules">
      <h2 className="font-mono text-xs tracking-widest text-muted uppercase">What it will do</h2>
      <dl className="mt-3 grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2">
        {rows.map(([term, detail]) => (
          <div key={term} className="bg-surface px-4 py-3">
            <dt className="font-mono text-sm text-accent">{term}</dt>
            <dd className="mt-1 text-sm text-pretty">{detail}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-pretty text-muted">
        These are the live spec. Say a new one to retune it. It never raises the master, and it never touches a track fader, a plugin, or the session. Esc or K pauses it.
      </p>
    </section>
  )
}

function Proof() {
  const caught = useAutopilot((s) => s.overCount + s.warnCount > 0)
  const pulled = useAutopilot((s) => s.sawPull)
  const held = useAutopilot((s) => s.sawPull && (s.floorAlerted || s.peakDb < 0))
  const spoken = useAutopilot((s) => s.translatorUsed)
  const killed = useAutopilot((s) => s.killUsed)
  const checks = [
    ["Catch a peak", caught],
    ["Step the fader down", pulled],
    ["Hold, or stop at the floor", held],
    ["Run a phrase", spoken],
    ["Hit kill", killed],
  ] as const
  return (
    <section aria-label="Proof">
      <h2 className="font-mono text-xs tracking-widest text-muted uppercase">Proof</h2>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
        {checks.map(([label, done], index) => (
          <li key={label} className="flex min-h-11 items-center gap-3 rounded-sm border border-line bg-surface px-3">
            <span
              className={
                "flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-xs " +
                (done ? "bg-accent text-accent-fg" : "bg-raised text-muted")
              }
            >
              {index + 1}
            </span>
            <span className={done ? "text-fg" : "text-muted"}>{label}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function deskContext(): string {
  const s = useAutopilot.getState()
  const law = s.law
  return [
    `fader ${formatDb(s.faderDb)} dB`,
    `peak ${formatDb(s.peakDb)} dBFS`,
    s.armedDb == null ? "not armed" : `armed ${formatDb(s.armedDb)} dB`,
    s.paused ? "paused" : "running",
    s.playing ? "playing" : "stopped",
    `warn ${law.warnDbfs}`,
    `clip ${law.clipDbfs}`,
    `pull ${law.pullDb}`,
    `every ${law.pullIntervalMs} ms`,
    `max drop ${law.maxDropDb}`,
  ].join(", ")
}

function Translator() {
  const apply = useAutopilot((s) => s.applyPlan)
  const law = useAutopilot((s) => s.law)
  const readback = useAutopilot((s) => s.readback)
  const [text, setText] = useState("")
  const [thinking, setThinking] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [speakBack, setSpeakBack] = useState(false)
  const busy = useRef(false)
  const submitRef = useRef<(phrase: string, source: "text" | "voice") => void>(() => {})
  const voice = useVoiceInput((said) => submitRef.current(said, "voice"))

  function finish(commands: SteerCommand[], source: "text" | "voice") {
    apply(commands)
    if (source === "voice" || speakBack) speakReadback(useAutopilot.getState().readback)
  }

  async function submit(phrase: string, source: "text" | "voice") {
    const trimmed = phrase.trim()
    if (!trimmed) return
    if (busy.current) {
      setStatus("Still reading the last line.")
      return
    }
    voice.clear()
    const plan = interpret(trimmed)
    if (source === "text") setText("")
    if (plan.complete) {
      setStatus(null)
      finish(plan.commands, source)
      return
    }

    busy.current = true
    setThinking(true)
    setStatus("Reading that against the spec…")
    try {
      const result = await steerWithGrok({ data: { text: trimmed, context: deskContext() } })
      if (result.ok && result.commands.length > 0) {
        setStatus(null)
        finish(result.commands, source)
      } else {
        const commands = [...plan.commands]
        const reason = result.ok ? "Text steer had nothing safe to run." : result.error
        if (plan.leftover) {
          commands.push({
            type: "note",
            text: `Left untouched: "${plan.leftover}". ${reason} Only the desk language ran.`,
          })
        }
        setStatus(reason)
        finish(commands.length > 0 ? commands : [{ type: "refuse", heard: trimmed, because: reason }], source)
      }
    } catch {
      const commands = [...plan.commands]
      commands.push({
        type: "note",
        text: plan.leftover
          ? `Left untouched: "${plan.leftover}". Text steer is unavailable, so that part was not guessed.`
          : "Text steer is unavailable.",
      })
      setStatus("Text steer is unavailable")
      finish(commands, source)
    } finally {
      busy.current = false
      setThinking(false)
    }
  }

  submitRef.current = (phrase, source) => {
    void submit(phrase, source)
  }

  const line = voice.listening
    ? `Hearing${voice.hearing ? `: ${voice.hearing}` : "…"}`
    : thinking
      ? "Reading that against the spec…"
      : voice.error ?? status

  return (
    <section aria-label="Steer the guard">
      <h2 className="font-mono text-xs tracking-widest text-muted uppercase">Steer</h2>
      <p className="mt-2 text-sm text-pretty text-muted">
        Talk or type. Desk lines run here. A looser line goes to text steer, which may only arm, pause, move the master down, or retune the auto-correction inside the desk limits.
      </p>
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(text, "text")
        }}
      >
        <label className="sr-only" htmlFor="phrase">
          Command
        </label>
        <input
          id="phrase"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Warn at minus 3, pull 2 dB every second"
          autoComplete="off"
          disabled={thinking}
          className="min-h-11 min-w-0 flex-1 rounded-sm border border-line bg-bg px-3 font-mono text-sm text-fg outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        />
        <div className="flex gap-2">
          <button
            type="button"
            aria-pressed={voice.listening}
            onClick={voice.toggle}
            className={
              "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-sm border px-4 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:flex-none " +
              (voice.listening ? "border-accent bg-accent text-accent-fg" : "border-line bg-surface text-fg")
            }
          >
            <Mic className="size-4" aria-hidden="true" />
            {voice.listening ? "Stop" : "Listen"}
          </button>
          <button
            type="submit"
            disabled={thinking}
            className="min-h-11 flex-1 rounded-sm bg-fg px-4 text-sm font-semibold text-bg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 sm:flex-none"
          >
            {thinking ? "Reading…" : "Run"}
          </button>
        </div>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={speakBack}
          onClick={() => setSpeakBack((on) => !on)}
          className={
            "min-h-11 rounded-sm border px-3 text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
            (speakBack ? "border-accent bg-raised text-fg" : "border-line bg-surface text-muted")
          }
        >
          {speakBack ? "Speaking replies" : "Speak replies"}
        </button>
      </div>
      <p className="mt-2 min-h-6 font-mono text-xs text-pretty text-accent" aria-live="polite">
        {line || (voice.supported === false ? "Listening needs a browser that can hear you. Typing still works." : "")}
      </p>
      <div className="flex flex-wrap gap-2">
        {STEER_CHIPS.map((phrase) => (
          <button
            key={phrase}
            type="button"
            disabled={thinking}
            onClick={() => void submit(phrase, "text")}
            className="min-h-11 rounded-sm border border-line bg-surface px-3 text-left text-sm text-fg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {phrase}
          </button>
        ))}
      </div>
      <p className="mt-3 font-mono text-xs text-pretty text-muted">
        Spec now: warn {formatDb(law.warnDbfs)} dBFS · pull at {formatDb(law.clipDbfs)} by {law.pullDb.toFixed(1)} dB · every {formatSeconds(law.pullIntervalMs)} s · floor {law.maxDropDb.toFixed(1)} dB under
      </p>
      <p aria-live="polite" className="mt-3 min-h-16 text-pretty text-fg">
        {readback}
      </p>
    </section>
  )
}

const KIND_CLASS: Record<LogKind, string> = {
  over: "text-clip",
  floor: "text-clip",
  warn: "text-accent",
  arm: "text-accent",
  pull: "text-fg",
  handoff: "text-fg",
  pause: "text-muted",
  refuse: "text-muted",
  transport: "text-muted",
  law: "text-accent",
}

function Log() {
  const log = useAutopilot((s) => s.log)
  const items = [...log].reverse()
  return (
    <section aria-label="Event log">
      <h2 className="font-mono text-xs tracking-widest text-muted uppercase">Log</h2>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nothing yet. Play the clip tone.</p>
      ) : (
        <ol className="mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto">
          {items.map((entry) => (
            <li key={entry.id} className="border-t border-line pt-2">
              <p className="font-mono text-xs text-muted tabular-nums">
                {formatClock(entry.at)}
                {entry.peakDb != null && entry.peakDb > -90 ? `  ${formatDb(entry.peakDb)} dBFS` : ""}
              </p>
              <p className={"text-sm text-pretty " + KIND_CLASS[entry.kind]}>{entry.message}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
