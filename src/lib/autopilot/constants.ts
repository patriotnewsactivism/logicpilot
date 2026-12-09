/** Sample-peak thresholds and pull law for the master guard. */
export const WARN_DBFS = -1
export const CLIP_DBFS = 0
export const PULL_DB = 1.5
export const PULL_INTERVAL_MS = 2000
export const MAX_DROP_DB = 6
export const METER_PERIOD_MS = 50
export const FADER_MIN_DB = -24
export const FADER_MAX_DB = 6
export const MANUAL_PULL_MAX_DB = 12

export const STIMULI = [
  {
    id: "legal",
    label: "Legal hot",
    db: -0.4,
    hint: "Crosses −1 dBFS. Stays under 0, so the guard only warns.",
  },
  {
    id: "clip",
    label: "Clip tone",
    db: 3,
    hint: "A steady over. Auto-pull should step the master down.",
  },
  {
    id: "floor",
    label: "Past the floor",
    db: 8,
    hint: "Still over after a 6 dB drop. The guard stops and says so.",
  },
] as const

export type StimulusId = (typeof STIMULI)[number]["id"]
