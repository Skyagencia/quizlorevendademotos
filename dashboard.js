const qEl = document.getElementById("q");
const filterEl = document.getElementById("filterGroup");
const fromEl = document.getElementById("fromDate");
const toEl = document.getElementById("toDate");
const refreshBtn = document.getElementById("refreshBtn");
const exportBtn = document.getElementById("exportBtn");

const rowsEl = document.getElementById("rows");
const countTag = document.getElementById("countTag");

let allLeads = [];

function fmtDate(d) {
  try {
    const dt = new Date(d);
    return dt.toLocaleString("pt-BR");
  } catch {
    return String(d || "");
  }
}

function safe(v) {
  return (v ?? "").toString();
}

function tagGroup(group) {
  const g = (group || "").toLowerCase();
  const cls = g === "premium" ? "premium" : "starter";
  const label = g === "premium" ? "Premium" : "Starter";
  return `<span class="tag ${cls}">${label}</span>`;
}

function buildQueryParams() {
  const params = new URLSearchParams();

  const group = filterEl.value;
  const q = safe(qEl.value).trim();

  const from = safe(fromEl.value).trim(); // yyyy-mm-dd
  const to = safe(toEl.value).trim();     // yyyy-mm-dd

  if (group && group !== "all") params.set("group", group);
  if (q) params.set("q", q);
  if (from) params.set("from", from);
  if (to) params.set("to", to);

  return params;
}

function clientFilter(list) {
  // Mesmo com filtro server-side, deixo client-side pra busca ficar instantânea
  const q = safe(qEl.value).trim().toLowerCase();
  const group = filterEl.value;

  let out = list.slice();

  if (group !== "all") {
    out = out.filter((l) => (l.group_target || "").toLowerCase() === group);
  }

  if (q) {
    out = out.filter((l) => {
      const hay = [
        l.name,
        l.email,
        l.whatsapp,
        l.brand_focus,
        l.sales_volume,
        l.role,
        l.ops_pain,
        l.response_time,
        l.crm,
        l.commit
      ].map(safe).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  return out;
}

function render() {
  const list = clientFilter(allLeads);
  countTag.textContent = `${list.length} leads`;

  if (!list.length) {
    rowsEl.innerHTML = `<tr><td colspan="8" class="empty">Nenhum lead encontrado.</td></tr>`;
    return;
  }

  rowsEl.innerHTML = list
    .slice()
    .map((l) => {
      return `
        <tr>
          <td>${fmtDate(l.created_at)}</td>
          <td>${safe(l.name)}</td>
          <td>${safe(l.email)}</td>
          <td class="mono">${safe(l.whatsapp)}</td>
          <td>${safe(l.brand_focus)}</td>
          <td>${safe(l.sales_volume)}</td>
          <td>${tagGroup(l.group_target)}</td>
          <td class="mono">${safe(l.score)}</td>
        </tr>
      `;
    })
    .join("");
}

async function load() {
  rowsEl.innerHTML = `<tr><td colspan="8" class="empty">Carregando…</td></tr>`;
  try {
    const params = buildQueryParams();

    // ✅ aqui é a API JSON correta (não é export)
    const url = `/api/leads${params.toString() ? `?${params.toString()}` : ""}`;

    const res = await fetch(url);

    if (!res.ok) {
      throw new Error("Erro na resposta da API: " + res.status);
    }

    const data = await res.json();

    allLeads = Array.isArray(data) ? data : [];
    render();
  } catch (e) {
    console.error(e);
    rowsEl.innerHTML = `<tr><td colspan="8" class="empty">Erro ao carregar leads. Veja o console.</td></tr>`;
  }
}


// Busca e filtros (instantâneo)
qEl.addEventListener("input", render);
filterEl.addEventListener("change", () => load());
fromEl.addEventListener("change", () => load());
toEl.addEventListener("change", () => load());

refreshBtn.addEventListener("click", load);

// Exportar (CSV que abre no Excel)
exportBtn.addEventListener("click", () => {
  const params = buildQueryParams();
  const url = `/api/leads/export.xlsx${params.toString() ? `?${params.toString()}` : ""}`;
  window.open(url, "_blank");
});

load();
