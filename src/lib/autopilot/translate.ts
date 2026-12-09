import { MANUAL_PULL_MAX_DB } from "./constants.ts"

const WORD_DB: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
}

export const PHRASE_CHIPS = [
  "What's the master level",
  "Pull the master down one dB",
  "Pull the master down two dB",
  "Arm autopilot",
  "Pause autopilot",
  "Resume autopilot",
  "Start playback",
  "Stop playback",
] as const

export type Command =
  | { type: "level" }
  | { type: "pull"; amountDb: number }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "arm" }
  | { type: "stop" }
  | { type: "play" }
  | { type: "refuse"; heard: string; because?: string }

export function normalizePhrase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/decibels?/g, "db")
    .replace(/d\s*bfs/g, "db")
    .replace(/d\s*b/g, "db")
    .replace(/[^a-z0-9.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function splitUtterance(raw: string): string[] {
  return normalizePhrase(raw)
    .split(/\band\b/g)
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseAmount(token: string): number | null {
  const fromWord = WORD_DB[token]
  const n = fromWord ?? Number(token)
  if (!Number.isFinite(n) || n <= 0 || n > MANUAL_PULL_MAX_DB) return null
  const rounded = Math.round(n * 10) / 10
  if (Math.abs(rounded - n) > 0.001) return null
  return rounded
}

export function parsePhrase(phrase: string): Command {
  const heard = phrase.trim()
  if (!heard) return { type: "refuse", heard: phrase }
  if (/^(whats|what is) the master level$/.test(heard) || heard === "master level") {
    return { type: "level" }
  }
  if (heard === "pause autopilot") return { type: "pause" }
  if (heard === "resume autopilot") return { type: "resume" }
  if (heard === "arm autopilot") return { type: "arm" }
  if (heard === "stop playback") return { type: "stop" }
  if (heard === "start playback" || heard === "play") return { type: "play" }
  const pull = heard.match(/^pull (?:the )?master down ([a-z0-9.]+) db$/)
  if (pull) {
    const amountDb = parseAmount(pull[1] ?? "")
    if (amountDb == null) return { type: "refuse", heard }
    return { type: "pull", amountDb }
  }
  return { type: "refuse", heard }
}
