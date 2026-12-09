//#region node_modules/.nitro/vite/services/ssr/assets/interpret-BOvM4XVu.js
var PULL_DB = 1.5;
var PULL_INTERVAL_MS = 2e3;
var STIMULI = [
	{
		id: "legal",
		label: "Legal hot",
		db: -.4,
		hint: "Crosses −1 dBFS. Stays under 0, so the guard only warns."
	},
	{
		id: "clip",
		label: "Clip tone",
		db: 3,
		hint: "A steady over. Auto-pull should step the master down."
	},
	{
		id: "floor",
		label: "Past the floor",
		db: 8,
		hint: "Still over after a 6 dB drop. The guard stops and says so."
	}
];
var STEER_CHIPS = [
	"Arm autopilot and play the clip tone",
	"What's the master level",
	"Pull the master down two dB",
	"Pause autopilot",
	"Factory spec",
	"Warn at −3, pull 2 dB every second, stop 8 under"
];
var NUM_SRC = "-?\\d+(?:\\.\\d+)?|minus \\d+(?:\\.\\d+)?|negative \\d+(?:\\.\\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|a couple|a few|a bit|a little|a touch|couple|few|bit|little|touch";
var WORDS = {
	zero: 0,
	one: 1,
	two: 2,
	three: 3,
	four: 4,
	five: 5,
	six: 6,
	seven: 7,
	eight: 8,
	nine: 9,
	ten: 10,
	eleven: 11,
	twelve: 12,
	half: .5,
	couple: 2,
	few: 3,
	bit: 1,
	little: 1,
	touch: .5
};
function normalizeClause(raw) {
	return raw.toLowerCase().replace(/[−–—]/g, "-").replace(/['’]/g, "").replace(/decibels?/g, "db").replace(/d\s*bfs/g, "dbfs").replace(/d\s*b/g, "db").replace(/\bmilliseconds?\b/g, "ms").replace(/\bseconds?\b/g, "sec").replace(/[^a-z0-9.\-\s]/g, " ").replace(/\s+/g, " ").trim();
}
function splitClauses(raw) {
	return raw.replace(/[−–—]/g, "-").replace(/&/g, " and ").split(/\band\b|\bthen\b|,|;/gi).map((part) => normalizeClause(part)).filter(Boolean);
}
function parseNum(raw) {
	const t = raw.trim().replace(/^a\s+/, "");
	const neg = /^(?:minus|negative)\s+/.test(raw.trim());
	const core = raw.trim().replace(/^(?:minus|negative)\s+/, "").replace(/^a\s+/, "");
	if (WORDS[core] != null) {
		const value = WORDS[core];
		return neg ? -value : value;
	}
	if (WORDS[t] != null) return WORDS[t];
	const n = Number(core);
	if (!Number.isFinite(n)) return null;
	return neg ? -Math.abs(n) : n;
}
function belowZero(n) {
	if (n == null || !Number.isFinite(n)) return null;
	return n > 0 ? -n : n;
}
function isFactory(clause) {
	return /^(?:factory|default)(?: spec| settings| law)?$/.test(clause) || /^(?:back to|restore|reset)(?: the)? (?:factory |original |default )?spec$/.test(clause) || clause === "back to spec" || clause === "original spec";
}
function stimulusOf(clause) {
	if (/\bclip tone\b|\bclipping tone\b|\bthe clip\b/.test(clause)) return 3;
	if (/\blegal hot\b|\bhot but legal\b/.test(clause)) return -.4;
	if (/\bpast the floor\b|\bover the floor\b/.test(clause)) return 8;
	return null;
}
function isRaise(clause) {
	if (/\b(?:louder|hotter|boost)\b/.test(clause)) return true;
	if (/\braise\b/.test(clause)) return true;
	if (/\bincrease\b/.test(clause) && /\b(?:master|fader|level|volume|it)\b/.test(clause)) return true;
	if (/\b(?:up|higher)\b/.test(clause) && /\b(?:master|fader|level|volume|it)\b/.test(clause)) return true;
	if (/\bpull\b/.test(clause) && /\bup\b/.test(clause)) return true;
	return false;
}
function isOutside(clause) {
	return /\b(vocal|vocals|plugin|plugins|track|tracks|eq|compressor|limiter|reverb|session|logic|insert)\b/.test(clause);
}
function lawPatch(clause) {
	const patch = {};
	let hit = false;
	const warn = new RegExp(`(?:warn|warning)(?: threshold| level)? (?:at|to|of) (${NUM_SRC})`).exec(clause);
	if (warn) {
		const n = belowZero(parseNum(warn[1] ?? ""));
		if (n != null) {
			patch.warnDbfs = n;
			hit = true;
		}
	}
	const clip = new RegExp(`(?:clip|over)(?: threshold)? (?:at|to|of) (${NUM_SRC})|(?:pull only|only pull) (?:at|above) (${NUM_SRC})`).exec(clause);
	if (clip) {
		const n = belowZero(parseNum(clip[1] || clip[2] || ""));
		if (n != null) {
			patch.clipDbfs = n;
			hit = true;
		}
	}
	const everyN = new RegExp(`every (${NUM_SRC}) (sec|ms)`).exec(clause);
	if (everyN) {
		const n = parseNum(everyN[1] ?? "");
		if (n != null && n > 0) {
			patch.pullIntervalMs = everyN[2] === "ms" ? n : n * 1e3;
			hit = true;
		}
	} else if (/\bevery sec\b/.test(clause)) {
		patch.pullIntervalMs = 1e3;
		hit = true;
	}
	const between = new RegExp(`(?:interval|wait) (?:of )?(${NUM_SRC}) (sec|ms)`).exec(clause);
	if (between) {
		const n = parseNum(between[1] ?? "");
		if (n != null && n > 0) {
			patch.pullIntervalMs = between[2] === "ms" ? n : n * 1e3;
			hit = true;
		}
	}
	const drop = new RegExp(`(?:floor|max(?:imum)? drop|limit)(?: at| of| to)? (${NUM_SRC}) db under|stop (${NUM_SRC})(?: db)? under|never (?:drop|pull) more than (${NUM_SRC}) db|(${NUM_SRC}) db under(?: the arm)?`).exec(clause);
	if (drop) {
		const n = parseNum(drop[1] || drop[2] || drop[3] || drop[4] || "");
		if (n != null && n > 0) {
			patch.maxDropDb = n;
			hit = true;
		}
	}
	const oneShotMaster = /(?:master|fader|it) down/.test(clause);
	const pull = new RegExp(`(?:auto )?pull(?: size| of)? (${NUM_SRC}) db|(?:steps|step|correction) of (${NUM_SRC}) db|correction (?:of |by )?(${NUM_SRC}) db|(${NUM_SRC}) db pulls?`).exec(clause);
	if (pull && !oneShotMaster) {
		const n = parseNum(pull[1] || pull[2] || pull[3] || pull[4] || "");
		if (n != null && n > 0) {
			patch.pullDb = n;
			hit = true;
		}
	}
	return hit ? patch : null;
}
function parseClause(clause) {
	const c = clause.replace(/^please /, "");
	if (!c) return null;
	if (isFactory(c)) return [{ type: "factory" }];
	const stim = stimulusOf(c);
	if (stim != null) {
		const commands = [{
			type: "stimulus",
			db: stim
		}];
		if (/\b(?:play|start)\b/.test(c)) commands.push({ type: "play" });
		return commands;
	}
	if (/^(?:whats|what is|where is|read|tell me) (?:the )?(?:master|fader)(?: level)?$/.test(c)) return [{ type: "level" }];
	if (/^(?:master|fader) level$/.test(c) || /^how (?:hot|loud)(?: is it| is the master)?$/.test(c)) return [{ type: "level" }];
	if (/^whats the level$/.test(c)) return [{ type: "level" }];
	const absolute = new RegExp(`^(?:set|put|move|park|slide) (?:the )?(?:master|fader) (?:at|to) (unity|zero|${NUM_SRC})$`).exec(c) || new RegExp(`^(?:master|fader) (?:at|to) (unity|zero|${NUM_SRC})$`).exec(c);
	if (absolute) {
		const token = absolute[1] ?? "";
		const db = token === "unity" || token === "zero" ? 0 : parseNum(token);
		if (db == null) return [{
			type: "refuse",
			heard: c,
			because: "That level was not a number the desk can set."
		}];
		return [{
			type: "setMaster",
			db
		}];
	}
	const down = new RegExp(`^(?:pull|drop|lower|take|turn|bring|nudge) (?:the )?(?:master|fader|it) down (?:by )?(${NUM_SRC})(?: db| dbfs)?$`).exec(c);
	if (down) {
		const amountDb = parseNum(down[1] ?? "");
		if (amountDb == null || amountDb <= 0 || amountDb > 12) return [{
			type: "refuse",
			heard: c,
			because: `A hand pull has to be between 0.1 and 12 dB down.`
		}];
		return [{
			type: "pull",
			amountDb
		}];
	}
	if (/^stop(?: playback| the tone| tone)$/.test(c) || c === "stop") return [{ type: "stop" }];
	if (/^(?:start|play)(?: playback| the tone| tone)?$/.test(c)) return [{ type: "play" }];
	if (/^(?:arm|engage|enable)(?: autopilot| the guard| the autopilot)?$/.test(c)) return [{ type: "arm" }];
	if (/^(?:turn )?(?:the )?(?:autopilot|guard) on$/.test(c) || c === "take the master") return [{ type: "arm" }];
	if (/^(?:pause|kill)(?: autopilot| the guard| it)?$/.test(c)) return [{ type: "pause" }];
	if (/^stop (?:the )?(?:autopilot|guard)$/.test(c) || c === "hold the guard" || c === "autopilot off") return [{ type: "pause" }];
	if (/^resume(?: autopilot)?$/.test(c) || /^continue(?: autopilot)?$/.test(c)) return [{ type: "resume" }];
	const patch = lawPatch(c);
	if (patch && !isRaise(c)) return [{
		type: "law",
		patch
	}];
	if (isRaise(c)) return [{
		type: "refuse",
		heard: c,
		because: "The guard never raises the master."
	}];
	return null;
}
function mergeLaws(commands) {
	const merged = [];
	for (const command of commands) {
		const prev = merged[merged.length - 1];
		if (command.type === "law" && prev?.type === "law") merged[merged.length - 1] = {
			type: "law",
			patch: {
				...prev.patch,
				...command.patch
			}
		};
		else merged.push(command);
	}
	return merged;
}
/** Desk language only. Incomplete plans are the ones a text model may finish. */
function interpret(raw) {
	const clauses = splitClauses(raw);
	if (clauses.length === 0) return {
		commands: [{
			type: "refuse",
			heard: raw.trim(),
			because: "Nothing was said."
		}],
		complete: true,
		leftover: ""
	};
	const commands = [];
	const leftovers = [];
	for (const clause of clauses) {
		const parsed = parseClause(clause);
		if (parsed) {
			commands.push(...parsed);
			continue;
		}
		leftovers.push(clause);
		if (isOutside(clause)) commands.push({
			type: "refuse",
			heard: clause,
			because: "The guard only has the master. Tracks and plugins stay put."
		});
	}
	return {
		commands: mergeLaws(commands),
		complete: leftovers.length === 0,
		leftover: leftovers.join("; ")
	};
}
function num(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function oneCommand(item) {
	if (!item || typeof item !== "object") return null;
	const row = item;
	switch (row.type) {
		case "level":
		case "pause":
		case "resume":
		case "arm":
		case "stop":
		case "play":
		case "factory": return { type: row.type };
		case "pull": {
			const amountDb = num(row.amountDb);
			if (amountDb == null || amountDb <= 0 || amountDb > 12) return null;
			return {
				type: "pull",
				amountDb: Math.round(amountDb * 10) / 10
			};
		}
		case "setMaster": {
			const db = num(row.db);
			if (db == null) return null;
			return {
				type: "setMaster",
				db
			};
		}
		case "stimulus": {
			const db = num(row.db);
			if (db == null) return null;
			return {
				type: "stimulus",
				db
			};
		}
		case "law": {
			const patch = {};
			const warn = num(row.warnDbfs);
			const clip = num(row.clipDbfs);
			const pull = num(row.pullDb);
			const interval = num(row.pullIntervalMs) ?? (num(row.pullIntervalSec) != null ? num(row.pullIntervalSec) * 1e3 : null);
			const drop = num(row.maxDropDb);
			if (warn != null) patch.warnDbfs = warn;
			if (clip != null) patch.clipDbfs = clip;
			if (pull != null) patch.pullDb = pull;
			if (interval != null) patch.pullIntervalMs = interval;
			if (drop != null) patch.maxDropDb = drop;
			if (Object.keys(patch).length === 0) return null;
			return {
				type: "law",
				patch
			};
		}
		default: return null;
	}
}
function namesAbsoluteLevel(text) {
	const norm = normalizeClause(text);
	return /(?:master|fader) (?:at|to) (?:-?\d|minus \d|negative \d|unity|zero)/.test(norm);
}
/** Drop a model plan that would raise the master when the user never named a level. */
function commandsFromModel(payload, utterance) {
	const obj = payload && typeof payload === "object" ? payload : {};
	const rawList = Array.isArray(obj.commands) ? obj.commands : [];
	const commands = [];
	for (const item of rawList.slice(0, 8)) {
		const command = oneCommand(item);
		if (command) commands.push(command);
	}
	const refused = Array.isArray(obj.refused) ? obj.refused.filter((item) => typeof item === "string").map((item) => item.slice(0, 160)).slice(0, 6) : [];
	let guarded = commands;
	if (isRaise(normalizeClause(utterance)) && !namesAbsoluteLevel(utterance)) {
		const kept = commands.filter((command) => command.type !== "setMaster");
		if (kept.length !== commands.length) kept.push({
			type: "refuse",
			heard: "raise the master",
			because: "The guard never raises the master."
		});
		guarded = kept;
	}
	for (const reason of refused) {
		if (!reason.trim()) continue;
		guarded.push({
			type: "refuse",
			heard: reason.trim(),
			because: "Outside this desk, so it was not applied."
		});
	}
	return guarded;
}
function modelPayloadFromText(text) {
	const start = text.indexOf("{");
	const end = text.lastIndexOf("}");
	if (start < 0 || end <= start) throw new Error("no json");
	return JSON.parse(text.slice(start, end + 1));
}
//#endregion
export { commandsFromModel as a, STIMULI as i, PULL_INTERVAL_MS as n, interpret as o, STEER_CHIPS as r, modelPayloadFromText as s, PULL_DB as t };
