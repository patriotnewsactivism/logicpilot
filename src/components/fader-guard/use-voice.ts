import { useEffect, useRef, useState } from "react"

type DeskSpeechRecognition = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: Event & { resultIndex: number; results: SpeechRecognitionResultList }) => void) | null
  onerror: ((event: Event & { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type DeskSpeechCtor = new () => DeskSpeechRecognition

function recognitionCtor(): DeskSpeechCtor | null {
  if (typeof window === "undefined") return null
  const host = window as Window & {
    SpeechRecognition?: DeskSpeechCtor
    webkitSpeechRecognition?: DeskSpeechCtor
  }
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null
}

export function forSpeech(text: string): string {
  return text
    .replace(/Uncalibrated MIDI preview.*$/i, "")
    .replace(/MIDI preview.*$/i, "")
    .replace(/−/g, " minus ")
    .replace(/\s+/g, " ")
    .trim()
}

export function speakReadback(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return
  const utter = new SpeechSynthesisUtterance(forSpeech(text).slice(0, 420))
  utter.lang = "en-US"
  utter.rate = 1
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utter)
}

export function useVoiceInput(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [hearing, setHearing] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [supported, setSupported] = useState<boolean | null>(null)
  const onFinalRef = useRef(onFinal)
  const recRef = useRef<DeskSpeechRecognition | null>(null)
  onFinalRef.current = onFinal

  useEffect(() => {
    setSupported(recognitionCtor() != null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      recRef.current?.abort()
      setListening(false)
      setHearing("")
      window.speechSynthesis?.cancel()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      recRef.current?.abort()
      window.speechSynthesis?.cancel()
    }
  }, [])

  function toggle() {
    const Ctor = recognitionCtor()
    if (!Ctor) {
      setError("This browser cannot hear you. Type it instead.")
      return
    }
    if (listening) {
      recRef.current?.stop()
      setListening(false)
      setHearing("")
      return
    }
    setError(null)
    window.speechSynthesis?.cancel()
    const rec = recRef.current ?? new Ctor()
    recRef.current = rec
    rec.continuous = false
    rec.interimResults = true
    rec.lang = "en-US"
    rec.onresult = (event) => {
      let finalText = ""
      let interim = ""
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i]?.[0]?.transcript ?? ""
        if (event.results[i]?.isFinal) finalText += piece
        else interim += piece
      }
      if (interim) setHearing(interim)
      const said = finalText.trim()
      if (!said) return
      setHearing("")
      setListening(false)
      try {
        rec.stop()
      } catch {
        /* already stopping */
      }
      onFinalRef.current(said)
    }
    rec.onerror = (event) => {
      if (event.error === "aborted") return
      setListening(false)
      setHearing("")
      setError(event.error === "not-allowed" ? "Microphone is blocked. Type the command instead." : "Didn't catch that.")
    }
    rec.onend = () => {
      setListening(false)
    }
    try {
      rec.start()
      setListening(true)
    } catch {
      setError("Microphone is already in use.")
      setListening(false)
    }
  }

  function clear() {
    setError(null)
  }

  return { listening, hearing, error, supported, toggle, clear }
}
