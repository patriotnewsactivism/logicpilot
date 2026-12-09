import {
  CLIP_DBFS,
  MAX_DROP_DB,
  PULL_DB,
  PULL_INTERVAL_MS,
  WARN_DBFS,
} from "./constants.ts"
import { formatDb, formatSeconds, round1 } from "./format.ts"

/** Live auto-correction. Defaults are the factory spec. */
export type GuardLaw = {
  warnDbfs: number
  clipDbfs: number
  pullDb: number
  pullIntervalMs: number
  maxDropDb: number
}

export const DEFAULT_LAW: GuardLaw = {
  warnDbfs: WARN_DBFS,
  clipDbfs: CLIP_DBFS,
  pullDb: PULL_DB,
  pullIntervalMs: PULL_INTERVAL_MS,
  maxDropDb: MAX_DROP_DB,
}

export type LawPatch = Partial<GuardLaw>

function sameLaw(a: GuardLaw, b: GuardLaw): boolean {
  return (
    a.warnDbfs === b.warnDbfs &&
    a.clipDbfs === b.clipDbfs &&
    a.pullDb === b.pullDb &&
    a.pullIntervalMs === b.pullIntervalMs &&
    a.maxDropDb === b.maxDropDb
  )
}

/** Desk limits. The guard can pull down inside these, and it still cannot raise. */
export function clampLaw(law: GuardLaw): GuardLaw {
  const clipDbfs = round1(Math.min(0, Math.max(-6, law.clipDbfs)))
  let warnDbfs = round1(Math.min(-0.1, Math.max(-18, law.warnDbfs)))
  if (warnDbfs >= clipDbfs) warnDbfs = round1(Math.max(-18, clipDbfs - 0.1))
  const pullDb = round1(Math.min(3, Math.max(0.5, law.pullDb)))
  const pullIntervalMs = Math.min(8000, Math.max(500, Math.round(law.pullIntervalMs / 100) * 100))
  const maxDropDb = round1(Math.min(12, Math.max(1, law.maxDropDb)))
  return { warnDbfs, clipDbfs, pullDb, pullIntervalMs, maxDropDb }
}

export function resolveLaw(current: GuardLaw, patch: LawPatch): { law: GuardLaw; clamped: boolean } {
  const requested: GuardLaw = {
    warnDbfs: patch.warnDbfs == null ? current.warnDbfs : round1(patch.warnDbfs),
    clipDbfs: patch.clipDbfs == null ? current.clipDbfs : round1(patch.clipDbfs),
    pullDb: patch.pullDb == null ? current.pullDb : round1(patch.pullDb),
    pullIntervalMs: patch.pullIntervalMs == null ? current.pullIntervalMs : Math.round(patch.pullIntervalMs),
    maxDropDb: patch.maxDropDb == null ? current.maxDropDb : round1(patch.maxDropDb),
  }
  const law = clampLaw(requested)
  return { law, clamped: !sameLaw(requested, law) }
}

export function describeLaw(law: GuardLaw, clamped: boolean): string {
  const prefix = clamped ? "Clamped to the desk limits. " : ""
  return `${prefix}Auto correction: warn at ${formatDb(law.warnDbfs)} dBFS, pull at ${formatDb(law.clipDbfs)} dBFS by ${law.pullDb.toFixed(1)} dB, every ${formatSeconds(law.pullIntervalMs)} s, stop ${law.maxDropDb.toFixed(1)} dB under the arm. It never raises the master.`
}
