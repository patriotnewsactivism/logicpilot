import { FADER_MAX_DB, FADER_MIN_DB } from "./constants.ts"

export function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** Signed level for the desk. Unicode minus, one decimal. Silence is −∞. */
export function formatDb(n: number): string {
  if (n <= -90) return "−∞"
  const rounded = round1(n)
  const abs = Math.abs(rounded).toFixed(1)
  if (rounded < 0) return `−${abs}`
  if (rounded > 0) return `+${abs}`
  return "0.0"
}

export function formatSeconds(ms: number): string {
  const seconds = ms / 1000
  return Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1)
}

export function formatClock(at: number): string {
  const d = new Date(at)
  const parts = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) =>
    String(n).padStart(2, "0"),
  )
  return parts.join(":")
}

export function meterPercent(db: number): number {
  const min = -48
  const max = 6
  const clamped = Math.min(max, Math.max(min, db))
  return ((clamped - min) / (max - min)) * 100
}

export function faderPercent(db: number): number {
  const clamped = Math.min(FADER_MAX_DB, Math.max(FADER_MIN_DB, db))
  return ((clamped - FADER_MIN_DB) / (FADER_MAX_DB - FADER_MIN_DB)) * 100
}
