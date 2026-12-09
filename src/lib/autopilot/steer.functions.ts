import { createServerFn } from "@tanstack/react-start"
import { commandsFromModel, modelPayloadFromText } from "./interpret.ts"

const SYSTEM = `You translate one utterance into JSON for a master-bus fader guard.
Return {"commands":[...],"refused":["short reasons"]}.
Commands, only these shapes:
{"type":"level"}
{"type":"pull","amountDb":0.1 to 12}
{"type":"pause"}
{"type":"resume"}
{"type":"arm"}
{"type":"stop"}
{"type":"play"}
{"type":"setMaster","db":-24 to 6}
{"type":"stimulus","db":-24 to 12}
{"type":"law","warnDbfs":-18 to -0.1,"clipDbfs":-6 to 0,"pullDb":0.5 to 3,"pullIntervalMs":500 to 8000,"maxDropDb":1 to 12}
{"type":"factory"}
Rules:
- pull is down only. Never emit a negative pull.
- setMaster only when the user names an absolute level (a number, unity, or zero). Louder, up, boost, or raise without a target goes in refused. Do not invent a higher level.
- law fields are the auto-correction spec. Omit fields the user did not change. Factory spec is warn -1, clip 0, pull 1.5, every 2000 ms, max drop 6. Use factory when they ask for the default, normal, or broadcast spec and give no other numbers.
- stimulus 3 is the clip tone, -0.4 is legal hot, 8 is past the floor. Include play when they ask to play it.
- The guard never rides the fader up, and it never touches a track, plugin, or session. Those requests go in refused.
- Order commands as spoken. No prose outside the JSON.`

export type SteerResult =
  | { ok: true; commands: ReturnType<typeof commandsFromModel> }
  | { ok: false; error: string }

let lastCallAt = 0

export const steerWithGrok = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (!input || typeof input !== "object") throw new Error("Bad steer request")
    const text = (input as { text?: unknown }).text
    const context = (input as { context?: unknown }).context
    if (typeof text !== "string" || text.trim().length < 1 || text.length > 500) {
      throw new Error("Say it in one short line")
    }
    const safeContext = typeof context === "string" ? context.replace(/[\u0000-\u001f]/g, " ").slice(0, 400) : ""
    return { text: text.trim().slice(0, 500), context: safeContext }
  })
  .handler(async ({ data }): Promise<SteerResult> => {
    const apiKey = process.env.XAI_API_KEY
    if (!apiKey) return { ok: false, error: "Text steer is unavailable" }

    const now = Date.now()
    if (now - lastCallAt < 1500) return { ok: false, error: "Wait a moment before the next text steer." }
    lastCallAt = now

    const body = {
      model: "grok-4.5",
      temperature: 0,
      max_tokens: 400,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `State: ${data.context || "unknown"}\nUtterance: ${data.text}` },
      ],
    }

    const run = (withJson: boolean) =>
      fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(withJson ? { ...body, response_format: { type: "json_object" } } : body),
      })

    try {
      let res = await run(true)
      if (res.status === 400) res = await run(false)
      if (!res.ok) return { ok: false, error: `Text steer failed (${res.status})` }
      const payload = (await res.json()) as { choices?: { message?: { content?: string } }[] }
      const content = payload.choices?.[0]?.message?.content ?? ""
      const commands = commandsFromModel(modelPayloadFromText(content), data.text)
      if (commands.length === 0) return { ok: false, error: "Text steer had nothing safe to run" }
      return { ok: true, commands }
    } catch {
      return { ok: false, error: "Text steer is unavailable" }
    }
  })
