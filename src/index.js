import { neon } from "@neondatabase/serverless";

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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

    if (!["GET", "POST"].includes(request.method)) {
      return json({ error: "Méthode non autorisée" }, 405);
    }

    if (request.headers.get("Authorization") !== `Bearer ${env.API_TOKEN}`) {
      return json({ error: "Accès refusé" }, 401);
    }

    try {
      const sql = neon(env.DATABASE_URL);

      if (request.method === "GET") {
        const rows = await sql`
          SELECT day_date, code, custom_title, time, updated_at
          FROM planning_days
          ORDER BY day_date
        `;
        return json(rows);
      }

      const body = await request.json();

      if (
        typeof body.day_date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(body.day_date) ||
        typeof body.code !== "string" ||
            (body.custom_title !== undefined && typeof body.custom_title !== "string") ||
            (body.time !== undefined && typeof body.time !== "string")
      ) {
        return json({ error: "Données invalides" }, 400);
      }

      const rows = await sql`
        INSERT INTO planning_days (day_date, code, custom_title, time)
        VALUES (${body.day_date}, ${body.code}, ${body.custom_title || ""}, ${body.time || ""})
        ON CONFLICT (day_date)
        DO UPDATE SET
          code = EXCLUDED.code,
          custom_title = EXCLUDED.custom_title,
          time = EXCLUDED.time,
          updated_at = NOW()
        RETURNING day_date, code, custom_title, time, updated_at
      `;

      return json(rows[0]);
    } catch (error) {
      return json({ error: "Erreur serveur" }, 500);
    }
  }
};
