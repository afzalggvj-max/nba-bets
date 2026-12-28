const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 ώρες cache ανά ομάδα
const cache = new Map();

exports.handler = async (event) => {
  const teamId = (event.queryStringParameters?.teamId || "").trim();

  if (!/^\d+$/.test(teamId)) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: "Invalid teamId" }),
    };
  }

  const cached = cache.get(teamId);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
      body: JSON.stringify(cached.data),
    };
  }

  try {
    const url = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${teamId}/roster`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
    });

    if (!res.ok) {
      return {
        statusCode: res.statusCode,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ error: `ESPN returned ${res.statusCode}` }),
      };
    }

    const json = await res.json();
    const athletes = Array.isArray(json.athletes) ? json.athletes : [];

    const players = athletes
      .map((p) => ({
        id: String(p.id ?? ""),
        name: p.fullName || p.displayName || "",
        jersey: p.jersey || "",
        position: p.position?.abbreviation || "",
      }))
      .filter((p) => p.id && p.name);

    const payload = {
      teamId,
      updatedAt: new Date().toISOString(),
      players,
    };

    cache.set(teamId, { ts: Date.now(), data: payload });

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
      body: JSON.stringify(payload),
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: "Failed to fetch ESPN roster" }),
    };
  }
};