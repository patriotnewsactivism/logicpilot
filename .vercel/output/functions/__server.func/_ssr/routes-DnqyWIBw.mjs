import { i as __toESM } from "../_runtime.mjs";
import { b as require_jsx_runtime, q as require_react } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as Mic } from "../_libs/lucide-react.mjs";
import { n as TSS_SERVER_FUNCTION, r as getServerFnById, t as createServerFn } from "./ssr.mjs";
import { i as STIMULI, n as PULL_INTERVAL_MS, o as interpret, r as STEER_CHIPS, t as PULL_DB } from "./interpret-BOvM4XVu.mjs";
import { t as create } from "../_libs/zustand.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-DnqyWIBw.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function round1(n) {
	return Math.round(n * 10) / 10;
}
/** Signed level for the desk. Unicode minus, one decimal. Silence is −∞. */
function formatDb(n) {
	if (n <= -90) return "−∞";
	const rounded = round1(n);
	const abs = Math.abs(rounded).toFixed(1);
	if (rounded < 0) return `−${abs}`;
	if (rounded > 0) return `+${abs}`;
	return "0.0";
}
function formatSeconds(ms) {
	const seconds = ms / 1e3;
	return Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1);
}
function formatClock(at) {
	const d = new Date(at);
	return [
		d.getHours(),
		d.getMinutes(),
		d.getSeconds()
	].map((n) => String(n).padStart(2, "0")).join(":");
}
function meterPercent(db) {
	const min = -48;
	return (Math.min(6, Math.max(min, db)) - min) / 54 * 100;
}
function faderPercent(db) {
	return (Math.min(6, Math.max(-24, db)) - -24) / 30 * 100;
}
var DEFAULT_LAW = {
	warnDbfs: -1,
	clipDbfs: 0,
	pullDb: PULL_DB,
	pullIntervalMs: PULL_INTERVAL_MS,
	maxDropDb: 6
};
function sameLaw(a, b) {
	return a.warnDbfs === b.warnDbfs && a.clipDbfs === b.clipDbfs && a.pullDb === b.pullDb && a.pullIntervalMs === b.pullIntervalMs && a.maxDropDb === b.maxDropDb;
}
/** Desk limits. The guard can pull down inside these, and it still cannot raise. */
function clampLaw(law) {
	const clipDbfs = round1(Math.min(0, Math.max(-6, law.clipDbfs)));
	let warnDbfs = round1(Math.min(-.1, Math.max(-18, law.warnDbfs)));
	if (warnDbfs >= clipDbfs) warnDbfs = round1(Math.max(-18, clipDbfs - .1));
	const pullDb = round1(Math.min(3, Math.max(.5, law.pullDb)));
	const pullIntervalMs = Math.min(8e3, Math.max(500, Math.round(law.pullIntervalMs / 100) * 100));
	const maxDropDb = round1(Math.min(12, Math.max(1, law.maxDropDb)));
	return {
		warnDbfs,
		clipDbfs,
		pullDb,
		pullIntervalMs,
		maxDropDb
	};
}
function resolveLaw(current, patch) {
	const requested = {
		warnDbfs: patch.warnDbfs == null ? current.warnDbfs : round1(patch.warnDbfs),
		clipDbfs: patch.clipDbfs == null ? current.clipDbfs : round1(patch.clipDbfs),
		pullDb: patch.pullDb == null ? current.pullDb : round1(patch.pullDb),
		pullIntervalMs: patch.pullIntervalMs == null ? current.pullIntervalMs : Math.round(patch.pullIntervalMs),
		maxDropDb: patch.maxDropDb == null ? current.maxDropDb : round1(patch.maxDropDb)
	};
	const law = clampLaw(requested);
	return {
		law,
		clamped: !sameLaw(requested, law)
	};
}
function describeLaw(law, clamped) {
	return `${clamped ? "Clamped to the desk limits. " : ""}Auto correction: warn at ${formatDb(law.warnDbfs)} dBFS, pull at ${formatDb(law.clipDbfs)} dBFS by ${law.pullDb.toFixed(1)} dB, every ${formatSeconds(law.pullIntervalMs)} s, stop ${law.maxDropDb.toFixed(1)} dB under the arm. It never raises the master.`;
}
/**
* Mackie Control master fader: 14-bit pitch bend on MIDI channel 9
* (status 0xE8). Logic's fader law is not a published dB table — the
* position helper below is a preview map only and must not be sent to a
* real session until it is replaced with measured pairs.
*/
function encodeMasterPitchBend(value14) {
	const v = Math.max(0, Math.min(16383, Math.round(value14)));
	return [
		232,
		v & 127,
		v >> 7 & 127
	];
}
function formatMidi(bytes) {
	return bytes.map((b) => b.toString(16).padStart(2, "0")).join(" ");
}
/** Linear stand-in from −60…+6 dB onto 0…16383. Not Logic's curve. */
function uncalibratedPreviewPosition(db) {
	const minDb = -60;
	const t = (Math.min(6, Math.max(minDb, db)) - minDb) / 66;
	return Math.round(t * 16383);
}
function previewMasterMidi(db) {
	return formatMidi(encodeMasterPitchBend(uncalibratedPreviewPosition(db)));
}
var WORD_DB = {
	one: 1,
	two: 2,
	three: 3,
	four: 4,
	five: 5,
	six: 6
};
function normalizePhrase(raw) {
	return raw.toLowerCase().replace(/['’]/g, "").replace(/&/g, " and ").replace(/decibels?/g, "db").replace(/d\s*bfs/g, "db").replace(/d\s*b/g, "db").replace(/[^a-z0-9.\s]/g, " ").replace(/\s+/g, " ").trim();
}
function splitUtterance(raw) {
	return normalizePhrase(raw).split(/\band\b/g).map((part) => part.trim()).filter(Boolean);
}
function parseAmount(token) {
	const n = WORD_DB[token] ?? Number(token);
	if (!Number.isFinite(n) || n <= 0 || n > 12) return null;
	const rounded = Math.round(n * 10) / 10;
	if (Math.abs(rounded - n) > .001) return null;
	return rounded;
}
function parsePhrase(phrase) {
	const heard = phrase.trim();
	if (!heard) return {
		type: "refuse",
		heard: phrase
	};
	if (/^(whats|what is) the master level$/.test(heard) || heard === "master level") return { type: "level" };
	if (heard === "pause autopilot") return { type: "pause" };
	if (heard === "resume autopilot") return { type: "resume" };
	if (heard === "arm autopilot") return { type: "arm" };
	if (heard === "stop playback") return { type: "stop" };
	if (heard === "start playback" || heard === "play") return { type: "play" };
	const pull = heard.match(/^pull (?:the )?master down ([a-z0-9.]+) db$/);
	if (pull) {
		const amountDb = parseAmount(pull[1] ?? "");
		if (amountDb == null) return {
			type: "refuse",
			heard
		};
		return {
			type: "pull",
			amountDb
		};
	}
	return {
		type: "refuse",
		heard
	};
}
function createState(partial) {
	return {
		faderDb: 0,
		armedDb: null,
		paused: true,
		handedOff: false,
		autoPull: false,
		lastPullAt: null,
		floorAlerted: false,
		playing: false,
		stimulusDb: 3,
		peakDb: -96,
		peakHoldDb: -96,
		peakHoldUntil: 0,
		overCount: 0,
		warnCount: 0,
		inOver: false,
		inWarn: false,
		log: [],
		nextLogId: 1,
		readback: "Autopilot is paused. Play a tone, then arm it if you want the master to move.",
		killUsed: false,
		translatorUsed: false,
		sawPull: false,
		lastMidi: null,
		...partial,
		law: {
			...DEFAULT_LAW,
			...partial?.law
		}
	};
}
function floorDb(armedDb, maxDropDb = 6) {
	return round1(armedDb - maxDropDb);
}
function guardLive(state) {
	return state.autoPull && !state.paused && !state.handedOff && state.armedDb != null;
}
function measurePeak(state) {
	if (!state.playing) return -96;
	return round1(state.stimulusDb + state.faderDb);
}
function clampFader(db) {
	return round1(Math.min(6, Math.max(-24, db)));
}
function push(state, kind, message, peakDb, at) {
	const entry = {
		id: state.nextLogId,
		at,
		kind,
		peakDb,
		message
	};
	const log = [...state.log, entry];
	return {
		...state,
		nextLogId: state.nextLogId + 1,
		log: log.length > 200 ? log.slice(log.length - 200) : log
	};
}
function withPeak(state) {
	return {
		...state,
		peakDb: measurePeak(state)
	};
}
function tick(state, now) {
	const peak = measurePeak(state);
	let next = {
		...state,
		peakDb: peak
	};
	if (peak >= state.peakHoldDb) next = {
		...next,
		peakHoldDb: peak,
		peakHoldUntil: now + 800
	};
	else if (now >= state.peakHoldUntil) next = {
		...next,
		peakHoldDb: peak,
		peakHoldUntil: now + 800
	};
	const over = peak >= state.law.clipDbfs;
	const warn = !over && peak >= state.law.warnDbfs;
	if (over && !state.inOver) {
		next = push(next, "over", guardLive(state) ? `Over ${formatDb(peak)} dBFS.` : `Over ${formatDb(peak)} dBFS. Autopilot is off, so the fader stays.`, peak, now);
		next = {
			...next,
			inOver: true,
			inWarn: false,
			overCount: next.overCount + 1
		};
	} else if (!over && state.inOver) next = {
		...next,
		inOver: false
	};
	if (warn && !state.inWarn) {
		next = push(next, "warn", `Hot ${formatDb(peak)} dBFS. Under ${formatDb(state.law.clipDbfs)}, so the master stays put.`, peak, now);
		next = {
			...next,
			inWarn: true,
			warnCount: next.warnCount + 1
		};
	} else if (!warn && state.inWarn) next = {
		...next,
		inWarn: false
	};
	if (!over && next.floorAlerted) next = {
		...next,
		floorAlerted: false
	};
	return maybePull(next, now);
}
function maybePull(state, now) {
	if (state.peakDb < state.law.clipDbfs) return state;
	if (!guardLive(state) || state.armedDb == null) return state;
	const floor = floorDb(state.armedDb, state.law.maxDropDb);
	if (state.faderDb <= floor + .001) {
		if (state.floorAlerted) return state;
		const message = `Stopped at ${formatDb(floor)} dB, ${state.law.maxDropDb.toFixed(1)} dB under where you armed it. Still over. The guard will not pull again.`;
		return {
			...push(state, "floor", message, state.peakDb, now),
			floorAlerted: true,
			readback: message
		};
	}
	if (state.lastPullAt != null && now - state.lastPullAt < state.law.pullIntervalMs) return state;
	const target = clampFader(Math.max(floor, round1(state.faderDb - state.law.pullDb)));
	if (target >= state.faderDb - .001) return state;
	const midi = previewMasterMidi(target);
	const moved = {
		...state,
		faderDb: target,
		lastPullAt: now,
		sawPull: true,
		floorAlerted: false,
		lastMidi: midi
	};
	const peak = measurePeak(moved);
	const message = `Master to ${formatDb(target)} dB. Uncalibrated MIDI preview ${midi} — channel 9 pitch bend, not a measured Logic curve.`;
	return push({
		...moved,
		peakDb: peak,
		readback: message
	}, "pull", message, peak, now);
}
function engage(state, now) {
	const armedDb = state.faderDb;
	const every = formatSeconds(state.law.pullIntervalMs);
	const message = `Armed at ${formatDb(armedDb)} dB. Floor ${formatDb(floorDb(armedDb, state.law.maxDropDb))} dB. A ${formatDb(state.law.clipDbfs)} dBFS over pulls ${state.law.pullDb.toFixed(1)} dB, at most every ${every} ${every === "1" ? "second" : "seconds"}.`;
	return push({
		...state,
		armedDb,
		handedOff: false,
		paused: false,
		autoPull: true,
		floorAlerted: false,
		readback: message
	}, "arm", message, state.peakDb, now);
}
function pause(state, now) {
	if (state.paused) {
		const message = "Already paused. The master stays where it is.";
		return {
			...state,
			readback: message,
			killUsed: true
		};
	}
	const message = "Paused. The guard will not move the master.";
	return push({
		...state,
		paused: true,
		killUsed: true,
		readback: message
	}, "pause", message, state.peakDb, now);
}
function resume(state, now) {
	if (state.handedOff) {
		const message = "Refused to resume. The fader was moved by hand. Arm autopilot to set a new floor.";
		return push({
			...state,
			readback: message
		}, "refuse", message, state.peakDb, now);
	}
	if (state.armedDb == null || !state.autoPull) {
		const message = "Refused to resume. Nothing is armed. Say arm autopilot.";
		return push({
			...state,
			readback: message
		}, "refuse", message, state.peakDb, now);
	}
	if (!state.paused) {
		const message = `Already running. Floor ${formatDb(floorDb(state.armedDb))} dB.`;
		return {
			...state,
			readback: message
		};
	}
	const message = `Resumed. Floor stays ${formatDb(floorDb(state.armedDb))} dB.`;
	return push({
		...state,
		paused: false,
		readback: message
	}, "pause", message, state.peakDb, now);
}
function setFaderByHand(state, db, now) {
	const faderDb = clampFader(db);
	if (Math.abs(faderDb - state.faderDb) < .05) return state;
	const next = withPeak({
		...state,
		faderDb,
		handedOff: true
	});
	if (state.handedOff && !guardLive(state)) return next;
	const message = guardLive(state) ? "Guard released. That fader move was yours." : "Master fader moved by hand.";
	return push({
		...next,
		readback: message
	}, "handoff", message, next.peakDb, now);
}
function pullByCommand(state, amountDb, now) {
	const faderDb = clampFader(round1(state.faderDb - amountDb));
	const midi = previewMasterMidi(faderDb);
	const message = `Master to ${formatDb(faderDb)} dB on your command. Guard released. MIDI preview ${midi}, uncalibrated.`;
	return withPeak(push({
		...state,
		faderDb,
		handedOff: true,
		lastMidi: midi,
		readback: message
	}, "handoff", message, measurePeak({
		...state,
		faderDb
	}), now));
}
function setPlaying(state, playing, now) {
	if (state.playing === playing) {
		const message = playing ? "Already playing." : "Already stopped.";
		return {
			...state,
			readback: message
		};
	}
	const message = playing ? "Playing. The guard moves the master only while autopilot is armed and not paused." : "Stopped. Meter at silence. The fader stays.";
	return withPeak(push({
		...state,
		playing,
		readback: message
	}, "transport", message, measurePeak({
		...state,
		playing
	}), now));
}
function setStimulus(state, stimulusDb) {
	return withPeak({
		...state,
		stimulusDb: round1(stimulusDb)
	});
}
function applyCommand(state, command, now) {
	switch (command.type) {
		case "level": {
			const guard = guardLive(state) ? "Autopilot is on." : state.handedOff ? "Autopilot is off. You have the fader." : "Autopilot is off.";
			const message = `Master is ${formatDb(state.faderDb)} dB. Peak is ${formatDb(state.peakDb)} dBFS. ${guard}`;
			return {
				...state,
				readback: message
			};
		}
		case "pull": return pullByCommand(state, command.amountDb, now);
		case "pause": return pause(state, now);
		case "resume": return resume(state, now);
		case "arm": return engage(state, now);
		case "stop": return setPlaying(state, false, now);
		case "play": return setPlaying(state, true, now);
		case "refuse": {
			const because = command.because ?? "Not in the phrase list, so nothing was guessed.";
			const message = `Refused: "${command.heard}". ${because}`;
			return push({
				...state,
				readback: message
			}, "refuse", message, state.peakDb, now);
		}
	}
}
function applyUtterance(state, raw, now) {
	const parts = splitUtterance(raw);
	if (parts.length === 0) {
		const message = `Refused: "${raw.trim()}". Not in the phrase list, so nothing was guessed.`;
		return push({
			...state,
			translatorUsed: true,
			readback: message
		}, "refuse", message, state.peakDb, now);
	}
	let next = {
		...state,
		translatorUsed: true
	};
	const notes = [];
	for (let i = 0; i < parts.length; i += 1) {
		const command = parsePhrase(parts[i] ?? "");
		if (command.type === "refuse") {
			next = applyCommand(next, command, now);
			notes.push(next.readback);
			if (i < parts.length - 1) notes.push("Stopped before the rest of the sentence.");
			break;
		}
		next = applyCommand(next, command, now);
		notes.push(next.readback);
	}
	return {
		...next,
		readback: notes.join(" ")
	};
}
var STIMULUS_MIN_DB = -24;
var STIMULUS_MAX_DB = 12;
function setMasterTo(state, db, now) {
	const requested = round1(db);
	const faderDb = clampFader(requested);
	const bound = Math.abs(faderDb - requested) > .05 ? ` Held inside ${formatDb(-24)} to ${formatDb(6)}.` : "";
	if (Math.abs(faderDb - state.faderDb) < .05) {
		const message = `Master stays ${formatDb(state.faderDb)} dB.${bound}`;
		return {
			...state,
			readback: message
		};
	}
	const next = withPeak({
		...state,
		faderDb,
		handedOff: true
	});
	const message = `Master set to ${formatDb(faderDb)} dB by command. Guard released.${bound}`;
	return push({
		...next,
		readback: message
	}, "handoff", message, next.peakDb, now);
}
function setStimulusSpoken(state, db, now) {
	const requested = round1(db);
	const stimulusDb = round1(Math.min(STIMULUS_MAX_DB, Math.max(STIMULUS_MIN_DB, requested)));
	const next = withPeak({
		...state,
		stimulusDb
	});
	const message = `Test tone ${formatDb(stimulusDb)} dB into the master.`;
	return push({
		...next,
		readback: message
	}, "transport", message, next.peakDb, now);
}
function retune(state, patch, now) {
	const { law, clamped } = resolveLaw(state.law, patch);
	const message = describeLaw(law, clamped);
	return push({
		...state,
		law,
		floorAlerted: false,
		readback: message
	}, "law", message, state.peakDb, now);
}
function restoreFactory(state, now) {
	const law = { ...DEFAULT_LAW };
	const message = `Factory spec restored. ${describeLaw(law, false)}`;
	return push({
		...state,
		law,
		floorAlerted: false,
		readback: message
	}, "law", message, state.peakDb, now);
}
function applySteer(state, command, now) {
	switch (command.type) {
		case "note": return {
			...state,
			readback: command.text
		};
		case "factory": return restoreFactory(state, now);
		case "law": return retune(state, command.patch, now);
		case "setMaster": return setMasterTo(state, command.db, now);
		case "stimulus": return setStimulusSpoken(state, command.db, now);
		case "refuse": return applyCommand(state, {
			type: "refuse",
			heard: command.heard,
			because: command.because
		}, now);
		case "level":
		case "pull":
		case "pause":
		case "resume":
		case "arm":
		case "stop":
		case "play": return applyCommand(state, command, now);
	}
}
function applyPlan(state, commands, now) {
	if (commands.length === 0) {
		const message = "Nothing to run.";
		return {
			...state,
			translatorUsed: true,
			readback: message
		};
	}
	let next = {
		...state,
		translatorUsed: true
	};
	const notes = [];
	for (const command of commands) {
		next = applySteer(next, command, now);
		notes.push(next.readback);
	}
	return {
		...next,
		readback: notes.join(" ")
	};
}
var createSsrRpc = (functionId) => {
	const url = "/_serverFn/" + functionId;
	const serverFnMeta = { id: functionId };
	const fn = async (...args) => {
		return (await getServerFnById(functionId, { origin: "server" }))(...args);
	};
	return Object.assign(fn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var steerWithGrok = createServerFn({ method: "POST" }).validator((input) => {
	if (!input || typeof input !== "object") throw new Error("Bad steer request");
	const text = input.text;
	const context = input.context;
	if (typeof text !== "string" || text.trim().length < 1 || text.length > 500) throw new Error("Say it in one short line");
	const safeContext = typeof context === "string" ? context.replace(/[\u0000-\u001f]/g, " ").slice(0, 400) : "";
	return {
		text: text.trim().slice(0, 500),
		context: safeContext
	};
}).handler(createSsrRpc("4c62943cb1e64720303aed05d081506bf8f0d42838f3d399eed5d6158d0f03bf"));
function dataOf(store) {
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
		law: store.law
	};
}
var useAutopilot = create((set) => ({
	...createState(),
	tick: () => set((store) => tick(dataOf(store), Date.now())),
	engage: () => set((store) => engage(dataOf(store), Date.now())),
	pause: () => set((store) => pause(dataOf(store), Date.now())),
	say: (text) => set((store) => applyUtterance(dataOf(store), text, Date.now())),
	applyPlan: (commands) => set((store) => applyPlan(dataOf(store), commands, Date.now())),
	setFader: (db) => set((store) => setFaderByHand(dataOf(store), db, Date.now())),
	setPlaying: (playing) => set((store) => setPlaying(dataOf(store), playing, Date.now())),
	setStimulus: (db) => set((store) => setStimulus(dataOf(store), db))
}));
function recognitionCtor() {
	if (typeof window === "undefined") return null;
	const host = window;
	return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}
function forSpeech(text) {
	return text.replace(/Uncalibrated MIDI preview.*$/i, "").replace(/MIDI preview.*$/i, "").replace(/−/g, " minus ").replace(/\s+/g, " ").trim();
}
function speakReadback(text) {
	if (typeof window === "undefined" || !window.speechSynthesis) return;
	const utter = new SpeechSynthesisUtterance(forSpeech(text).slice(0, 420));
	utter.lang = "en-US";
	utter.rate = 1;
	window.speechSynthesis.cancel();
	window.speechSynthesis.speak(utter);
}
function useVoiceInput(onFinal) {
	const [listening, setListening] = (0, import_react.useState)(false);
	const [hearing, setHearing] = (0, import_react.useState)("");
	const [error, setError] = (0, import_react.useState)(null);
	const [supported, setSupported] = (0, import_react.useState)(null);
	const onFinalRef = (0, import_react.useRef)(onFinal);
	const recRef = (0, import_react.useRef)(null);
	onFinalRef.current = onFinal;
	(0, import_react.useEffect)(() => {
		setSupported(recognitionCtor() != null);
		const onKey = (event) => {
			if (event.key !== "Escape") return;
			recRef.current?.abort();
			setListening(false);
			setHearing("");
			window.speechSynthesis?.cancel();
		};
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("keydown", onKey);
			recRef.current?.abort();
			window.speechSynthesis?.cancel();
		};
	}, []);
	function toggle() {
		const Ctor = recognitionCtor();
		if (!Ctor) {
			setError("This browser cannot hear you. Type it instead.");
			return;
		}
		if (listening) {
			recRef.current?.stop();
			setListening(false);
			setHearing("");
			return;
		}
		setError(null);
		window.speechSynthesis?.cancel();
		const rec = recRef.current ?? new Ctor();
		recRef.current = rec;
		rec.continuous = false;
		rec.interimResults = true;
		rec.lang = "en-US";
		rec.onresult = (event) => {
			let finalText = "";
			let interim = "";
			for (let i = event.resultIndex; i < event.results.length; i += 1) {
				const piece = event.results[i]?.[0]?.transcript ?? "";
				if (event.results[i]?.isFinal) finalText += piece;
				else interim += piece;
			}
			if (interim) setHearing(interim);
			const said = finalText.trim();
			if (!said) return;
			setHearing("");
			setListening(false);
			try {
				rec.stop();
			} catch {}
			onFinalRef.current(said);
		};
		rec.onerror = (event) => {
			if (event.error === "aborted") return;
			setListening(false);
			setHearing("");
			setError(event.error === "not-allowed" ? "Microphone is blocked. Type the command instead." : "Didn't catch that.");
		};
		rec.onend = () => {
			setListening(false);
		};
		try {
			rec.start();
			setListening(true);
		} catch {
			setError("Microphone is already in use.");
			setListening(false);
		}
	}
	function clear() {
		setError(null);
	}
	return {
		listening,
		hearing,
		error,
		supported,
		toggle,
		clear
	};
}
var METER_MARKS = [
	6,
	0,
	-1,
	-12,
	-24
];
function Console() {
	(0, import_react.useEffect)(() => {
		const id = window.setInterval(() => useAutopilot.getState().tick(), 50);
		return () => window.clearInterval(id);
	}, []);
	(0, import_react.useEffect)(() => {
		const onKey = (event) => {
			const target = event.target;
			const typing = target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
			if (event.key === "Escape") {
				if (typing) target.blur();
				useAutopilot.getState().pause();
				return;
			}
			if (typing) return;
			if (event.key === "k" || event.key === "K") {
				event.preventDefault();
				useAutopilot.getState().pause();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-screen bg-bg text-fg",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto flex max-w-6xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Header, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Desk, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid gap-6 lg:grid-cols-5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-6 lg:col-span-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Rules, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Proof, {})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-6 lg:col-span-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Translator, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Log, {})]
					})]
				})
			]
		})
	});
}
function Header() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
		className: "flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "max-w-xl",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "font-mono text-xs tracking-widest text-accent uppercase",
					children: "Master bus"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "mt-1 text-3xl font-semibold tracking-tight sm:text-4xl",
					children: "Fader Guard"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-2 text-pretty text-muted",
					children: "Speak or type. It steers the master and retunes the auto-correction to the spec you name. It never raises the fader on its own."
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-2 gap-3 sm:flex sm:items-center",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(GuardSwitch, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KillButton, {})]
		})]
	});
}
function GuardSwitch() {
	const live = useAutopilot((s) => guardLive(s));
	const engage = useAutopilot((s) => s.engage);
	const pause = useAutopilot((s) => s.pause);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		role: "switch",
		"aria-checked": live,
		onClick: () => live ? pause() : engage(),
		className: "flex min-h-11 items-center justify-center gap-3 rounded-sm border px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + (live ? "border-accent bg-accent text-accent-fg" : "border-line bg-surface text-fg"),
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "size-2.5 rounded-full " + (live ? "bg-accent-fg" : "bg-line"),
			"aria-hidden": "true"
		}), "Autopilot"]
	});
}
function KillButton() {
	const live = useAutopilot((s) => guardLive(s));
	const pause = useAutopilot((s) => s.pause);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		onClick: () => pause(),
		className: "min-h-11 rounded-sm px-4 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + (live ? "bg-clip text-clip-fg" : "border border-line bg-surface text-muted"),
		children: live ? "Kill" : "Paused"
	});
}
function Desk() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "well rounded-sm p-4 sm:p-5",
		"aria-label": "Master desk",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-6 lg:flex-row lg:items-stretch",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex h-80 min-w-0 flex-1 gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scale, {}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Meters, {}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MasterFader, {})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Readout, {})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-6 flex flex-col gap-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StimulusPicker, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Transport, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FloorNote, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MidiLine, {})
			]
		})]
	});
}
function Scale() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex h-full w-12 shrink-0 flex-col",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "mb-2 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "relative min-h-0 flex-1",
			children: METER_MARKS.map((mark) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "absolute right-0 -translate-y-1/2 font-mono text-xs text-muted tabular-nums",
				style: { bottom: `${meterPercent(mark)}%` },
				children: formatDb(mark)
			}, mark))
		})]
	});
}
function Meters() {
	const peak = useAutopilot((s) => s.peakDb);
	const hold = useAutopilot((s) => s.peakHoldDb);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex min-w-0 flex-1 gap-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Meter, {
			label: "L",
			db: peak,
			hold
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Meter, {
			label: "R",
			db: peak,
			hold
		})]
	});
}
function Meter({ label, db, hold }) {
	const shown = db <= -90 ? -48 : db;
	const held = hold <= -90 ? -48 : hold;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex h-full min-w-0 flex-1 flex-col items-center",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "mb-2 font-mono text-xs text-muted",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "relative h-full w-full max-w-14 overflow-hidden rounded-sm border border-line bg-bg",
			role: "meter",
			"aria-label": `${label} peak`,
			"aria-valuemin": -48,
			"aria-valuemax": 6,
			"aria-valuenow": Math.max(-48, Math.min(6, Math.round(db))),
			"aria-valuetext": `${formatDb(db)} dBFS`,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "meter-fill absolute inset-x-0 bottom-0",
					style: { height: `${meterPercent(shown)}%` }
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "absolute inset-x-0 h-px bg-fg",
					style: { bottom: `${meterPercent(held)}%` }
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "absolute inset-x-0 h-px bg-clip",
					style: { bottom: `${meterPercent(0)}%` }
				})
			]
		})]
	});
}
function MasterFader() {
	const faderDb = useAutopilot((s) => s.faderDb);
	const armedDb = useAutopilot((s) => s.armedDb);
	const maxDrop = useAutopilot((s) => s.law.maxDropDb);
	const setFader = useAutopilot((s) => s.setFader);
	const trackRef = (0, import_react.useRef)(null);
	const cap = faderPercent(faderDb);
	const unity = faderPercent(0);
	const floor = armedDb == null ? null : faderPercent(floorDb(armedDb, maxDrop));
	function dbFromPointer(clientY) {
		const rect = trackRef.current?.getBoundingClientRect();
		if (!rect || rect.height <= 0) return faderDb;
		const travel = rect.height - 24;
		const t = 1 - (clientY - rect.top - 12) / travel;
		const db = -24 + Math.min(1, Math.max(0, t)) * 30;
		return Math.round(db * 10) / 10;
	}
	function onPointerDown(event) {
		event.currentTarget.setPointerCapture(event.pointerId);
		setFader(dbFromPointer(event.clientY));
	}
	function onPointerMove(event) {
		if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
		setFader(dbFromPointer(event.clientY));
	}
	function onKeyDown(event) {
		const step = event.shiftKey ? 1.5 : .5;
		if (event.key === "ArrowUp" || event.key === "ArrowRight") {
			event.preventDefault();
			setFader(faderDb + step);
		} else if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
			event.preventDefault();
			setFader(faderDb - step);
		} else if (event.key === "Home") {
			event.preventDefault();
			setFader(-24);
		} else if (event.key === "End") {
			event.preventDefault();
			setFader(6);
		}
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex h-full w-16 shrink-0 flex-col items-center",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "mb-2 font-mono text-xs text-muted",
			children: "M"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			ref: trackRef,
			role: "slider",
			tabIndex: 0,
			"aria-label": "Master fader",
			"aria-valuemin": -24,
			"aria-valuemax": 6,
			"aria-valuenow": faderDb,
			"aria-valuetext": `${formatDb(faderDb)} decibels`,
			onPointerDown,
			onPointerMove,
			onKeyDown,
			className: "relative h-full w-full touch-none rounded-sm border border-line bg-bg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-x-5 top-3 bottom-3 rounded-sm bg-raised" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "absolute inset-x-2 top-3 bottom-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "absolute right-0 left-0 h-px bg-line",
						style: { bottom: `${unity}%` }
					}),
					floor != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "absolute right-0 left-0 h-px bg-clip",
						style: { bottom: `${floor}%` }
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "fader-cap absolute right-0 left-0 h-4 rounded-sm bg-fg",
						style: {
							bottom: `${cap}%`,
							transform: "translateY(50%)"
						}
					})
				]
			})]
		})]
	});
}
function Readout() {
	const peak = useAutopilot((s) => s.peakDb);
	const fader = useAutopilot((s) => s.faderDb);
	const over = peak >= 0 && peak > -90;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex shrink-0 flex-row gap-8 lg:w-44 lg:flex-col lg:justify-end lg:gap-6",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-mono text-xs tracking-widest text-muted uppercase",
				children: "Peak"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-mono text-5xl tabular-nums " + (over ? "text-clip" : !over && peak >= -1 && peak > -90 ? "text-accent" : "text-fg"),
				children: formatDb(peak)
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-mono text-sm text-muted",
				children: "dBFS"
			})
		] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-mono text-xs tracking-widest text-muted uppercase",
				children: "Master"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-mono text-3xl tabular-nums",
				children: formatDb(fader)
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-mono text-sm text-muted",
				children: "dB"
			})
		] })]
	});
}
function StimulusPicker() {
	const stimulusDb = useAutopilot((s) => s.stimulusDb);
	const setStimulus = useAutopilot((s) => s.setStimulus);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		role: "radiogroup",
		"aria-label": "Test tone into the master",
		className: "grid gap-2 sm:grid-cols-3",
		children: STIMULI.map((item) => {
			const on = item.db === stimulusDb;
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				role: "radio",
				"aria-checked": on,
				onClick: () => setStimulus(item.db),
				className: "min-h-11 rounded-sm border px-3 py-3 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + (on ? "border-accent bg-raised" : "border-line bg-surface"),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-baseline justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-medium",
						children: item.label
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-mono text-sm tabular-nums text-muted",
						children: formatDb(item.db)
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mt-1 block text-sm text-pretty text-muted",
					children: item.hint
				})]
			}, item.id);
		})
	});
}
function Transport() {
	const playing = useAutopilot((s) => s.playing);
	const setPlaying = useAutopilot((s) => s.setPlaying);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		"aria-pressed": playing,
		onClick: () => setPlaying(!playing),
		className: "min-h-11 rounded-sm px-4 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + (playing ? "bg-fg text-bg" : "bg-accent text-accent-fg"),
		children: playing ? "Stop playback" : "Play tone"
	});
}
function FloorNote() {
	const armed = useAutopilot((s) => s.armedDb);
	const handed = useAutopilot((s) => s.handedOff);
	const maxDrop = useAutopilot((s) => s.law.maxDropDb);
	if (armed == null) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		className: "text-sm text-pretty text-muted",
		children: "Autopilot is off. Turning it on snapshots this fader and sets the floor under it."
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
		className: "text-sm text-pretty text-muted",
		children: [
			"Armed at ",
			formatDb(armed),
			" dB. Floor ",
			formatDb(floorDb(armed, maxDrop)),
			" dB.",
			handed ? " Your hand has the fader — arm it again to take a new floor." : ""
		]
	});
}
function MidiLine() {
	const midi = useAutopilot((s) => s.lastMidi);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		className: "font-mono text-xs text-pretty text-muted",
		children: midi ? `Last MIDI ${midi}. Channel 9 pitch bend. Preview map, not a measured Logic curve.` : "No MIDI yet. A move is channel 9 pitch bend. The preview map is not calibrated to Logic."
	});
}
function Rules() {
	const law = useAutopilot((s) => s.law);
	const rows = [
		[`${formatDb(law.clipDbfs)} dBFS`, `Pull the master down ${law.pullDb.toFixed(1)} dB`],
		[`${formatDb(law.warnDbfs)} dBFS`, "Warn and log. Do not touch the fader"],
		[`${formatSeconds(law.pullIntervalMs)} s`, "Soonest the next automatic pull"],
		[`${law.maxDropDb.toFixed(1)} dB under arm`, "Stop and say so, even if it is still over"]
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		"aria-label": "Guard rules",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "font-mono text-xs tracking-widest text-muted uppercase",
				children: "What it will do"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dl", {
				className: "mt-3 grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2",
				children: rows.map(([term, detail]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "bg-surface px-4 py-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
						className: "font-mono text-sm text-accent",
						children: term
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
						className: "mt-1 text-sm text-pretty",
						children: detail
					})]
				}, term))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm text-pretty text-muted",
				children: "These are the live spec. Say a new one to retune it. It never raises the master, and it never touches a track fader, a plugin, or the session. Esc or K pauses it."
			})
		]
	});
}
function Proof() {
	const caught = useAutopilot((s) => s.overCount + s.warnCount > 0);
	const pulled = useAutopilot((s) => s.sawPull);
	const held = useAutopilot((s) => s.sawPull && (s.floorAlerted || s.peakDb < 0));
	const spoken = useAutopilot((s) => s.translatorUsed);
	const killed = useAutopilot((s) => s.killUsed);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		"aria-label": "Proof",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
			className: "font-mono text-xs tracking-widest text-muted uppercase",
			children: "Proof"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
			className: "mt-3 grid gap-2 sm:grid-cols-2",
			children: [
				["Catch a peak", caught],
				["Step the fader down", pulled],
				["Hold, or stop at the floor", held],
				["Run a phrase", spoken],
				["Hit kill", killed]
			].map(([label, done], index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
				className: "flex min-h-11 items-center gap-3 rounded-sm border border-line bg-surface px-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-xs " + (done ? "bg-accent text-accent-fg" : "bg-raised text-muted"),
					children: index + 1
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: done ? "text-fg" : "text-muted",
					children: label
				})]
			}, label))
		})]
	});
}
function deskContext() {
	const s = useAutopilot.getState();
	const law = s.law;
	return [
		`fader ${formatDb(s.faderDb)} dB`,
		`peak ${formatDb(s.peakDb)} dBFS`,
		s.armedDb == null ? "not armed" : `armed ${formatDb(s.armedDb)} dB`,
		s.paused ? "paused" : "running",
		s.playing ? "playing" : "stopped",
		`warn ${law.warnDbfs}`,
		`clip ${law.clipDbfs}`,
		`pull ${law.pullDb}`,
		`every ${law.pullIntervalMs} ms`,
		`max drop ${law.maxDropDb}`
	].join(", ");
}
function Translator() {
	const apply = useAutopilot((s) => s.applyPlan);
	const law = useAutopilot((s) => s.law);
	const readback = useAutopilot((s) => s.readback);
	const [text, setText] = (0, import_react.useState)("");
	const [thinking, setThinking] = (0, import_react.useState)(false);
	const [status, setStatus] = (0, import_react.useState)(null);
	const [speakBack, setSpeakBack] = (0, import_react.useState)(false);
	const busy = (0, import_react.useRef)(false);
	const submitRef = (0, import_react.useRef)(() => {});
	const voice = useVoiceInput((said) => submitRef.current(said, "voice"));
	function finish(commands, source) {
		apply(commands);
		if (source === "voice" || speakBack) speakReadback(useAutopilot.getState().readback);
	}
	async function submit(phrase, source) {
		const trimmed = phrase.trim();
		if (!trimmed) return;
		if (busy.current) {
			setStatus("Still reading the last line.");
			return;
		}
		voice.clear();
		const plan = interpret(trimmed);
		if (source === "text") setText("");
		if (plan.complete) {
			setStatus(null);
			finish(plan.commands, source);
			return;
		}
		busy.current = true;
		setThinking(true);
		setStatus("Reading that against the spec…");
		try {
			const result = await steerWithGrok({ data: {
				text: trimmed,
				context: deskContext()
			} });
			if (result.ok && result.commands.length > 0) {
				setStatus(null);
				finish(result.commands, source);
			} else {
				const commands = [...plan.commands];
				const reason = result.ok ? "Text steer had nothing safe to run." : result.error;
				if (plan.leftover) commands.push({
					type: "note",
					text: `Left untouched: "${plan.leftover}". ${reason} Only the desk language ran.`
				});
				setStatus(reason);
				finish(commands.length > 0 ? commands : [{
					type: "refuse",
					heard: trimmed,
					because: reason
				}], source);
			}
		} catch {
			const commands = [...plan.commands];
			commands.push({
				type: "note",
				text: plan.leftover ? `Left untouched: "${plan.leftover}". Text steer is unavailable, so that part was not guessed.` : "Text steer is unavailable."
			});
			setStatus("Text steer is unavailable");
			finish(commands, source);
		} finally {
			busy.current = false;
			setThinking(false);
		}
	}
	submitRef.current = (phrase, source) => {
		submit(phrase, source);
	};
	const line = voice.listening ? `Hearing${voice.hearing ? `: ${voice.hearing}` : "…"}` : thinking ? "Reading that against the spec…" : voice.error ?? status;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		"aria-label": "Steer the guard",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "font-mono text-xs tracking-widest text-muted uppercase",
				children: "Steer"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-sm text-pretty text-muted",
				children: "Talk or type. Desk lines run here. A looser line goes to text steer, which may only arm, pause, move the master down, or retune the auto-correction inside the desk limits."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: "mt-3 flex flex-col gap-2 sm:flex-row",
				onSubmit: (event) => {
					event.preventDefault();
					submit(text, "text");
				},
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "sr-only",
						htmlFor: "phrase",
						children: "Command"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						id: "phrase",
						value: text,
						onChange: (event) => setText(event.target.value),
						placeholder: "Warn at minus 3, pull 2 dB every second",
						autoComplete: "off",
						disabled: thinking,
						className: "min-h-11 min-w-0 flex-1 rounded-sm border border-line bg-bg px-3 font-mono text-sm text-fg outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							"aria-pressed": voice.listening,
							onClick: voice.toggle,
							className: "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-sm border px-4 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:flex-none " + (voice.listening ? "border-accent bg-accent text-accent-fg" : "border-line bg-surface text-fg"),
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, {
								className: "size-4",
								"aria-hidden": "true"
							}), voice.listening ? "Stop" : "Listen"]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: thinking,
							className: "min-h-11 flex-1 rounded-sm bg-fg px-4 text-sm font-semibold text-bg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 sm:flex-none",
							children: thinking ? "Reading…" : "Run"
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-2 flex flex-wrap items-center gap-2",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					"aria-pressed": speakBack,
					onClick: () => setSpeakBack((on) => !on),
					className: "min-h-11 rounded-sm border px-3 text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + (speakBack ? "border-accent bg-raised text-fg" : "border-line bg-surface text-muted"),
					children: speakBack ? "Speaking replies" : "Speak replies"
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 min-h-6 font-mono text-xs text-pretty text-accent",
				"aria-live": "polite",
				children: line || (voice.supported === false ? "Listening needs a browser that can hear you. Typing still works." : "")
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex flex-wrap gap-2",
				children: STEER_CHIPS.map((phrase) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					disabled: thinking,
					onClick: () => void submit(phrase, "text"),
					className: "min-h-11 rounded-sm border border-line bg-surface px-3 text-left text-sm text-fg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60",
					children: phrase
				}, phrase))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-3 font-mono text-xs text-pretty text-muted",
				children: [
					"Spec now: warn ",
					formatDb(law.warnDbfs),
					" dBFS · pull at ",
					formatDb(law.clipDbfs),
					" by ",
					law.pullDb.toFixed(1),
					" dB · every ",
					formatSeconds(law.pullIntervalMs),
					" s · floor ",
					law.maxDropDb.toFixed(1),
					" dB under"
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				"aria-live": "polite",
				className: "mt-3 min-h-16 text-pretty text-fg",
				children: readback
			})
		]
	});
}
var KIND_CLASS = {
	over: "text-clip",
	floor: "text-clip",
	warn: "text-accent",
	arm: "text-accent",
	pull: "text-fg",
	handoff: "text-fg",
	pause: "text-muted",
	refuse: "text-muted",
	transport: "text-muted",
	law: "text-accent"
};
function Log() {
	const items = [...useAutopilot((s) => s.log)].reverse();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		"aria-label": "Event log",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
			className: "font-mono text-xs tracking-widest text-muted uppercase",
			children: "Log"
		}), items.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 text-sm text-muted",
			children: "Nothing yet. Play the clip tone."
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
			className: "mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto",
			children: items.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
				className: "border-t border-line pt-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "font-mono text-xs text-muted tabular-nums",
					children: [formatClock(entry.at), entry.peakDb != null && entry.peakDb > -90 ? `  ${formatDb(entry.peakDb)} dBFS` : ""]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-pretty " + KIND_CLASS[entry.kind],
					children: entry.message
				})]
			}, entry.id))
		})]
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Console, {});
}
//#endregion
export { Home as component };
