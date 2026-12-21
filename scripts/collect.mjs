// Relevé des stats Roblox, lancé par la GitHub Action toutes les 10 min.
// Usage : node scripts/collect.mjs <dossier-de-sortie>
// Écrit latest.json et history.json dans le dossier.
// Clé optionnelle : ROBLOX_API_KEY (secret chiffré GitHub), jamais écrite dans un fichier.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const UNIVERSE = process.env.UNIVERSE_ID || "10788357580";
const OUT = process.argv[2] || "data";
const KEEP_MS = 30 * 24 * 3600e3;

const headers = { "User-Agent": "cars-vs-bricks-stats", Accept: "application/json" };
if (process.env.ROBLOX_API_KEY) headers["x-api-key"] = process.env.ROBLOX_API_KEY;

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
console.log(`${latest.name} : ${latest.playing} en ligne, ${latest.visits} visites, ${history.length} relevés`);
