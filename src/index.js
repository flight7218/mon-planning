import { neon } from "@neondatabase/serverless";

export default {
  async fetch(request, env) {
    // The published application is hosted on this GitHub Pages origin.
    // Do not grant browser access to arbitrary websites.
    const allowedOrigin = "https://flight7218.github.io";
    const requestOrigin = request.headers.get("Origin") || "";
    const cors = {
      ...(requestOrigin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
      "Vary": "Origin",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };

    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...cors, "Content-Type": "application/json" }
      });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (!["GET", "POST", "DELETE"].includes(request.method)) {
      return json({ error: "Méthode non autorisée" }, 405);
    }

    // Each secret maps to one isolated data partition. Keep the existing
    // API_TOKEN as the owner's credential; never send either secret to a client.
    const bearer = request.headers.get("Authorization") || "";
    const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
    let ownerId = null;

    if (token && env.API_TOKEN && token === env.API_TOKEN) {
      ownerId = "principal";
    } else if (
      token &&
      env.COLLEAGUE_API_TOKEN &&
      token === env.COLLEAGUE_API_TOKEN
    ) {
      ownerId = "collegue";
    }

    if (!ownerId) {
      return json({ error: "Accès refusé" }, 401);
    }

    if (!env.DATABASE_URL) {
      return json({ error: "Configuration serveur incomplète" }, 500);
    }

    try {
      const sql = neon(env.DATABASE_URL);

      if (request.method === "GET") {
        const rows = await sql`
          SELECT day_date, code, custom_title, time, updated_at
          FROM planning_days_by_user
          WHERE owner_id = ${ownerId}
          ORDER BY day_date
        `;
        return json(rows);
      }

      const body = await request.json();
      if (
        typeof body.day_date !== "string" ||
        !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(body.day_date) ||
        (() => {
          const [year, month, day] = body.day_date.split("-").map(Number);
          const parsed = new Date(Date.UTC(year, month - 1, day));
          return parsed.getUTCFullYear() !== year ||
            parsed.getUTCMonth() !== month - 1 ||
            parsed.getUTCDate() !== day;
        })() ||
        (request.method === "POST" && (
          typeof body.code !== "string" ||
          body.code.length > 40 ||
          (body.custom_title !== undefined &&
            (typeof body.custom_title !== "string" || body.custom_title.length > 160)) ||
          (body.time !== undefined &&
            (typeof body.time !== "string" || !/^$|^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(body.time)))
        ))
      ) {
        return json({ error: "Données invalides" }, 400);
      }

      if (request.method === "DELETE") {
        await sql`
          DELETE FROM planning_days_by_user
          WHERE owner_id = ${ownerId} AND day_date = ${body.day_date}
        `;
        return json({ success: true, day_date: body.day_date });
      }

      const rows = await sql`
        INSERT INTO planning_days_by_user
          (owner_id, day_date, code, custom_title, time)
        VALUES
          (${ownerId}, ${body.day_date}, ${body.code}, ${body.custom_title || ""}, ${body.time || ""})
        ON CONFLICT (owner_id, day_date)
        DO UPDATE SET
          code = EXCLUDED.code,
          custom_title = EXCLUDED.custom_title,
          time = EXCLUDED.time,
          updated_at = NOW()
        RETURNING day_date, code, custom_title, time, updated_at
      `;

      return json(rows[0]);
    } catch (error) {
      // Do not return database details or credentials to clients.
      return json({ error: "Erreur serveur" }, 500);
    }
  }
};
