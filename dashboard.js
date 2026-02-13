const qEl = document.getElementById("q");
const filterEl = document.getElementById("filterGroup");
const refreshBtn = document.getElementById("refreshBtn");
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

function render() {
  const q = safe(qEl.value).trim().toLowerCase();
  const filter = filterEl.value;

  let list = allLeads.slice();

  if (filter !== "all") {
    list = list.filter((l) => (l.group_target || "").toLowerCase() === filter);
  }

  if (q) {
    list = list.filter((l) => {
      const hay = [
        l.name,
        l.whatsapp,
        l.niche,
        l.revenue_band,
        l.group_target,
        l.email
      ].map(safe).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  countTag.textContent = `${list.length} leads`;

  if (!list.length) {
    rowsEl.innerHTML = `<tr><td colspan="8" class="empty">Nenhum lead encontrado.</td></tr>`;
    return;
  }

  rowsEl.innerHTML = list
    .slice()
    .reverse() // mais recentes em cima
    .map((l) => {
      return `
        <tr>
          <td>${fmtDate(l.created_at)}</td>
          <td>${safe(l.name)}</td>
          <td>${safe(l.email)}</td>
          <td class="mono">${safe(l.whatsapp)}</td>
          <td>${safe(l.niche)}</td>
          <td>${safe(l.revenue_band)}</td>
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
    const res = await fetch("/api/leads");
    const data = await res.json();
    allLeads = Array.isArray(data) ? data : [];
    render();
  } catch (e) {
    console.error(e);
    rowsEl.innerHTML = `<tr><td colspan="8" class="empty">Erro ao carregar leads. Veja o console.</td></tr>`;
  }
}

qEl.addEventListener("input", render);
filterEl.addEventListener("change", render);
refreshBtn.addEventListener("click", load);

load();
