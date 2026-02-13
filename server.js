require("dotenv").config();
const express = require("express");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");
const ExcelJS = require("exceljs");


const app = express();
const PORT = process.env.PORT || 3000;

// ===== Middlewares =====
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

// ===== Supabase =====
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.warn("⚠️ Falta SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY nas variáveis de ambiente");
}

const supabase = createClient(SUPABASE_URL || "", SUPABASE_SERVICE_ROLE_KEY || "");

// ===== Helpers =====
function toCsvValue(v) {
  const s = (v ?? "").toString();
  // Escape de aspas e quebra de linha; padrão CSV com aspas
  const escaped = s.replace(/"/g, '""').replace(/\r?\n/g, " ");
  return `"${escaped}"`;
}

function parseFromTo(from, to) {
  // from/to chegam como yyyy-mm-dd
  // Vamos usar intervalo UTC: [from 00:00Z, to+1 00:00Z)
  let fromISO = null;
  let toISOExclusive = null;

  if (from) {
    const d = new Date(`${from}T00:00:00.000Z`);
    if (!isNaN(d.getTime())) fromISO = d.toISOString();
  }
  if (to) {
    const d = new Date(`${to}T00:00:00.000Z`);
    if (!isNaN(d.getTime())) {
      d.setUTCDate(d.getUTCDate() + 1); // dia seguinte
      toISOExclusive = d.toISOString();
    }
  }

  return { fromISO, toISOExclusive };
}

function applyFilters(qb, { group, q, from, to }) {
  if (group && (group === "starter" || group === "premium")) {
    qb = qb.eq("group_target", group);
  }

  const { fromISO, toISOExclusive } = parseFromTo(from, to);
  if (fromISO) qb = qb.gte("created_at", fromISO);
  if (toISOExclusive) qb = qb.lt("created_at", toISOExclusive);

  if (q && q.trim()) {
    const term = q.trim().replace(/[%]/g, ""); // evita quebrar o ilike
    // Busca simples em alguns campos principais
    qb = qb.or(
      `name.ilike.%${term}%,email.ilike.%${term}%,whatsapp.ilike.%${term}%,brand_focus.ilike.%${term}%,sales_volume.ilike.%${term}%,role.ilike.%${term}%`
    );
  }

  return qb;
}

// ===== Pages =====
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/dashboard", (req, res) => res.sendFile(path.join(__dirname, "dashboard.html")));
app.get("/health", (req, res) => res.json({ ok: true }));

// ===== Salvar lead =====
app.post("/api/lead", async (req, res) => {
  try {
    const { name, email, whatsapp, preference, answers = {}, score = 0 } = req.body || {};

    if (!name || !whatsapp) {
      return res.status(400).json({ success: false, error: "Nome e WhatsApp são obrigatórios." });
    }

    const role = answers.role || "";
    const brand_focus = answers.brand_focus || "";
    const sales_volume = answers.sales_volume || "";
    const ops_pain = answers.ops_pain || "";
    const response_time = answers.response_time || "";
    const crm = answers.crm || "";
    const commit = answers.commit || "";

    // Regra robusta: Starter se contiver "até 10"
    const sv = String(sales_volume || "").toLowerCase();
    const group_target = sv.includes("até 10") ? "starter" : "premium";

    const payload = {
      name,
      email: email || null,
      whatsapp,
      role,
      brand_focus,
      sales_volume,
      ops_pain,
      response_time,
      crm,
      commit,
      preference: preference || null,
      score: Number(score) || 0,
      answers,
      group_target
    };

    const { data, error } = await supabase
      .from("leads")
      .insert([payload])
      .select("*")
      .single();

    if (error) {
      console.error("❌ Supabase insert error:", error);
      return res.status(500).json({ success: false, error: "Erro ao salvar lead no Supabase." });
    }

    const redirect_url =
      group_target === "premium" ? process.env.GROUP_PREMIUM_URL : process.env.GROUP_STARTER_URL;

    return res.json({
      success: true,
      lead_id: data.id,
      group_target,
      redirect_url
    });
  } catch (err) {
    console.error("❌ /api/lead error:", err);
    return res.status(500).json({ success: false, error: "Erro interno." });
  }
});

// ===== Listar leads (com filtros) =====
app.get("/api/leads", async (req, res) => {
  try {
    const { group, q, from, to } = req.query;

    let qb = supabase.from("leads").select("*").order("created_at", { ascending: false });
    qb = applyFilters(qb, { group, q, from, to });

    const { data, error } = await qb;

    if (error) {
      console.error("❌ Supabase select error:", error);
      return res.status(500).json({ error: "Erro ao buscar leads no Supabase." });
    }

    return res.json(data || []);
  } catch (err) {
    console.error("❌ /api/leads error:", err);
    return res.status(500).json({ error: "Erro interno." });
  }
});

// ===== Export CSV (abre no Excel) =====
app.get("/api/leads/export.xlsx", async (req, res) => {
  try {
    const { group, q, from, to } = req.query;

    let qb = supabase.from("leads").select("*").order("created_at", { ascending: false });
    qb = applyFilters(qb, { group, q, from, to });

    const { data, error } = await qb;

    if (error) {
      console.error("❌ Supabase export select error:", error);
      return res.status(500).send("Erro ao exportar.");
    }

    const rows = data || [];

    const wb = new ExcelJS.Workbook();
    wb.creator = "Quiz Loja de Motos";
    wb.created = new Date();

    const ws = wb.addWorksheet("Leads", {
      views: [{ state: "frozen", ySplit: 1 }] // congela cabeçalho
    });

    // Colunas (bonitas e organizadas)
    ws.columns = [
      { header: "Data", key: "created_at", width: 20 },
      { header: "Nome", key: "name", width: 28 },
      { header: "Email", key: "email", width: 30 },
      { header: "WhatsApp", key: "whatsapp", width: 16 },
      { header: "Cargo", key: "role", width: 16 },
      { header: "Marca", key: "brand_focus", width: 14 },
      { header: "Volume", key: "sales_volume", width: 18 },
      { header: "Dor principal", key: "ops_pain", width: 34 },
      { header: "Tempo resposta", key: "response_time", width: 16 },
      { header: "Organização", key: "crm", width: 16 },
      { header: "Compromisso", key: "commit", width: 14 },
      { header: "Preferência", key: "preference", width: 22 },
      { header: "Grupo", key: "group_target", width: 10 },
      { header: "Score", key: "score", width: 8 }
    ];

    // Estilo do cabeçalho
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true };
    headerRow.alignment = { vertical: "middle", horizontal: "left" };
    headerRow.height = 18;

    // Linhas
    for (const r of rows) {
      const dt = r.created_at ? new Date(r.created_at) : null;

      ws.addRow({
        created_at: dt && !isNaN(dt.getTime()) ? dt : "",
        name: r.name || "",
        email: r.email || "",
        whatsapp: r.whatsapp || "",
        role: r.role || "",
        brand_focus: r.brand_focus || "",
        sales_volume: r.sales_volume || "",
        ops_pain: r.ops_pain || "",
        response_time: r.response_time || "",
        crm: r.crm || "",
        commit: r.commit || "",
        preference: r.preference || "",
        group_target: r.group_target || "",
        score: typeof r.score === "number" ? r.score : Number(r.score) || 0
      });
    }

    // Formatação da coluna de Data (Excel)
    ws.getColumn("created_at").numFmt = "dd/mm/yyyy hh:mm";

    // Pequenos ajustes gerais
    ws.eachRow((row, rowNumber) => {
      row.alignment = { vertical: "top", wrapText: true };
      if (rowNumber > 1) row.height = 18;
    });

    // Nome do arquivo
    const fileName = `leads_quiz_${new Date().toISOString().slice(0, 10)}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("❌ export.xlsx error:", err);
    return res.status(500).send("Erro interno.");
  }
});


// ===== Start =====
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
