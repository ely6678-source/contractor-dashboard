// Cloudflare Pages Catch-All API Function: /functions/api/[[route]].js
// Requires D1 binding named `DB` and Environment Secret named `ADMIN_SECRET`

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

function checkAdmin(request, env) {
  const provided = request.headers.get("X-Admin-Secret") || "";
  const expected = env.ADMIN_SECRET || "";
  if (!expected) {
    return { ok: false, status: 500, error: "ADMIN_SECRET is not configured in Cloudflare Pages environment variables." };
  }
  if (!provided || provided !== expected) {
    return { ok: false, status: 401, error: "Invalid administrator password." };
  }
  return { ok: true };
}

async function runBatchStatements(db, statements, chunkSize = 80) {
  for (let i = 0; i < statements.length; i += chunkSize) {
    const chunk = statements.slice(i, i + chunkSize);
    await db.batch(chunk);
  }
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const routeParts = params.route || [];
  const route = Array.isArray(routeParts) ? routeParts.join("/") : String(routeParts);
  const method = request.method.toUpperCase();

  if (!env.DB) {
    return jsonResponse({ error: "D1 database binding 'DB' is missing." }, 500);
  }

  try {
    // 1. Verify Admin Password
    if (route === "auth" && method === "POST") {
      const auth = checkAdmin(request, env);
      if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
      return jsonResponse({ ok: true });
    }

    // 2. Public Dashboard Data Read
    if (route === "dashboard" && method === "GET") {
      const [rosterRes, historyRes, keyMetaRes] = await Promise.all([
        env.DB.prepare(
          `SELECT id, company_name, last_name, first_name, concat_key, dc, ssa_or_other,
                  affiliation, contract_number, raw_contract_number, pricing_structure,
                  fy25_data, fy25_spend, fy26_data, fy26_spend, fy27_data, fy27_spend,
                  description, helper, report_date
           FROM active_roster
           ORDER BY dc ASC, company_name ASC, last_name ASC, first_name ASC`
        ).all(),
        env.DB.prepare(
          `SELECT * FROM weekly_history ORDER BY id DESC LIMIT 26`
        ).all(),
        env.DB.prepare(
          `SELECT COUNT(*) AS count, MAX(updated_at) AS updated_at FROM contract_key`
        ).first()
      ]);

      return jsonResponse({
        roster: rosterRes.results || [],
        history: historyRes.results || [],
        keyMeta: keyMetaRes || { count: 0, updated_at: null }
      });
    }

    // 3. Get Contract Key (for client-side preview & enrichment before publishing)
    if (route === "key" && method === "GET") {
      const keysRes = await env.DB.prepare(
        `SELECT contract_number, raw_contract_number, chief, short_description, vendor,
                fy25_obligation, fy26_obligation, fy27_obligation, updated_at
         FROM contract_key`
      ).all();
      return jsonResponse({ keys: keysRes.results || [] });
    }

    // 4. Upload / Replace Oracle Contract Key (Admin)
    if (route === "key" && method === "POST") {
      const auth = checkAdmin(request, env);
      if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

      const body = await request.json();
      const records = Array.isArray(body.records) ? body.records : [];
      if (records.length === 0) {
        return jsonResponse({ error: "No valid contract key records provided." }, 400);
      }

      const nowIso = new Date().toISOString();
      await env.DB.prepare("DELETE FROM contract_key").run();

      const insertStmt = env.DB.prepare(
        `INSERT OR REPLACE INTO contract_key
         (contract_number, raw_contract_number, chief, short_description, vendor,
          fy25_obligation, fy26_obligation, fy27_obligation, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      const stmts = records.map((r) =>
        insertStmt.bind(
          String(r.contract_number || "").trim(),
          String(r.raw_contract_number || r.contract_number || "").trim(),
          String(r.chief || "").trim(),
          String(r.short_description || "").trim(),
          String(r.vendor || "").trim(),
          Number(r.fy25_obligation || 0),
          Number(r.fy26_obligation || 0),
          Number(r.fy27_obligation || 0),
          nowIso
        )
      );

      await runBatchStatements(env.DB, stmts, 80);
      return jsonResponse({ ok: true, count: records.length, updated_at: nowIso });
    }

    // 5. Publish Weekly Update (Replaces active_roster, appends weekly_history & roster_churn)
    if (route === "publish" && method === "POST") {
      const auth = checkAdmin(request, env);
      if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

      const body = await request.json();
      const roster = Array.isArray(body.roster) ? body.roster : [];
      const churn = Array.isArray(body.churn) ? body.churn : [];
      const metrics = body.metrics || {};
      const reportDate = String(body.reportDate || new Date().toISOString().slice(0, 10));
      const sourceFilename = String(body.sourceFilename || "weekly_upload.xlsx");
      const isSeed = Boolean(body.isSeed);
      const publishedAt = new Date().toISOString();

      if (roster.length === 0) {
        return jsonResponse({ error: "Cannot publish an empty roster." }, 400);
      }

      // Compute prior baseline for delta calculation
      const prevHist = await env.DB.prepare(
        `SELECT total_contractors, ssa_funded_count FROM weekly_history ORDER BY id DESC LIMIT 1`
      ).first();

      const totalContractors = roster.length;
      const ssaFundedCount = roster.filter((r) => r.ssa_or_other === "SSA").length;
      const ssaDelta = isSeed
        ? Number(body.initialSsaDelta || 0)
        : prevHist
        ? ssaFundedCount - Number(prevHist.ssa_funded_count || 0)
        : 0;
      const totalDelta = isSeed
        ? 0
        : prevHist
        ? totalContractors - Number(prevHist.total_contractors || 0)
        : 0;

      const fy25Total = roster.reduce((acc, r) => acc + (Number(r.helper) === 1 ? Number(r.fy25_spend || 0) : 0), 0);
      const fy26Total = roster.reduce((acc, r) => acc + (Number(r.helper) === 1 ? Number(r.fy26_spend || 0) : 0), 0);
      const fy27Total = roster.reduce((acc, r) => acc + (Number(r.helper) === 1 ? Number(r.fy27_spend || 0) : 0), 0);
      const reviewCount = roster.filter((r) => r.dc === "REVIEW" || r.ssa_or_other === "REVIEW").length;

      // Replace active_roster
      await env.DB.prepare("DELETE FROM active_roster").run();

      const rosterInsert = env.DB.prepare(
        `INSERT INTO active_roster
         (company_name, last_name, first_name, concat_key, dc, ssa_or_other,
          affiliation, contract_number, raw_contract_number, pricing_structure,
          fy25_data, fy25_spend, fy26_data, fy26_spend, fy27_data, fy27_spend,
          description, helper, report_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      const rosterStmts = roster.map((r) =>
        rosterInsert.bind(
          r.company_name || "",
          r.last_name || "",
          r.first_name || "",
          r.concat_key || "",
          r.dc || "",
          r.ssa_or_other || "",
          r.affiliation || "",
          r.contract_number || "",
          r.raw_contract_number || r.contract_number || "",
          r.pricing_structure || "",
          Number(r.fy25_data || 0),
          Number(r.fy25_spend || 0),
          Number(r.fy26_data || 0),
          Number(r.fy26_spend || 0),
          Number(r.fy27_data || 0),
          Number(r.fy27_spend || 0),
          r.description || "",
          r.helper ? 1 : 0,
          reportDate
        )
      );
      await runBatchStatements(env.DB, rosterStmts, 80);

      // Insert weekly_history snapshot
      await env.DB.prepare(
        `INSERT INTO weekly_history
         (report_date, published_at, source_filename, total_contractors, ssa_funded_count,
          ssa_delta, total_delta, fy25_total, fy26_total, fy27_total,
          exact_matches, contract_updates, added_count, removed_count, review_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          reportDate,
          publishedAt,
          sourceFilename,
          totalContractors,
          ssaFundedCount,
          ssaDelta,
          totalDelta,
          fy25Total,
          fy26Total,
          fy27Total,
          Number(metrics.exactMatches || 0),
          Number(metrics.contractUpdates || 0),
          Number(metrics.addedCount || 0),
          Number(metrics.removedCount || 0),
          reviewCount
        )
        .run();

      // Insert churn log records
      if (churn.length > 0) {
        const churnInsert = env.DB.prepare(
          `INSERT INTO roster_churn
           (report_date, published_at, action_type, company_name, last_name, first_name,
            dc, affiliation, contract_number, previous_contract)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        const churnStmts = churn.map((c) =>
          churnInsert.bind(
            reportDate,
            publishedAt,
            c.action_type || "ADDED",
            c.company_name || "",
            c.last_name || "",
            c.first_name || "",
            c.dc || "",
            c.affiliation || "",
            c.contract_number || "",
            c.previous_contract || ""
          )
        );
        await runBatchStatements(env.DB, churnStmts, 80);
      }

      return jsonResponse({
        ok: true,
        totalContractors,
        ssaFundedCount,
        ssaDelta,
        totalDelta,
        fy25Total,
        fy26Total,
        fy27Total,
        reviewCount
      });
    }

    // 6. Get Audit & Churn Log (Admin)
    if (route === "churn" && method === "GET") {
      const auth = checkAdmin(request, env);
      if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

      const url = new URL(request.url);
      const reportDate = url.searchParams.get("report_date");
      let res;
      if (reportDate) {
        res = await env.DB.prepare(
          `SELECT * FROM roster_churn WHERE report_date = ? ORDER BY action_type ASC, last_name ASC`
        )
          .bind(reportDate)
          .all();
      } else {
        res = await env.DB.prepare(
          `SELECT * FROM roster_churn ORDER BY id DESC LIMIT 500`
        ).all();
      }
      return jsonResponse({ churn: res.results || [] });
    }

    return jsonResponse({ error: `Unknown API route: /api/${route}` }, 404);
  } catch (err) {
    return jsonResponse({ error: err.message || "Internal server error" }, 500);
  }
}
