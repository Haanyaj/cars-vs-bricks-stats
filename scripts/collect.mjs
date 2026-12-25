// Relevé des stats Roblox, lancé par la GitHub Action toutes les 10 min.
// Usage : node scripts/collect.mjs <dossier-de-sortie>
// Écrit latest.json et history.json dans le dossier.
// Clé optionnelle : ROBLOX_API_KEY (secret chiffré GitHub), jamais écrite dans un fichier.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHmac } from "node:crypto";
import { join } from "node:path";

const UNIVERSE = process.env.UNIVERSE_ID || "10788357580";
const OUT = process.argv[2] || "data";
const KEEP_MS = 30 * 24 * 3600e3;

const headers = { "User-Agent": "cars-vs-bricks-stats", Accept: "application/json" };
// La clé ne part que vers apis.roblox.com (API Analytics), jamais vers les API publiques.
const API_KEY = process.env.ROBLOX_API_KEY || "";

async function getJson(url) {
	const res = await fetch(url, { headers });
	if (!res.ok) throw new Error(`${res.status} ${url}`);
	return res.json();
}

async function countServers(placeId) {
	let cursor = "";
	let servers = 0;
	for (let page = 0; page < 5; page++) {
		const data = await getJson(
			`https://games.roblox.com/v1/games/${placeId}/servers/Public?limit=100${cursor ? `&cursor=${cursor}` : ""}`,
		);
		servers += (data.data ?? []).length;
		if (!data.nextPageCursor) break;
		cursor = encodeURIComponent(data.nextPageCursor);
	}
	return servers;
}

const game = (await getJson(`https://games.roblox.com/v1/games?universeIds=${UNIVERSE}`)).data?.[0];
if (!game) throw new Error("Jeu introuvable");
const [votes, icon, servers] = await Promise.allSettled([
	getJson(`https://games.roblox.com/v1/games/votes?universeIds=${UNIVERSE}`),
	getJson(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${UNIVERSE}&size=150x150&format=Png`),
	countServers(game.rootPlaceId),
]);
const v = votes.status === "fulfilled" ? votes.value.data?.[0] : null;

const latest = {
	time: Date.now(),
	universeId: game.id,
	placeId: game.rootPlaceId,
	name: game.name,
	creator: game.creator?.name,
	playing: game.playing ?? 0,
	visits: game.visits ?? 0,
	favorites: game.favoritedCount ?? 0,
	maxPlayers: game.maxPlayers,
	updated: game.updated,
	genre: [game.genre_l1, game.genre_l2].filter(Boolean).join(" / "),
	upVotes: v?.upVotes ?? null,
	downVotes: v?.downVotes ?? null,
	icon: icon.status === "fulfilled" ? icon.value.data?.[0]?.imageUrl : null,
	servers: servers.status === "fulfilled" ? servers.value : null,
};

await mkdir(OUT, { recursive: true });
let history = [];
try {
	history = JSON.parse(await readFile(join(OUT, "history.json"), "utf8"));
} catch {}
// Une ligne : [heure, joueurs, visites, favoris, serveurs]
history.push([latest.time, latest.playing, latest.visits, latest.favorites, latest.servers]);
history = history.filter((h) => latest.time - h[0] < KEEP_MS);

await writeFile(join(OUT, "latest.json"), JSON.stringify(latest, null, 1));
await writeFile(join(OUT, "history.json"), JSON.stringify(history));
await collectAnalytics();
await collectLive();
await collectNow();
await collectFeedback();
console.log(`${latest.name} : ${latest.playing} en ligne, ${latest.visits} visites, ${history.length} relevés`);

// ---------- Stats des joueurs et des pubs (API Analytics de Roblox, clé requise) ----------
// Données par jour, mises à jour par Roblox avec du retard : relevé une fois par heure suffit.
async function collectAnalytics() {
	const file = join(OUT, "analytics.json");
	if (!API_KEY) {
		await writeFile(file, JSON.stringify({ time: Date.now(), missingKey: true }));
		return;
	}
	try {
		const old = JSON.parse(await readFile(file, "utf8"));
		if (!old.missingKey && Date.now() - old.time < 55 * 60e3 && !process.env.FORCE_ANALYTICS) return;
	} catch {}

	const day = 86400e3;
	const today = Math.floor(Date.now() / day) * day;
	const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
	const end = iso(Date.now() - (Date.now() % 3600e3));
	const start30 = iso(today - 30 * day);
	const start27 = iso(today - 27 * day);

	const Q = {
		dau: { metric: "DailyActiveUsers", granularity: "OneDay" },
		dauNew: { metric: "DailyActiveUsers", granularity: "OneDay", breakdown: ["IsNewUser"] },
		mau: { metric: "MonthlyActiveUsers", granularity: "OneDay" },
		sessions: { metric: "Visits", granularity: "OneDay" },
		sessionMin: { metric: "AverageSessionLengthMinutes", granularity: "OneDay" },
		playMinPerDau: { metric: "AveragePlayTimeMinutesPerDAU", granularity: "OneDay" },
		playHours: { metric: "TotalPlayTimeHours", granularity: "OneDay" },
		d1: { metric: "ForwardD1Retention", granularity: "OneDay" },
		d7: { metric: "ForwardD7Retention", granularity: "OneDay" },
		peak: { metric: "PeakConcurrentPlayers", granularity: "OneDay", start: start27 },
		platform: { metric: "DailyActiveUsers", granularity: "None", breakdown: ["Platform"] },
		country: { metric: "DailyActiveUsers", granularity: "None", breakdown: ["Country"], limit: 8 },
		sessionBuckets: { metric: "TotalSessionsEndedInBucket", granularity: "None", breakdown: ["SessionTimeBucket"] },
		robux: { metric: "DailyRevenue", granularity: "OneDay" },
		payers: { metric: "PayingUsers", granularity: "OneDay" },
		adImpressions: { metric: "SponsoredAdsImpressions", granularity: "OneDay" },
		adClicks: { metric: "SponsoredAdsClicks", granularity: "OneDay" },
		adSpendUsd: { metric: "SponsoredAdsSpendUsd", granularity: "OneDay" },
		discoverSeen: { metric: "UniqueUsersWithImpressions", granularity: "OneDay" },
		discoverPlayRate: { metric: "ImpressionCVR", granularity: "OneDay" },
	};
	// Totaux depuis le lancement du jeu (15/12/2026).
	const launch = "2026-12-15T00:00:00Z";
	Object.assign(Q, {
		allVisits: { metric: "Visits", granularity: "None", start: launch },
		allPlayHours: { metric: "TotalPlayTimeHours", granularity: "None", start: launch },
		allRobux: { metric: "DailyRevenue", granularity: "None", start: launch },
		allPayers: { metric: "PayingUsers", granularity: "None", start: launch },
		allUnique: { metric: "UniqueUsersWithPlaySessions", granularity: "None", start: launch },
	});
	for (const name of ["Onboarding", "WorldRun", "Rebirth", "Progression"]) {
		Q["funnel" + name] = {
			metric: "FunnelStepTotalCount",
			granularity: "None",
			breakdown: ["FunnelStep"],
			filter: [{ dimension: "FunnelName", values: [name], operation: "In" }],
		};
	}

	const base = `https://apis.roblox.com/analytics-query-api/`;
	const apiHeaders = { "x-api-key": API_KEY, "Content-Type": "application/json", Accept: "application/json" };
	const wait = (ms) => new Promise((r) => setTimeout(r, ms));

	async function run(q) {
		const body = { metric: q.metric, granularity: q.granularity, startTime: q.start || start30, endTime: end };
		if (q.breakdown) body.breakdown = q.breakdown;
		if (q.filter) body.filter = q.filter;
		if (q.limit) body.limit = q.limit;
		let res = await fetch(`${base}v1/universes/${UNIVERSE}/metrics`, { method: "POST", headers: apiHeaders, body: JSON.stringify(body) });
		let json = await res.json().catch(() => ({}));
		if (!res.ok && res.status !== 202) throw new Error(`${res.status} ${json.message || json.error?.message || ""}`.trim());
		for (let i = 0; !json.done && json.path && i < 30; i++) {
			await wait(2000);
			res = await fetch(base + json.path.replace(/^\//, ""), { headers: apiHeaders });
			json = await res.json().catch(() => ({}));
			if (!res.ok && res.status !== 202) throw new Error(`${res.status} ${json.message || ""}`.trim());
		}
		if (json.error) throw new Error(`${json.error.code} ${json.error.message}`);
		if (!json.done) throw new Error("trop long");
		// Une série par valeur de découpage : { label, points: [[jour, valeur, statut]] }
		return (json.response?.values ?? []).map((s) => ({
			label: (s.breakdowns ?? []).map((b) => b.value ?? b.values?.join(",") ?? JSON.stringify(b)).join(" / "),
			points: (s.dataPoints ?? []).map((p) => [Date.parse(p.time) || p.time, p.value ?? null, p.status ?? ""]),
		}));
	}

	const result = { time: Date.now(), from: start30, to: end, metrics: {}, errors: {} };
	const entries = Object.entries(Q);
	for (let i = 0; i < entries.length; i += 4) {
		await Promise.all(
			entries.slice(i, i + 4).map(async ([key, q]) => {
				try {
					result.metrics[key] = await run(q);
				} catch (err) {
					result.errors[key] = String(err.message || err).slice(0, 200);
				}
			}),
		);
	}
	await writeFile(file, JSON.stringify(result));
	console.log(`Analytics : ${Object.keys(result.metrics).length} ok, ${Object.keys(result.errors).length} en erreur`);
}

// ---------- Stats envoyées par le jeu (DataStore « LiveStats », clé requise) ----------
// Le jeu écrit chaque minute dans « <jour UTC>_<1-10> ». On additionne les 10 parts de chaque
// jour. Les jours finis depuis plus d'un jour ne changent plus : gardés tels quels.
async function collectLive() {
	const file = join(OUT, "livestats.json");
	let old = { days: {} };
	try {
		old = JSON.parse(await readFile(file, "utf8"));
	} catch {}
	if (!API_KEY) {
		await writeFile(file, JSON.stringify({ time: Date.now(), missingKey: true, days: old.days || {} }));
		return;
	}
	const FIRST_DAY = "2026-12-21";
	const SHARDS = 10;
	const dayMs = 86400e3;
	const now = Date.now();
	const days = {};
	const errors = {};
	const apiHeaders = { "x-api-key": API_KEY, Accept: "application/json" };
	// Tous les jours depuis le premier envoi (totaux depuis le lancement) ; seuls les deux
	// derniers sont relus, les autres ne changent plus.
	const count = Math.round((Date.parse(new Date(now).toISOString().slice(0, 10)) - Date.parse(FIRST_DAY)) / dayMs);
	for (let i = count; i >= 0; i--) {
		const day = new Date(now - i * dayMs).toISOString().slice(0, 10);
		if (day < FIRST_DAY) continue;
		if (i >= 2 && old.days?.[day]) {
			days[day] = old.days[day];
			continue;
		}
		const total = {};
		let found = false;
		for (let shard = 1; shard <= SHARDS; shard++) {
			const url = `https://apis.roblox.com/cloud/v2/universes/${UNIVERSE}/data-stores/LiveStats/entries/${day}_${shard}`;
			try {
				const res = await fetch(url, { headers: apiHeaders });
				if (res.status === 404) continue;
				const json = await res.json().catch(() => ({}));
				if (!res.ok) throw new Error(`${res.status} ${json.message || ""}`.trim());
				let value = json.value;
				if (typeof value === "string") value = JSON.parse(value);
				if (!value || typeof value !== "object") continue;
				found = true;
				for (const [key, v] of Object.entries(value)) {
					if (typeof v !== "number") continue;
					total[key] = key.startsWith("max:") ? Math.max(total[key] ?? 0, v) : (total[key] ?? 0) + v;
				}
			} catch (err) {
				errors[`${day}_${shard}`] = String(err.message || err).slice(0, 200);
			}
		}
		if (found) days[day] = total;
		else if (old.days?.[day]) days[day] = old.days[day];
	}
	await writeFile(file, JSON.stringify({ time: Date.now(), days, errors }));
	console.log(`Stats du jeu : ${Object.keys(days).length} jour(s), ${Object.keys(errors).length} erreur(s)`);
}

// ---------- Photo de l'instant (MemoryStore « LiveNow », une entrée par serveur) ----------
async function collectNow() {
	const file = join(OUT, "now.json");
	if (!API_KEY) {
		await writeFile(file, JSON.stringify({ time: Date.now(), missingKey: true, servers: [] }));
		return;
	}
	const result = { time: Date.now(), servers: [] };
	try {
		let token = "";
		for (let page = 0; page < 10; page++) {
			const url = `https://apis.roblox.com/cloud/v2/universes/${UNIVERSE}/memory-store/sorted-maps/LiveNow/items?maxPageSize=100${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`;
			const res = await fetch(url, { headers: { "x-api-key": API_KEY, Accept: "application/json" } });
			const json = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(`${res.status} ${json.message || ""}`.trim());
			const items = Object.values(json).find((v) => Array.isArray(v)) || [];
			for (const item of items) {
				let value = item.value;
				if (typeof value === "string") {
					try {
						value = JSON.parse(value);
					} catch {}
				}
				if (!value || typeof value !== "object") continue;
				// Seulement des nombres et des noms courts : rien d'autre ne part sur le site.
				const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => typeof v === "number" && /^[\w .-]{1,40}$/.test(k)));
				result.servers.push({ t: Number(value.t) || 0, players: Number(value.players) || 0, act: clean(value.act), win: clean(value.win) });
			}
			token = json.nextPageToken;
			if (!token) break;
		}
	} catch (err) {
		result.error = String(err.message || err).slice(0, 200);
	}
	await writeFile(file, JSON.stringify(result));
	console.log(`En ce moment : ${result.servers.length} serveur(s)${result.error ? ", erreur " + result.error : ""}`);
}

// ---------- Avis des joueurs (DataStore « Feedback_v1 », clé requise) ----------
// Le site est public : ni pseudo ni identifiant de joueur ne partent dans le fichier. La liste est
// relue à chaque relevé, donc un avis effacé chez Roblox disparaît aussi du site.
async function collectFeedback() {
	const file = join(OUT, "feedback.json");
	let old = { list: [] };
	try {
		old = JSON.parse(await readFile(file, "utf8"));
	} catch {}
	const save = (more, list = old.list ?? []) => writeFile(file, JSON.stringify({ time: Date.now(), ...more, list }));
	if (!API_KEY) return save({ missingKey: true });

	const base = `https://apis.roblox.com/cloud/v2/universes/${UNIVERSE}/data-stores/Feedback_v1/entries`;
	const read = async (url) => {
		const res = await fetch(url, { headers: { "x-api-key": API_KEY, Accept: "application/json" }, signal: AbortSignal.timeout(15e3) });
		const json = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(`${res.status} ${json.message || ""}`.trim());
		return json;
	};
	try {
		const ids = []; // adresses complètes données par Roblox, déjà encodées
		let token = "";
		do {
			const json = await read(`${base}?maxPageSize=100${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`);
			ids.push(...(json.dataStoreEntries ?? []).map((e) => e.path));
			token = json.nextPageToken;
		} while (token);

		// L'adresse d'un avis contient l'identifiant du joueur : on ne garde qu'une empreinte secrète.
		const print = (id) => createHmac("sha256", API_KEY).update(id).digest("hex").slice(0, 16);
		const known = new Map((old.list ?? []).map((f) => [f.id, f]));
		const list = ids.map((id) => known.get(print(id))).filter(Boolean);
		const fresh = ids.filter((id) => !known.has(print(id))).slice(0, 300); // le reste au relevé suivant
		let failed = 0;
		for (let i = 0; i < fresh.length; i += 5) {
			await Promise.all(
				fresh.slice(i, i + 5).map(async (id) => {
					try {
						let value = (await read(`https://apis.roblox.com/cloud/v2/${id}`)).value;
						if (typeof value === "string") value = JSON.parse(value);
						list.push({
							id: print(id),
							t: Math.floor(Number(value.time) / 60) * 60 || 0,
							type: ["Avis", "Bug", "Idee"].includes(value.type) ? value.type : "Avis",
							stars: Number(value.rating) || null,
							world: Number(value.world) || 0,
							version: Number(value.placeVersion) || 0,
							text: hidePersonal(value.text, value.name),
						});
					} catch {
						failed++; // repris au relevé suivant ; pas de détail, le journal est public
					}
				}),
			);
		}
		list.sort((a, b) => b.t - a.t);
		await save({ total: ids.length }, list);
		console.log(`Avis : ${list.length} sur ${ids.length}, ${failed} à relire`);
	} catch (err) {
		await save({ error: String(err.message || err).slice(0, 200) });
		console.log("Avis : lecture ratée");
	}
}

// Cache ce qui peut désigner quelqu'un : son pseudo, les liens, adresses mail, @comptes et numéros de téléphone.
function hidePersonal(text, name) {
	let out = String(text ?? "").slice(0, 300);
	if (name) out = out.replace(new RegExp(String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "[pseudo]");
	return out
		.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[mail]")
		.replace(/(https?:\/\/|www\.)\S+/gi, "[lien]")
		.replace(/\b[\w-]+(\.[\w-]+)*\.(com|net|org|gg|io|me|fr|co|tv|ly|xyz|app|dev)\b(\/\S*)?/gi, "[lien]")
		.replace(/@[\w.]{2,}/g, "[compte]")
		.replace(/\b[\w.]{2,32}#\d{4}\b/g, "[compte]")
		.replace(/(?:\+|\b0)\d(?:[ .()-]{0,2}\d){6,}|\b\d(?:[ .()-]{0,2}\d){8,}/g, "[numéro]");
}
