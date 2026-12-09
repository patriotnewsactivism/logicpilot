import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { PHRASE_CHIPS } from "./translate.ts"
import { commandsFromModel, interpret, STEER_CHIPS } from "./interpret.ts"

describe("steer language", () => {
  it("keeps the original phrase list complete", () => {
    for (const phrase of PHRASE_CHIPS) {
      const plan = interpret(phrase)
      assert.equal(plan.complete, true, phrase)
      assert.ok(plan.commands.length > 0, phrase)
      assert.equal(plan.commands.some((command) => command.type === "refuse"), false, phrase)
    }
  })

  it("runs every steer chip without guessing or calling out", () => {
    for (const phrase of STEER_CHIPS) {
      const plan = interpret(phrase)
      assert.equal(plan.complete, true, phrase)
      assert.equal(plan.leftover, "", phrase)
    }
  })

  it("arms, loads the clip tone, and plays in spoken order", () => {
    const plan = interpret("Arm autopilot and play the clip tone")
    assert.deepEqual(
      plan.commands.map((command) => command.type),
      ["arm", "stimulus", "play"],
    )
    assert.equal(plan.commands[1]?.type === "stimulus" && plan.commands[1].db, 3)
  })

  it("retunes warn, pull, interval, and floor as one spec", () => {
    const plan = interpret("Warn at −3, pull 2 dB every second, stop 8 under")
    assert.equal(plan.complete, true)
    assert.equal(plan.commands.length, 1)
    const command = plan.commands[0]
    assert.equal(command?.type, "law")
    if (command?.type !== "law") return
    assert.equal(command.patch.warnDbfs, -3)
    assert.equal(command.patch.pullDb, 2)
    assert.equal(command.patch.pullIntervalMs, 1000)
    assert.equal(command.patch.maxDropDb, 8)
  })

  it("treats a positive warn as dB below full scale", () => {
    const plan = interpret("warn at 3")
    assert.equal(plan.complete, true)
    const command = plan.commands[0]
    assert.equal(command?.type, "law")
    if (command?.type !== "law") return
    assert.equal(command.patch.warnDbfs, -3)
  })

  it("refuses a raise and still pauses the rest", () => {
    const plan = interpret("make it louder and pause autopilot")
    assert.equal(plan.complete, true)
    assert.equal(plan.commands[0]?.type, "refuse")
    assert.equal(plan.commands[1]?.type, "pause")
  })

  it("refuses pulling the master up", () => {
    const plan = interpret("pull the master up two db")
    assert.equal(plan.complete, true)
    assert.equal(plan.commands[0]?.type, "refuse")
  })

  it("sets an absolute master level and leaves a plugin request for text steer", () => {
    const level = interpret("set the master to -4")
    assert.equal(level.complete, true)
    assert.equal(level.commands[0]?.type, "setMaster")
    if (level.commands[0]?.type === "setMaster") assert.equal(level.commands[0].db, -4)

    const plugin = interpret("put a compressor on the vocal and pause")
    assert.equal(plugin.complete, false)
    assert.match(plugin.leftover, /compressor/)
    assert.ok(plugin.commands.some((command) => command.type === "pause"))
    assert.ok(plugin.commands.some((command) => command.type === "refuse"))
  })

  it("drops a model plan that raises the master without a named level", () => {
    const commands = commandsFromModel(
      {
        commands: [
          { type: "setMaster", db: 4 },
          { type: "pause" },
          { type: "pull", amountDb: -2 },
        ],
        refused: ["open the session"],
      },
      "make it louder and pause",
    )
    assert.equal(commands.some((command) => command.type === "setMaster"), false)
    assert.equal(commands.some((command) => command.type === "pull"), false)
    assert.ok(commands.some((command) => command.type === "pause"))
    assert.ok(commands.some((command) => command.type === "refuse"))
  })

  it("keeps a named level and a partial law from the model", () => {
    const commands = commandsFromModel(
      {
        commands: [
          { type: "setMaster", db: -6 },
          { type: "law", pullDb: 2, pullIntervalSec: 1, maxDropDb: 8 },
        ],
        refused: [],
      },
      "set the master to -6 and pull 2 dB every second",
    )
    assert.equal(commands[0]?.type, "setMaster")
    assert.equal(commands[1]?.type, "law")
    if (commands[1]?.type === "law") {
      assert.equal(commands[1].patch.pullDb, 2)
      assert.equal(commands[1].patch.pullIntervalMs, 1000)
      assert.equal(commands[1].patch.maxDropDb, 8)
    }
  })
})
