import { neon } from "@neondatabase/serverless";

export default {
  async fetch(request, env) {
    const allowedOrigin = "https://flight7218.github.io";
    const requestOrigin = request.headers.get("Origin") || "";
    const cors = {
      ...(requestOrigin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
      "Vary": "Origin",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };
    const json = (data, status = 200) => new Response(JSON.stringify(data), {
      status, headers: { ...cors, "Content-Type": "application/json" }
    });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (!["GET", "POST", "DELETE"].includes(request.method)) return json({ error: "Méthode non autorisée" }, 405);

    const bearer = request.headers.get("Authorization") || "";
    const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
    let ownerId = null;
    if (token && env.API_TOKEN && token === env.API_TOKEN) ownerId = "principal";
    else if (token && env.COLLEAGUE_API_TOKEN && token === env.COLLEAGUE_API_TOKEN) ownerId = "collegue";
    if (!ownerId) return json({ error: "Accès refusé" }, 401);
    if (!env.DATABASE_URL) return json({ error: "Configuration serveur incomplète" }, 500);

    try {
      const sql = neon(env.DATABASE_URL);
      const path = new URL(request.url).pathname.replace(/\/$/, "");
      if (path.endsWith("/periods")) {
        if (request.method === "GET") {
          const rows = await sql`
            SELECT period_id AS id, period_type AS type, name,
                   start_date::text AS start, end_date::text AS "end", updated_at
            FROM planning_periods_by_user
            WHERE owner_id = ${ownerId}
            ORDER BY start_date, name
          `;
          return json(rows);
        }
        const body = await request.json();
        if (typeof body.id !== "string" || body.id.length < 1 || body.id.length > 100) {
          return json({ error: "Identifiant de période invalide" }, 400);
        }
        if (request.method === "DELETE") {
          await sql`DELETE FROM planning_periods_by_user WHERE owner_id = ${ownerId} AND period_id = ${body.id}`;
          return json({ success: true, id: body.id });
        }
        const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && (() => {
          const [year, month, day] = value.split("-").map(Number);
          const parsed = new Date(Date.UTC(year, month - 1, day));
          return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
        })();
        if (!["astreinte", "divers1", "divers2"].includes(body.type) ||
            typeof body.name !== "string" || body.name.length > 60 ||
            !validDate(body.start) || !validDate(body.end) || body.end < body.start) {
          return json({ error: "Données de période invalides" }, 400);
        }
        const rows = await sql`
          INSERT INTO planning_periods_by_user
            (owner_id, period_id, period_type, name, start_date, end_date)
          VALUES (${ownerId}, ${body.id}, ${body.type}, ${body.name}, ${body.start}, ${body.end})
          ON CONFLICT (owner_id, period_id)
          DO UPDATE SET period_type = EXCLUDED.period_type, name = EXCLUDED.name,
                        start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date,
                        updated_at = NOW()
          RETURNING period_id AS id, period_type AS type, name,
                    start_date::text AS start, end_date::text AS "end", updated_at
        `;
        return json(rows[0]);
      }

      if (request.method === "GET") {
        const rows = await sql`
          SELECT day_date, code, custom_title, time, appointments, updated_at
          FROM planning_days_by_user
          WHERE owner_id = ${ownerId}
          ORDER BY day_date
        `;
        return json(rows);
      }
      const body = await request.json();
      const validDate = typeof body.day_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day_date) && (() => {
        const [year, month, day] = body.day_date.split("-").map(Number);
        const parsed = new Date(Date.UTC(year, month - 1, day));
        return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
      })();
      const validAppointments = body.appointments === undefined || (
        Array.isArray(body.appointments) && body.appointments.length <= 6 &&
        body.appointments.every(a => a && typeof a.title === "string" && a.title.trim().length > 0 &&
          a.title.length <= 80 && typeof (a.time || "") === "string" &&
          /^$|^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(a.time || ""))
      );
      const validPost = request.method !== "POST" || (
        typeof body.code === "string" && body.code.length <= 40 &&
        (body.custom_title === undefined || (typeof body.custom_title === "string" && body.custom_title.length <= 160)) &&
        (body.time === undefined || (typeof body.time === "string" && /^$|^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(body.time))) &&
        validAppointments
      );
      if (!validDate || !validPost) return json({ error: "Données invalides" }, 400);
      if (request.method === "DELETE") {
        await sql`DELETE FROM planning_days_by_user WHERE owner_id = ${ownerId} AND day_date = ${body.day_date}`;
        return json({ success: true, day_date: body.day_date });
      }
      const rows = await sql`
        INSERT INTO planning_days_by_user (owner_id, day_date, code, custom_title, time, appointments)
        VALUES (${ownerId}, ${body.day_date}, ${body.code}, ${body.custom_title || ""}, ${body.time || ""}, ${JSON.stringify(body.appointments || [])}::jsonb)
        ON CONFLICT (owner_id, day_date)
        DO UPDATE SET code = EXCLUDED.code, custom_title = EXCLUDED.custom_title,
                      time = EXCLUDED.time, appointments = EXCLUDED.appointments, updated_at = NOW()
        RETURNING day_date, code, custom_title, time, appointments, updated_at
      `;
      return json(rows[0]);
    } catch (error) {
      return json({ error: "Erreur serveur" }, 500);
    }
  }
};
