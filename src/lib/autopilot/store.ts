import { create } from "zustand"
import {
  applyPlan,
  applyUtterance,
  createState,
  engage,
  pause,
  setFaderByHand,
  setPlaying,
  setStimulus,
  tick,
  type AutopilotState,
} from "./engine.ts"
import type { SteerCommand } from "./interpret.ts"

type Actions = {
  tick: () => void
  engage: () => void
  pause: () => void
  say: (text: string) => void
  applyPlan: (commands: SteerCommand[]) => void
  setFader: (db: number) => void
  setPlaying: (playing: boolean) => void
  setStimulus: (db: number) => void
}

export type AutopilotStore = AutopilotState & Actions

function dataOf(store: AutopilotStore): AutopilotState {
  return {
    faderDb: store.faderDb,
    armedDb: store.armedDb,
    paused: store.paused,
    handedOff: store.handedOff,
    autoPull: store.autoPull,
    lastPullAt: store.lastPullAt,
    floorAlerted: store.floorAlerted,
    playing: store.playing,
    stimulusDb: store.stimulusDb,
    peakDb: store.peakDb,
    peakHoldDb: store.peakHoldDb,
    peakHoldUntil: store.peakHoldUntil,
    overCount: store.overCount,
    warnCount: store.warnCount,
    inOver: store.inOver,
    inWarn: store.inWarn,
    log: store.log,
    nextLogId: store.nextLogId,
    readback: store.readback,
    killUsed: store.killUsed,
    translatorUsed: store.translatorUsed,
    sawPull: store.sawPull,
    lastMidi: store.lastMidi,
    law: store.law,
  }
}

export const useAutopilot = create<AutopilotStore>((set) => ({
  ...createState(),
  tick: () => set((store) => tick(dataOf(store), Date.now())),
  engage: () => set((store) => engage(dataOf(store), Date.now())),
  pause: () => set((store) => pause(dataOf(store), Date.now())),
  say: (text) => set((store) => applyUtterance(dataOf(store), text, Date.now())),
  applyPlan: (commands) => set((store) => applyPlan(dataOf(store), commands, Date.now())),
  setFader: (db) => set((store) => setFaderByHand(dataOf(store), db, Date.now())),
  setPlaying: (playing) => set((store) => setPlaying(dataOf(store), playing, Date.now())),
  setStimulus: (db) => set((store) => setStimulus(dataOf(store), db)),
}))
