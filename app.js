// ===== Helpers =====
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function safeFbqTrack(eventName, params = {}) {
  try {
    if (typeof window.fbq === "function") window.fbq("track", eventName, params);
  } catch (e) {}
}

// ===== State =====
const state = {
  step: 0,
  answers: {},
  score: 0
};

// ===== Elements =====
const steps = $$(".step");
const startBtn = $("#startBtn");
const finishBtn = $("#finishBtn");

// ===== Step Control =====
function setStep(n) {
  state.step = n;
  steps.forEach((s) => s.classList.remove("active"));
  const current = steps.find((s) => Number(s.dataset.step) === n);
  if (current) current.classList.add("active");
}

// ===== Required map (ATUALIZADO) =====
function requiredNameForStep(stepNum) {
  const map = {
    1: "role",
    2: "brand_focus",
    3: "sales_volume",
    4: "ops_pain",
    5: "response_time",
    6: "crm",
    7: "commit"
  };
  return map[stepNum] || null;
}

function hasAnswerForStep(stepNum) {
  const key = requiredNameForStep(stepNum);
  if (!key) return true;
  return Boolean(state.answers[key]);
}

// ===== Option select =====
function selectOption(btn) {
  const name = btn.dataset.name;
  const value = btn.dataset.value;
  if (!name) return;

  const stepEl = btn.closest(".step");
  if (stepEl) {
    stepEl.querySelectorAll(`.opt[data-name="${name}"]`)
      .forEach((b) => b.classList.remove("selected"));
  }

  btn.classList.add("selected");
  state.answers[name] = value;

  // ===== Score nichado =====
  if (name === "commit" && value === "Sim") state.score += 3;
  if (name === "commit" && value === "Talvez") state.score += 1;

  if (name === "crm" && value === "CRM organizado") state.score += 2;

  if (name === "response_time" && value === "Menos de 5 min") state.score += 2;

  if (name === "sales_volume" && value !== "Até 10 motos/mês")
    state.score += 2;

  if (name === "ops_pain")
    state.score += 2;
}

$$(".opt").forEach((btn) => {
  btn.addEventListener("click", () => selectOption(btn));
});

// ===== Next/Back =====
$$("[data-next]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!hasAnswerForStep(state.step)) {
      alert("Escolha uma opção para continuar 🙂");
      return;
    }
    setStep(state.step + 1);
  });
});

$$("[data-back]").forEach((btn) => {
  btn.addEventListener("click", () => {
    setStep(Math.max(0, state.step - 1));
  });
});

// ===== Start =====
if (startBtn) {
  startBtn.addEventListener("click", () => {
    safeFbqTrack("ViewContent", {
      content_name: "Quiz Loja de Motos"
    });
    setStep(1);
  });
}

// ===== Submit =====
async function submitLead() {
  const name = $("#name").value.trim();
  const email = $("#email").value.trim();
  const whatsapp = $("#whatsapp").value.trim();
  const preference = $("#preference").value.trim();
  const consent = $("#consent").checked;

  if (!name || !whatsapp || !preference || !consent) {
    alert("Preencha os campos e aceite o consentimento.");
    return;
  }

  const payload = {
    name,
    email,
    whatsapp,
    preference,
    niche: state.answers.brand_focus || "",
    revenue_band: state.answers.sales_volume || "",
    answers: state.answers,
    score: state.score
  };

  const res = await fetch("/api/lead", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await res.json();

const starterBtn = $("#groupStarterBtn");
const premiumBtn = $("#groupPremiumBtn");

// Usa o redirect vindo do backend
if (data.group_target === "premium") {
  premiumBtn.href = data.redirect_url;
  premiumBtn.style.display = "inline-flex";
  starterBtn.style.display = "none";
} else {
  starterBtn.href = data.redirect_url;
  starterBtn.style.display = "inline-flex";
  premiumBtn.style.display = "none";
}


  setStep(9);
}

if (finishBtn) {
  finishBtn.addEventListener("click", (e) => {
    e.preventDefault();
    submitLead();
  });
}

// ===== Lead Pixel =====
function bindLeadEvent(btn) {
  if (!btn) return;
  btn.addEventListener("click", () => {
    safeFbqTrack("Lead", {
      content_name: "Grupo Loja de Motos"
    });
  });
}

bindLeadEvent($("#groupStarterBtn"));
bindLeadEvent($("#groupPremiumBtn"));

setStep(0);
