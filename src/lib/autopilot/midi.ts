/**
 * Mackie Control master fader: 14-bit pitch bend on MIDI channel 9
 * (status 0xE8). Logic's fader law is not a published dB table — the
 * position helper below is a preview map only and must not be sent to a
 * real session until it is replaced with measured pairs.
 */
export function encodeMasterPitchBend(value14: number): readonly [number, number, number] {
  const v = Math.max(0, Math.min(16383, Math.round(value14)))
  const lsb = v & 0x7f
  const msb = (v >> 7) & 0x7f
  return [0xe8, lsb, msb]
}

export function formatMidi(bytes: readonly number[]): string {
  return bytes.map((b) => b.toString(16).padStart(2, "0")).join(" ")
}

/** Linear stand-in from −60…+6 dB onto 0…16383. Not Logic's curve. */
export function uncalibratedPreviewPosition(db: number): number {
  const minDb = -60
  const maxDb = 6
  const clamped = Math.min(maxDb, Math.max(minDb, db))
  const t = (clamped - minDb) / (maxDb - minDb)
  return Math.round(t * 16383)
}

export function previewMasterMidi(db: number): string {
  return formatMidi(encodeMasterPitchBend(uncalibratedPreviewPosition(db)))
}
