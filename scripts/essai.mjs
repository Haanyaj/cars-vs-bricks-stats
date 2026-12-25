// Essai : la clé lit-elle les avis ? N'écrit que des nombres (journal public).
const base = "https://apis.roblox.com/cloud/v2/universes/10788357580/data-stores/Feedback_v1/entries";
const headers = { "x-api-key": process.env.ROBLOX_API_KEY };
const ids = []; let token = "";
do {
	const r = await fetch(`${base}?maxPageSize=100${token ? "&pageToken=" + encodeURIComponent(token) : ""}`, { headers });
	const j = await r.json().catch(() => ({}));
	console.log("liste", r.status, r.ok ? (j.dataStoreEntries ?? []).length : String(j.message).slice(0, 150));
	if (!r.ok) break;
	ids.push(...(j.dataStoreEntries ?? []).map((e) => e.id));
	token = j.nextPageToken;
} while (token);
const count = {}, status = {};
for (const id of ids) {
	const r = await fetch(`${base}/${encodeURIComponent(id)}`, { headers });
	status[r.status] = (status[r.status] ?? 0) + 1;
	const v = r.ok ? (await r.json()).value : null;
	const k = v ? `${v.type} ${v.rating ?? ""}` : "illisible";
	count[k] = (count[k] ?? 0) + 1;
}
console.log("total", ids.length, "lecture", status, "types", count);
