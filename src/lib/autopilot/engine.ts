import {
  FADER_MAX_DB,
  FADER_MIN_DB,
  MAX_DROP_DB,
} from "./constants.ts"
import { formatDb, formatSeconds, round1 } from "./format.ts"
import { type SteerCommand } from "./interpret.ts"
import { DEFAULT_LAW, describeLaw, resolveLaw, type GuardLaw } from "./law.ts"
import { previewMasterMidi } from "./midi.ts"
import { parsePhrase, splitUtterance, type Command } from "./translate.ts"

export type LogKind = "warn" | "over" | "pull" | "floor" | "pause" | "arm" | "handoff" | "refuse" | "transport" | "law"

export type LogEntry = {
  id: number
  at: number
  kind: LogKind
  peakDb: number | null
  message: string
}

export type AutopilotState = {
  faderDb: number
  armedDb: number | null
  paused: boolean
  handedOff: boolean
  autoPull: boolean
  lastPullAt: number | null
  floorAlerted: boolean
  playing: boolean
  stimulusDb: number
  peakDb: number
  peakHoldDb: number
  peakHoldUntil: number
  overCount: number
  warnCount: number
  inOver: boolean
  inWarn: boolean
  log: LogEntry[]
  nextLogId: number
  readback: string
  killUsed: boolean
  translatorUsed: boolean
  sawPull: boolean
  lastMidi: string | null
  law: GuardLaw
}

export function createState(partial?: Partial<AutopilotState>): AutopilotState {
  return {
    faderDb: 0,
    armedDb: null,
    paused: true,
    handedOff: false,
    autoPull: false,
    lastPullAt: null,
    floorAlerted: false,
    playing: false,
    stimulusDb: 3,
    peakDb: -96,
    peakHoldDb: -96,
    peakHoldUntil: 0,
    overCount: 0,
    warnCount: 0,
    inOver: false,
    inWarn: false,
    log: [],
    nextLogId: 1,
    readback: "Autopilot is paused. Play a tone, then arm it if you want the master to move.",
    killUsed: false,
    translatorUsed: false,
    sawPull: false,
    lastMidi: null,
    ...partial,
    law: { ...DEFAULT_LAW, ...partial?.law },
  }
}

export function floorDb(armedDb: number, maxDropDb: number = MAX_DROP_DB): number {
  return round1(armedDb - maxDropDb)
}

export function guardLive(state: AutopilotState): boolean {
  return state.autoPull && !state.paused && !state.handedOff && state.armedDb != null
}

export function measurePeak(state: Pick<AutopilotState, "playing" | "stimulusDb" | "faderDb">): number {
  if (!state.playing) return -96
  return round1(state.stimulusDb + state.faderDb)
}

function clampFader(db: number): number {
  return round1(Math.min(FADER_MAX_DB, Math.max(FADER_MIN_DB, db)))
}

function push(state: AutopilotState, kind: LogKind, message: string, peakDb: number | null, at: number): AutopilotState {
  const entry: LogEntry = { id: state.nextLogId, at, kind, peakDb, message }
  const log = [...state.log, entry]
  return {
    ...state,
    nextLogId: state.nextLogId + 1,
    log: log.length > 200 ? log.slice(log.length - 200) : log,
  }
}

function withPeak(state: AutopilotState): AutopilotState {
  return { ...state, peakDb: measurePeak(state) }
}

export function tick(state: AutopilotState, now: number): AutopilotState {
  const peak = measurePeak(state)
  let next: AutopilotState = { ...state, peakDb: peak }

  if (peak >= state.peakHoldDb) {
    next = { ...next, peakHoldDb: peak, peakHoldUntil: now + 800 }
  } else if (now >= state.peakHoldUntil) {
    next = { ...next, peakHoldDb: peak, peakHoldUntil: now + 800 }
  }

  const over = peak >= state.law.clipDbfs
  const warn = !over && peak >= state.law.warnDbfs

  if (over && !state.inOver) {
    next = push(
      next,
      "over",
      guardLive(state)
        ? `Over ${formatDb(peak)} dBFS.`
        : `Over ${formatDb(peak)} dBFS. Autopilot is off, so the fader stays.`,
      peak,
      now,
    )
    next = { ...next, inOver: true, inWarn: false, overCount: next.overCount + 1 }
  } else if (!over && state.inOver) {
    next = { ...next, inOver: false }
  }

  if (warn && !state.inWarn) {
    next = push(next, "warn", `Hot ${formatDb(peak)} dBFS. Under ${formatDb(state.law.clipDbfs)}, so the master stays put.`, peak, now)
    next = { ...next, inWarn: true, warnCount: next.warnCount + 1 }
  } else if (!warn && state.inWarn) {
    next = { ...next, inWarn: false }
  }

  if (!over && next.floorAlerted) next = { ...next, floorAlerted: false }

  return maybePull(next, now)
}

function maybePull(state: AutopilotState, now: number): AutopilotState {
  if (state.peakDb < state.law.clipDbfs) return state
  if (!guardLive(state) || state.armedDb == null) return state

  const floor = floorDb(state.armedDb, state.law.maxDropDb)
  if (state.faderDb <= floor + 0.001) {
    if (state.floorAlerted) return state
    const message = `Stopped at ${formatDb(floor)} dB, ${state.law.maxDropDb.toFixed(1)} dB under where you armed it. Still over. The guard will not pull again.`
    return {
      ...push(state, "floor", message, state.peakDb, now),
      floorAlerted: true,
      readback: message,
    }
  }

  if (state.lastPullAt != null && now - state.lastPullAt < state.law.pullIntervalMs) return state

  const target = clampFader(Math.max(floor, round1(state.faderDb - state.law.pullDb)))
  if (target >= state.faderDb - 0.001) return state

  const midi = previewMasterMidi(target)
  const moved: AutopilotState = {
    ...state,
    faderDb: target,
    lastPullAt: now,
    sawPull: true,
    floorAlerted: false,
    lastMidi: midi,
  }
  const peak = measurePeak(moved)
  const message = `Master to ${formatDb(target)} dB. Uncalibrated MIDI preview ${midi} — channel 9 pitch bend, not a measured Logic curve.`
  return push({ ...moved, peakDb: peak, readback: message }, "pull", message, peak, now)
}

export function engage(state: AutopilotState, now: number): AutopilotState {
  const armedDb = state.faderDb
  const every = formatSeconds(state.law.pullIntervalMs)
  const message = `Armed at ${formatDb(armedDb)} dB. Floor ${formatDb(floorDb(armedDb, state.law.maxDropDb))} dB. A ${formatDb(state.law.clipDbfs)} dBFS over pulls ${state.law.pullDb.toFixed(1)} dB, at most every ${every} ${every === "1" ? "second" : "seconds"}.`
  return push(
    {
      ...state,
      armedDb,
      handedOff: false,
      paused: false,
      autoPull: true,
      floorAlerted: false,
      readback: message,
    },
    "arm",
    message,
    state.peakDb,
    now,
  )
}

export function pause(state: AutopilotState, now: number): AutopilotState {
  if (state.paused) {
    const message = "Already paused. The master stays where it is."
    return { ...state, readback: message, killUsed: true }
  }
  const message = "Paused. The guard will not move the master."
  return push(
    { ...state, paused: true, killUsed: true, readback: message },
    "pause",
    message,
    state.peakDb,
    now,
  )
}

export function resume(state: AutopilotState, now: number): AutopilotState {
  if (state.handedOff) {
    const message = "Refused to resume. The fader was moved by hand. Arm autopilot to set a new floor."
    return push({ ...state, readback: message }, "refuse", message, state.peakDb, now)
  }
  if (state.armedDb == null || !state.autoPull) {
    const message = "Refused to resume. Nothing is armed. Say arm autopilot."
    return push({ ...state, readback: message }, "refuse", message, state.peakDb, now)
  }
  if (!state.paused) {
    const message = `Already running. Floor ${formatDb(floorDb(state.armedDb))} dB.`
    return { ...state, readback: message }
  }
  const message = `Resumed. Floor stays ${formatDb(floorDb(state.armedDb))} dB.`
  return push({ ...state, paused: false, readback: message }, "pause", message, state.peakDb, now)
}

export function setFaderByHand(state: AutopilotState, db: number, now: number): AutopilotState {
  const faderDb = clampFader(db)
  if (Math.abs(faderDb - state.faderDb) < 0.05) return state
  const next = withPeak({ ...state, faderDb, handedOff: true })
  if (state.handedOff && !guardLive(state)) return next
  const message = guardLive(state)
    ? "Guard released. That fader move was yours."
    : "Master fader moved by hand."
  return push({ ...next, readback: message }, "handoff", message, next.peakDb, now)
}

export function pullByCommand(state: AutopilotState, amountDb: number, now: number): AutopilotState {
  const faderDb = clampFader(round1(state.faderDb - amountDb))
  const midi = previewMasterMidi(faderDb)
  const message = `Master to ${formatDb(faderDb)} dB on your command. Guard released. MIDI preview ${midi}, uncalibrated.`
  return withPeak(
    push(
      {
        ...state,
        faderDb,
        handedOff: true,
        lastMidi: midi,
        readback: message,
      },
      "handoff",
      message,
      measurePeak({ ...state, faderDb }),
      now,
    ),
  )
}

export function setPlaying(state: AutopilotState, playing: boolean, now: number): AutopilotState {
  if (state.playing === playing) {
    const message = playing ? "Already playing." : "Already stopped."
    return { ...state, readback: message }
  }
  const message = playing
    ? "Playing. The guard moves the master only while autopilot is armed and not paused."
    : "Stopped. Meter at silence. The fader stays."
  return withPeak(
    push({ ...state, playing, readback: message }, "transport", message, measurePeak({ ...state, playing }), now),
  )
}

export function setStimulus(state: AutopilotState, stimulusDb: number): AutopilotState {
  return withPeak({ ...state, stimulusDb: round1(stimulusDb) })
}

function applyCommand(state: AutopilotState, command: Command, now: number): AutopilotState {
  switch (command.type) {
    case "level": {
      const guard = guardLive(state)
        ? "Autopilot is on."
        : state.handedOff
          ? "Autopilot is off. You have the fader."
          : "Autopilot is off."
      const message = `Master is ${formatDb(state.faderDb)} dB. Peak is ${formatDb(state.peakDb)} dBFS. ${guard}`
      return { ...state, readback: message }
    }
    case "pull":
      return pullByCommand(state, command.amountDb, now)
    case "pause":
      return pause(state, now)
    case "resume":
      return resume(state, now)
    case "arm":
      return engage(state, now)
    case "stop":
      return setPlaying(state, false, now)
    case "play":
      return setPlaying(state, true, now)
    case "refuse": {
      const because = command.because ?? "Not in the phrase list, so nothing was guessed."
      const message = `Refused: "${command.heard}". ${because}`
      return push({ ...state, readback: message }, "refuse", message, state.peakDb, now)
    }
  }
}

export function applyUtterance(state: AutopilotState, raw: string, now: number): AutopilotState {
  const parts = splitUtterance(raw)
  if (parts.length === 0) {
    const message = `Refused: "${raw.trim()}". Not in the phrase list, so nothing was guessed.`
    return push({ ...state, translatorUsed: true, readback: message }, "refuse", message, state.peakDb, now)
  }

  let next: AutopilotState = { ...state, translatorUsed: true }
  const notes: string[] = []
  for (let i = 0; i < parts.length; i += 1) {
    const command = parsePhrase(parts[i] ?? "")
    if (command.type === "refuse") {
      next = applyCommand(next, command, now)
      notes.push(next.readback)
      if (i < parts.length - 1) notes.push("Stopped before the rest of the sentence.")
      break
    }
    next = applyCommand(next, command, now)
    notes.push(next.readback)
  }
  return { ...next, readback: notes.join(" ") }
}

const STIMULUS_MIN_DB = -24
const STIMULUS_MAX_DB = 12

export function setMasterTo(state: AutopilotState, db: number, now: number): AutopilotState {
  const requested = round1(db)
  const faderDb = clampFader(requested)
  const clipped = Math.abs(faderDb - requested) > 0.05
  const bound = clipped ? ` Held inside ${formatDb(FADER_MIN_DB)} to ${formatDb(FADER_MAX_DB)}.` : ""
  if (Math.abs(faderDb - state.faderDb) < 0.05) {
    const message = `Master stays ${formatDb(state.faderDb)} dB.${bound}`
    return { ...state, readback: message }
  }
  const next = withPeak({ ...state, faderDb, handedOff: true })
  const message = `Master set to ${formatDb(faderDb)} dB by command. Guard released.${bound}`
  return push({ ...next, readback: message }, "handoff", message, next.peakDb, now)
}

export function setStimulusSpoken(state: AutopilotState, db: number, now: number): AutopilotState {
  const requested = round1(db)
  const stimulusDb = round1(Math.min(STIMULUS_MAX_DB, Math.max(STIMULUS_MIN_DB, requested)))
  const next = withPeak({ ...state, stimulusDb })
  const message = `Test tone ${formatDb(stimulusDb)} dB into the master.`
  return push({ ...next, readback: message }, "transport", message, next.peakDb, now)
}

function retune(state: AutopilotState, patch: Partial<GuardLaw>, now: number): AutopilotState {
  const { law, clamped } = resolveLaw(state.law, patch)
  const message = describeLaw(law, clamped)
  return push({ ...state, law, floorAlerted: false, readback: message }, "law", message, state.peakDb, now)
}

function restoreFactory(state: AutopilotState, now: number): AutopilotState {
  const law = { ...DEFAULT_LAW }
  const message = `Factory spec restored. ${describeLaw(law, false)}`
  return push({ ...state, law, floorAlerted: false, readback: message }, "law", message, state.peakDb, now)
}

function applySteer(state: AutopilotState, command: SteerCommand, now: number): AutopilotState {
  switch (command.type) {
    case "note":
      return { ...state, readback: command.text }
    case "factory":
      return restoreFactory(state, now)
    case "law":
      return retune(state, command.patch, now)
    case "setMaster":
      return setMasterTo(state, command.db, now)
    case "stimulus":
      return setStimulusSpoken(state, command.db, now)
    case "refuse":
      return applyCommand(state, { type: "refuse", heard: command.heard, because: command.because }, now)
    case "level":
    case "pull":
    case "pause":
    case "resume":
    case "arm":
    case "stop":
    case "play":
      return applyCommand(state, command, now)
  }
}

export function applyPlan(state: AutopilotState, commands: SteerCommand[], now: number): AutopilotState {
  if (commands.length === 0) {
    const message = "Nothing to run."
    return { ...state, translatorUsed: true, readback: message }
  }
  let next: AutopilotState = { ...state, translatorUsed: true }
  const notes: string[] = []
  for (const command of commands) {
    next = applySteer(next, command, now)
    notes.push(next.readback)
  }
  return { ...next, readback: notes.join(" ") }
}
