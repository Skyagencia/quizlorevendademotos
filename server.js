require("dotenv").config();
const express = require("express");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;

// ===== Middlewares =====
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

// ===== Supabase (server-side) =====
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.warn("⚠️ Falta SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY no .env");
}

const supabase = createClient(SUPABASE_URL || "", SUPABASE_SERVICE_ROLE_KEY || "");

// ===== Rotas de páginas =====
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/dashboard", (req, res) => res.sendFile(path.join(__dirname, "dashboard.html")));

// ===== Healthcheck simples =====
app.get("/health", (req, res) => res.json({ ok: true }));

// ===== Salvar lead (Supabase) =====
app.post("/api/lead", async (req, res) => {
  try {
    const { name, email, whatsapp, preference, answers = {}, score = 0 } = req.body || {};

    if (!name || !whatsapp) {
      return res.status(400).json({ success: false, error: "Nome e WhatsApp são obrigatórios." });
    }

    // Campos do quiz (motos)
    const role = answers.role || "";
    const brand_focus = answers.brand_focus || "";
    const sales_volume = answers.sales_volume || "";
    const ops_pain = answers.ops_pain || "";
    const response_time = answers.response_time || "";
    const crm = answers.crm || "";
    const commit = answers.commit || "";

    // Regra de grupo (recomendação): até 10 motos/mês => Starter, resto => Premium
    const sv = String(sales_volume || "").toLowerCase();

// Starter somente se contiver "até 10"
const group_target = sv.includes("até 10") ? "starter" : "premium";

console.log("sales_volume recebido:", sales_volume, "=> group_target:", group_target);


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

// ===== Listar leads (Supabase) =====
app.get("/api/leads", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("leads")
      .select("*")
      .order("created_at", { ascending: false });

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

// ===== Start =====
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
