import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { CLIP_DBFS, PULL_DB, PULL_INTERVAL_MS, WARN_DBFS } from "./constants.ts"
import {
  applyPlan,
  applyUtterance,
  createState,
  engage,
  floorDb,
  guardLive,
  measurePeak,
  pause,
  setFaderByHand,
  setPlaying,
  tick,
} from "./engine.ts"
import { interpret } from "./interpret.ts"
import { DEFAULT_LAW } from "./law.ts"
import { encodeMasterPitchBend, uncalibratedPreviewPosition } from "./midi.ts"

const T0 = 1_700_000_000_000

function armedClipping() {
  let state = setPlaying(createState(), true, T0)
  state = engage(state, T0)
  return state
}

describe("master guard", () => {
  it("warns at −1 dBFS and does not pull", () => {
    let state = createState({ stimulusDb: WARN_DBFS, playing: true, paused: false, autoPull: true, armedDb: 0 })
    state = tick(state, T0)
    assert.equal(state.warnCount, 1)
    assert.equal(state.overCount, 0)
    assert.equal(state.faderDb, 0)
    assert.equal(state.sawPull, false)
    state = tick(state, T0 + PULL_INTERVAL_MS)
    assert.equal(state.warnCount, 1)
    assert.equal(state.faderDb, 0)
  })

  it("pulls 1.5 dB on a 0 dBFS over and not again inside 2 seconds", () => {
    let state = armedClipping()
    state = tick(state, T0)
    assert.equal(state.overCount, 1)
    assert.equal(state.faderDb, -PULL_DB)
    assert.equal(state.peakDb, 3 - PULL_DB)
    const midiEvents = state.log.filter((entry) => entry.kind === "pull")
    assert.equal(midiEvents.length, 1)
    state = tick(state, T0 + PULL_INTERVAL_MS - 1)
    assert.equal(state.faderDb, -PULL_DB)
    state = tick(state, T0 + PULL_INTERVAL_MS)
    assert.equal(state.faderDb, -PULL_DB * 2)
  })

  it("stops 6 dB under the armed level and never raises the fader", () => {
    let state = engage(setPlaying(createState({ stimulusDb: 8 }), true, T0), T0)
    let guard = 0
    for (let step = 0; step < 8; step += 1) {
      const before = state.faderDb
      state = tick(state, T0 + step * PULL_INTERVAL_MS)
      assert.ok(state.faderDb <= before)
      guard += 1
      if (state.floorAlerted) break
    }
    assert.ok(guard < 8)
    assert.equal(state.faderDb, floorDb(0))
    assert.equal(state.floorAlerted, true)
    assert.ok(state.peakDb >= CLIP_DBFS)
    const parked = state.faderDb
    state = tick(state, T0 + 20 * PULL_INTERVAL_MS)
    assert.equal(state.faderDb, parked)
  })

  it("does not pull while paused or after a hand move", () => {
    let state = pause(armedClipping(), T0)
    state = tick(state, T0 + 10)
    assert.equal(state.faderDb, 0)
    assert.equal(guardLive(state), false)

    state = engage(state, T0 + 20)
    state = setFaderByHand(state, -0.5, T0 + 30)
    assert.equal(state.handedOff, true)
    state = tick(state, T0 + 40)
    assert.equal(state.faderDb, -0.5)
    assert.equal(state.sawPull, false)
  })

  it("keeps a hand pull from raising the master and releases the guard", () => {
    let state = engage(setPlaying(createState(), true, T0), T0)
    state = applyUtterance(state, "Pull the master down two dB", T0 + 5)
    assert.equal(state.faderDb, -2)
    assert.equal(state.handedOff, true)
    assert.equal(guardLive(state), false)
    state = applyUtterance(state, "pull the master up two db", T0 + 6)
    assert.equal(state.faderDb, -2)
    assert.match(state.readback, /Refused/)
  })

  it("splits on and, confirms each part, and stops when a part is unknown", () => {
    let state = setPlaying(createState({ stimulusDb: -12, paused: false }), true, T0)
    state = applyUtterance(state, "What's the master level and pause autopilot", T0)
    assert.match(state.readback, /Master is 0\.0 dB/)
    assert.match(state.readback, /Paused/)
    assert.equal(state.paused, true)

    const fader = state.faderDb
    state = applyUtterance(state, "make it louder and pause autopilot", T0 + 1)
    assert.match(state.readback, /Refused/)
    assert.match(state.readback, /Stopped before the rest/)
    assert.equal(state.faderDb, fader)
  })

  it("refuses to resume after a hand takeover until armed again", () => {
    let state = setFaderByHand(engage(createState(), T0), -3, T0 + 1)
    state = applyUtterance(state, "resume autopilot", T0 + 2)
    assert.equal(guardLive(state), false)
    assert.match(state.readback, /moved by hand/)
    state = applyUtterance(state, "arm autopilot", T0 + 3)
    assert.equal(state.armedDb, -3)
    assert.equal(guardLive(state), true)
  })

  it("encodes the master as channel-9 pitch bend and keeps the preview map off the law", () => {
    assert.deepEqual(encodeMasterPitchBend(0), [0xe8, 0x00, 0x00])
    assert.deepEqual(encodeMasterPitchBend(128), [0xe8, 0x00, 0x01])
    assert.deepEqual(encodeMasterPitchBend(16383), [0xe8, 0x7f, 0x7f])
    assert.equal(uncalibratedPreviewPosition(-60), 0)
    assert.equal(uncalibratedPreviewPosition(6), 16383)
    assert.ok(uncalibratedPreviewPosition(0) > uncalibratedPreviewPosition(-12))
    const state = tick(armedClipping(), T0)
    const pull = state.log.find((entry) => entry.kind === "pull")
    assert.match(pull?.message ?? "", /uncalibrated/i)
    assert.equal(measurePeak(state), state.peakDb)
  })

  it("pulls by the live spec and still will not raise", () => {
    let state = setPlaying(
      createState({
        stimulusDb: 3,
        law: { ...DEFAULT_LAW, pullDb: 2, pullIntervalMs: 1000, warnDbfs: -3 },
      }),
      true,
      T0,
    )
    state = engage(state, T0)
    state = tick(state, T0)
    assert.equal(state.faderDb, -2)
    state = tick(state, T0 + 999)
    assert.equal(state.faderDb, -2)
    state = tick(state, T0 + 1000)
    assert.equal(state.faderDb, -4)

    const hot = tick(
      createState({
        stimulusDb: -2,
        playing: true,
        paused: false,
        autoPull: true,
        armedDb: 0,
        law: { ...DEFAULT_LAW, warnDbfs: -3 },
      }),
      T0,
    )
    assert.equal(hot.warnCount, 1)
    assert.equal(hot.faderDb, 0)
  })

  it("retunes the floor from a spoken spec and clamps an illegal pull size", () => {
    let state = engage(setPlaying(createState({ stimulusDb: 20 }), true, T0), T0)
    const spec = interpret("stop 8 under")
    assert.equal(spec.complete, true)
    state = applyPlan(state, spec.commands, T0 + 1)
    assert.equal(state.law.maxDropDb, 8)
    assert.equal(floorDb(state.armedDb ?? 0, state.law.maxDropDb), -8)

    state = applyPlan(state, interpret("pull 10 db every sec").commands, T0 + 2)
    assert.equal(state.law.pullDb, 3)
    assert.equal(state.law.pullIntervalMs, 1000)
    assert.match(state.readback, /Clamped/)

    state = applyPlan(state, interpret("factory spec").commands, T0 + 3)
    assert.deepEqual(state.law, DEFAULT_LAW)
    assert.match(state.readback, /Factory spec/)
  })

  it("treats a spoken level as a hand move and will not auto-pull afterward", () => {
    let state = engage(setPlaying(createState({ stimulusDb: 3 }), true, T0), T0)
    state = applyPlan(state, interpret("set the master to -4").commands, T0 + 1)
    assert.equal(state.faderDb, -4)
    assert.equal(state.handedOff, true)
    assert.equal(guardLive(state), false)
    state = tick(state, T0 + 2)
    assert.equal(state.faderDb, -4)
    assert.equal(state.sawPull, false)

    const parked = state.faderDb
    state = applyPlan(state, interpret("pull the master up two db").commands, T0 + 3)
    assert.equal(state.faderDb, parked)
    assert.match(state.readback, /never raises/)
  })
})
