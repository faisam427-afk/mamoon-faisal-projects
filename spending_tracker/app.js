// app.js

// Initialize Supabase Client (Requires config.js to be loaded first)
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Application State Variables
let currentUser = null;
let currentProfile = null;
let userFamilyGroups = [];
let isSignUpMode = false;
let confirmActionCallback = null;
let isAuthListenerReady = false;

// DOM Element References
const alertBox = document.getElementById("alert-box");
const mainHeader = document.getElementById("main-header");
const navUserBadge = document.getElementById("nav-user-badge");
const btnThemeToggle = document.getElementById("btn-theme-toggle");

// Views
const views = {
  auth: document.getElementById("auth-view"),
  onboarding: document.getElementById("onboarding-view"),
  dashboard: document.getElementById("dashboard-view"),
  family: document.getElementById("family-view"),
  mod: document.getElementById("mod-view"),
  admin: document.getElementById("admin-view"),
  settings: document.getElementById("settings-view"),
  currency: document.getElementById("currency-view")
};

// Navigation Buttons
const btnNavDashboard = document.getElementById("btn-nav-dashboard");
const btnNavFamily = document.getElementById("btn-nav-family");
const btnNavMod = document.getElementById("btn-nav-mod");
const btnNavAdmin = document.getElementById("btn-nav-admin");
const btnNavSettings = document.getElementById("btn-nav-settings");
const btnSignOut = document.getElementById("btn-sign-out");

// Auth Elements
const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const passwordHint = document.getElementById("password-hint");
const btnAuthSubmit = document.getElementById("btn-auth-submit");
const authToggleLink = document.getElementById("auth-toggle-link");
const authToggleText = document.getElementById("auth-toggle-text");
const btnGithubLogin = document.getElementById("btn-github-login");
const onboardingForm = document.getElementById("onboarding-form");
const onboardingUsername = document.getElementById("onboarding-username");

// Expense Elements
const expenseForm = document.getElementById("expense-form");
const expenseTitle = document.getElementById("expense-title");
const expenseAmount = document.getElementById("expense-amount");
const expenseCategory = document.getElementById("expense-category");
const expenseDate = document.getElementById("expense-date");
const expenseReceipt = document.getElementById("expense-receipt");
const expenseFamilySelect = document.getElementById("expense-family-select");
const expensesTbody = document.getElementById("expenses-tbody");
const totalSpendingEl = document.getElementById("total-spending");
const expenseViewFilter = document.getElementById("expense-view-filter");

// Family Elements
const createFamilyForm = document.getElementById("create-family-form");
const familyNameInput = document.getElementById("family-name-input");
const familyGroupsContainer = document.getElementById("family-groups-container");
const familyInvitesList = document.getElementById("family-invites-list");

// Mod/Admin/Settings Elements
const modTbody = document.getElementById("mod-tbody");
const adminTbody = document.getElementById("admin-tbody");
const passwordForm = document.getElementById("password-form");

// Modals
const modalConfirm = document.getElementById("modal-confirm");
const btnModalCancel = document.getElementById("btn-modal-cancel");
const btnModalConfirmAction = document.getElementById("btn-modal-confirm-action");
const modalDownloadRisk = document.getElementById("modal-download-risk");
const btnTriggerDownload = document.getElementById("btn-trigger-download");
const btnDownloadCancel = document.getElementById("btn-download-cancel");
const btnDownloadAcceptProceed = document.getElementById("btn-download-accept-proceed");
const modalPrivacy = document.getElementById("modal-privacy");
const linkPrivacy = document.getElementById("link-privacy");
const btnPrivacyClose = document.getElementById("btn-privacy-close");
const btnUserDeleteSelfData = document.getElementById("btn-user-delete-self-data");

// Set Default Expense Date
expenseDate.value = new Date().toISOString().split("T")[0];

// ============================================
// CURRENCY CENTER
// Exchange rates are fetched through a Supabase Edge Function so the
// ExchangeRate-API secret is never exposed in this public browser file.
// Deploy an Edge Function named "exchange-rates" that returns the
// ExchangeRate-API v6 JSON response (including conversion_rates).
// ============================================
const CURRENCY_CACHE_KEY = "spendwise_exchange_rates_v1";
const CURRENCY_CACHE_MAX_AGE = 24 * 60 * 60 * 1000;
const FALLBACK_CURRENCIES = ["USD", "SAR", "PKR", "EUR", "GBP", "CAD", "AUD", "AED", "INR", "JPY", "CNY", "TRY", "QAR", "KWD", "BHD", "OMR"];
let exchangeRates = null;
let exchangeRatesUpdatedAt = null;
let currencyExpenses = [];
let selectedDisplayCurrency = "USD";
let expenseCurrencySelect = null;
let currencyCenterView = null;
let currencyNavButton = null;
let currencySummaryTarget = null;
let currencyDefaultSelect = null;
let currencyStatusText = null;

function buildCurrencyUI() {
  if (btnNavSettings && btnNavSettings.parentElement && !document.getElementById("btn-nav-currency")) {
    currencyNavButton = document.createElement("button");
    currencyNavButton.type = "button";
    currencyNavButton.id = "btn-nav-currency";
    currencyNavButton.className = btnNavSettings.className || "btn";
    currencyNavButton.textContent = "💱 Currency Center";
    btnNavSettings.parentElement.insertBefore(currencyNavButton, btnNavSettings);
    currencyNavButton.addEventListener("click", async () => {
      switchView("currency");
      await loadCurrencyCenter();
    });
  }

  if (expenseForm && expenseAmount && !document.getElementById("expense-currency")) {
    const wrapper = document.createElement("div");
    wrapper.className = "form-group";
    wrapper.style.marginTop = "10px";

    const label = document.createElement("label");
    label.htmlFor = "expense-currency";
    label.textContent = "Currency";

    expenseCurrencySelect = document.createElement("select");
    expenseCurrencySelect.id = "expense-currency";
    expenseCurrencySelect.name = "currency";
    expenseCurrencySelect.style.width = "100%";

    wrapper.append(label, expenseCurrencySelect);

    const amountContainer = expenseAmount.closest(".form-group") || expenseAmount.parentElement;

    if (amountContainer && amountContainer.parentElement === expenseForm) {
      amountContainer.insertAdjacentElement("afterend", wrapper);
    } else {
      expenseForm.insertBefore(
        wrapper,
        expenseForm.querySelector("button[type='submit'], input[type='submit']")
      );
    }

    populateCurrencySelect(expenseCurrencySelect, currentProfile?.default_currency || "USD");
  }

  if (!document.getElementById("currency-view")) {
    currencyCenterView = document.createElement("section");
    currencyCenterView.id = "currency-view";
    currencyCenterView.className = "view";

    currencyCenterView.innerHTML = `
      <div class="card">
        <h2>Currency Center</h2>

        <p style="color:var(--text-muted);">
          Review spending across currencies using the latest available exchange rates.
        </p>

        <div id="currency-status" style="margin:10px 0;color:var(--text-muted);">
          Exchange rates have not been loaded yet.
        </div>

        <div class="dashboard-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:16px 0;">
          <div class="card">
            <div style="color:var(--text-muted);">Total spending (USD)</div>
            <h3 id="currency-total-usd">—</h3>
          </div>

          <div class="card">
            <div style="color:var(--text-muted);">Most-used currency</div>
            <h3 id="currency-most-used">—</h3>
          </div>

          <div class="card">
            <div style="color:var(--text-muted);">Converted total</div>
            <h3 id="currency-total-selected">—</h3>
          </div>
        </div>

        <div class="form-group" style="max-width:360px;">
          <label for="currency-display-select">Show total spending in</label>
          <select id="currency-display-select" style="width:100%;"></select>
        </div>

        <div class="form-group" style="max-width:360px;margin-top:16px;">
          <label for="currency-default-select">Default currency for new expenses</label>
          <select id="currency-default-select" style="width:100%;"></select>
          <button type="button" id="currency-save-default" class="btn" style="margin-top:8px;">
            Save default currency
          </button>
        </div>

        <p style="font-size:0.85rem;color:var(--text-muted);margin-top:18px;">
          Changing your default currency only affects new expenses.
          Existing expenses keep their original currency.
          Exchange rates are indicative and may not be live market rates.
        </p>

        <button type="button" id="currency-refresh" class="btn btn-secondary">
          Refresh exchange rates
        </button>
      </div>
    `;

    const appContainer =
      document.querySelector("main") ||
      document.querySelector("#app") ||
      document.body;

    appContainer.appendChild(currencyCenterView);

    currencyStatusText = document.getElementById("currency-status");
    currencySummaryTarget = document.getElementById("currency-display-select");
    currencyDefaultSelect = document.getElementById("currency-default-select");

    populateCurrencySelect(currencySummaryTarget, selectedDisplayCurrency);
    populateCurrencySelect(currencyDefaultSelect, currentProfile?.default_currency || "USD");

    currencySummaryTarget.addEventListener("change", () => {
      selectedDisplayCurrency = currencySummaryTarget.value;
      renderCurrencySummary();
    });

    document.getElementById("currency-save-default")
      .addEventListener("click", saveDefaultCurrency);

    document.getElementById("currency-refresh")
      .addEventListener("click", async () => {
        await loadExchangeRates(true);
        await loadCurrencyCenter();
      });
  }
}

function populateCurrencySelect(select, selected = "USD") {
  if (!select) return;

  const current = selected || select.value || "USD";
  const currencies = new Set(FALLBACK_CURRENCIES);

  if (exchangeRates) {
    Object.keys(exchangeRates).forEach(code => currencies.add(code));
  }

  currencies.add(current);
  select.innerHTML = "";

  [...currencies].sort().forEach(code => {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = code;
    select.appendChild(option);
  });

  select.value = currencies.has(current) ? current : "USD";
}

function formatCurrency(amount, currency = "USD") {
  const value = Number(amount) || 0;

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2
    }).format(value);
  } catch (_) {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function convertCurrency(amount, fromCurrency, toCurrency) {
  if (fromCurrency === toCurrency) return Number(amount) || 0;
  if (!exchangeRates) return null;

  const fromRate = Number(exchangeRates[fromCurrency]);
  const toRate = Number(exchangeRates[toCurrency]);

  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate)) {
    return null;
  }

  // API base is USD: convert source -> USD -> destination.
  const amountInUSD = (Number(amount) || 0) / fromRate;
  return amountInUSD * toRate;
}

async function loadExchangeRates(forceRefresh = false) {
  try {
    const cachedRaw = localStorage.getItem(CURRENCY_CACHE_KEY);

    if (!forceRefresh && cachedRaw) {
      const cached = JSON.parse(cachedRaw);

      if (cached?.rates && Date.now() - cached.fetchedAt < CURRENCY_CACHE_MAX_AGE) {
        exchangeRates = cached.rates;
        exchangeRatesUpdatedAt = cached.updatedAt || null;

        populateCurrencySelect(expenseCurrencySelect, currentProfile?.default_currency || "USD");
        populateCurrencySelect(currencySummaryTarget, selectedDisplayCurrency);
        populateCurrencySelect(currencyDefaultSelect, currentProfile?.default_currency || "USD");

        return true;
      }
    }

    // The Edge Function holds EXCHANGE_RATE_API_KEY as a server-side secret.
    const { data, error } = await supabase.functions.invoke("exchange-rates");

    if (error) throw error;

    const payload = data?.data || data;
    const rates = payload?.conversion_rates;

    if (payload?.result !== "success" || !rates || !Number.isFinite(Number(rates.USD))) {
      throw new Error(
        payload?.error_type || "The exchange-rate service returned an unexpected response."
      );
    }

    exchangeRates = rates;
    exchangeRatesUpdatedAt = payload.time_last_update_utc || null;

    localStorage.setItem(CURRENCY_CACHE_KEY, JSON.stringify({
      rates: exchangeRates,
      updatedAt: exchangeRatesUpdatedAt,
      fetchedAt: Date.now()
    }));

    populateCurrencySelect(expenseCurrencySelect, currentProfile?.default_currency || "USD");
    populateCurrencySelect(currencySummaryTarget, selectedDisplayCurrency);
    populateCurrencySelect(currencyDefaultSelect, currentProfile?.default_currency || "USD");

    if (currencyStatusText) {
      currencyStatusText.textContent =
        `Rates updated: ${exchangeRatesUpdatedAt || "timestamp not provided"}. Source: ExchangeRate-API.`;
    }

    return true;
  } catch (err) {
    console.warn("Currency rates unavailable:", err);

    if (currencyStatusText) {
      currencyStatusText.textContent =
        `Exchange rates unavailable: ${err.message}. Deploy the Supabase Edge Function named exchange-rates and configure its API key.`;
    }

    return false;
  }
}

async function loadCurrencyCenter() {
  if (!currentUser) return;

  if (!exchangeRates) await loadExchangeRates();

  try {
    const { data, error } = await supabase
      .from("expenses")
      .select("*")
      .order("date", { ascending: false });

    if (error) throw error;

    currencyExpenses = data || [];
    renderCurrencySummary();

    populateCurrencySelect(currencyDefaultSelect, currentProfile?.default_currency || "USD");

    if (currencyDefaultSelect) {
      currencyDefaultSelect.value = currentProfile?.default_currency || "USD";
    }

    if (currencyStatusText && exchangeRatesUpdatedAt) {
      currencyStatusText.textContent =
        `Rates last updated: ${exchangeRatesUpdatedAt}. Source: ExchangeRate-API.`;
    }
  } catch (err) {
    showAlert("Failed to load currency data: " + err.message);
  }
}

function renderCurrencySummary() {
  const usdEl = document.getElementById("currency-total-usd");
  const mostUsedEl = document.getElementById("currency-most-used");
  const selectedEl = document.getElementById("currency-total-selected");

  if (!usdEl || !mostUsedEl || !selectedEl) return;

  const counts = {};
  let totalUSD = 0;
  let totalSelected = 0;
  let canConvertAll = Boolean(exchangeRates);

  currencyExpenses.forEach(item => {
    const code = (item.currency || "USD").toUpperCase();
    counts[code] = (counts[code] || 0) + 1;

    const amount = Number(item.amount) || 0;
    const usd = convertCurrency(amount, code, "USD");
    const selected = convertCurrency(amount, code, selectedDisplayCurrency);

    if (usd === null || selected === null) {
      canConvertAll = false;
    } else {
      totalUSD += usd;
      totalSelected += selected;
    }
  });

  const mostUsed = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];

  mostUsedEl.textContent = mostUsed
    ? `${mostUsed[0]} (${mostUsed[1]} expenses)`
    : "No expenses yet";

  usdEl.textContent = canConvertAll
    ? formatCurrency(totalUSD, "USD")
    : "Rates unavailable";

  selectedEl.textContent = canConvertAll
    ? formatCurrency(totalSelected, selectedDisplayCurrency)
    : "Rates unavailable";
}

async function saveDefaultCurrency() {
  if (!currentUser || !currencyDefaultSelect) return;

  const currency = currencyDefaultSelect.value;

  try {
    const { error } = await supabase
      .from("profiles")
      .update({ default_currency: currency })
      .eq("id", currentUser.id);

    if (error) throw error;

    currentProfile.default_currency = currency;

    if (expenseCurrencySelect) {
      expenseCurrencySelect.value = currency;
    }

    showAlert(
      `Default currency saved as ${currency}. Existing expenses were not changed.`,
      "success"
    );
  } catch (err) {
    showAlert(
      "Could not save default currency: " + err.message +
      ". Make sure the default_currency column exists in profiles."
    );
  }
}

buildCurrencyUI();
views.currency = document.getElementById("currency-view");

// ============================================
// THEME & UI HELPERS
// ============================================
function initTheme() {
  const savedTheme = localStorage.getItem("spendwise_theme") || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);

  if (btnThemeToggle) {
    btnThemeToggle.textContent =
      savedTheme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
  }
}

if (btnThemeToggle) {
  btnThemeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";

    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("spendwise_theme", next);

    btnThemeToggle.textContent =
      next === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
  });
}

initTheme();

function showAlert(message, type = "error") {
  alertBox.textContent = message;
  alertBox.className = `alert alert-${type}`;
  alertBox.style.display = "block";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function hideAlert() {
  alertBox.style.display = "none";
}

function cleanUrlParams() {
  if (
    window.location.search.includes("code=") ||
    window.location.hash.includes("access_token")
  ) {
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  }
}

function switchView(viewName) {
  hideAlert();

  Object.keys(views).forEach(name => {
    if (views[name]) views[name].classList.remove("active-view");
  });

  if (views[viewName]) views[viewName].classList.add("active-view");

  mainHeader.style.display =
    (viewName === "auth" || viewName === "onboarding") ? "none" : "block";
}

function renderRoleBadge(username, role) {
  const roleClass =
    role === "app_admin" ? "badge-admin" :
    role === "moderator" ? "badge-mod" : "badge-user";

  const roleLabel =
    role === "app_admin" ? "Admin" :
    role === "moderator" ? "Mod" : "User";

  return `@${username} <span class="badge ${roleClass}">${roleLabel}</span>`;
}

function askConfirmation(title, message, callback) {
  document.getElementById("modal-confirm-title").textContent = title;
  document.getElementById("modal-confirm-message").textContent = message;

  // Keep the confirmation button label short and consistent for every action.
  if (btnModalConfirmAction) {
    btnModalConfirmAction.textContent = "Yes";
  }

  confirmActionCallback = callback;
  modalConfirm.style.display = "flex";
}

// Modals Logic
if (btnModalCancel) {
  btnModalCancel.addEventListener("click", () => {
    modalConfirm.style.display = "none";
    confirmActionCallback = null;
  });
}

if (btnModalConfirmAction) {
  btnModalConfirmAction.addEventListener("click", async () => {
    modalConfirm.style.display = "none";

    if (confirmActionCallback) {
      const cb = confirmActionCallback;
      confirmActionCallback = null;
      await cb();
    }
  });
}

if (linkPrivacy) {
  linkPrivacy.addEventListener("click", (e) => {
    e.preventDefault();
    modalPrivacy.style.display = "flex";
  });
}

if (btnPrivacyClose) {
  btnPrivacyClose.addEventListener("click", () => {
    modalPrivacy.style.display = "none";
  });
}

if (btnTriggerDownload) {
  btnTriggerDownload.addEventListener("click", () => {
    modalDownloadRisk.style.display = "flex";
  });
}

if (btnDownloadCancel) {
  btnDownloadCancel.addEventListener("click", () => {
    modalDownloadRisk.style.display = "none";
  });
}

if (btnDownloadAcceptProceed) {
  btnDownloadAcceptProceed.addEventListener("click", async () => {
    modalDownloadRisk.style.display = "none";

    try {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("user_id", currentUser.id);

      if (error) throw error;

      const blob = new Blob(
        [JSON.stringify(data || [], null, 2)],
        { type: "application/json" }
      );

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");

      a.href = url;
      a.download = `spendwise_data_${currentProfile.username}.json`;
      a.click();

      URL.revokeObjectURL(url);
      showAlert("Data export downloaded successfully.", "success");
    } catch (err) {
      showAlert("Failed to export data: " + err.message);
    }
  });
}

// ============================================
// NAVIGATION
// ============================================
btnNavDashboard.addEventListener("click", () => {
  switchView("dashboard");
  loadExpenses();
});

btnNavFamily.addEventListener("click", () => {
  switchView("family");
  loadFamilyView();
});

btnNavMod.addEventListener("click", () => {
  switchView("mod");
  loadModPanel();
});

btnNavAdmin.addEventListener("click", () => {
  switchView("admin");
  loadAdminPanel();
});

btnNavSettings.addEventListener("click", () => switchView("settings"));

btnSignOut.addEventListener("click", async () => {
  await supabase.auth.signOut();
});

// ============================================
// AUTHENTICATION
// ============================================
supabase.auth.onAuthStateChange(async (event, session) => {
  cleanUrlParams();

  if (!isAuthListenerReady) return;

  if (event === "SIGNED_OUT") {
    currentUser = null;
    currentProfile = null;
    switchView("auth");
  } else if (
    (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") &&
    session?.user
  ) {
    currentUser = session.user;
    await handleUserSession();
  }
});

async function handleUserSession() {
  try {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) throw error;

    if (!profile || !profile.username) {
      switchView("onboarding");
      return;
    }

    currentProfile = profile;

    if (profile.default_currency) {
      selectedDisplayCurrency = profile.default_currency;
    }

    if (expenseCurrencySelect) {
      populateCurrencySelect(
        expenseCurrencySelect,
        profile.default_currency || "USD"
      );

      expenseCurrencySelect.value = profile.default_currency || "USD";
    }

    navUserBadge.innerHTML = renderRoleBadge(profile.username, profile.role);

    // Toggle Mod/Admin Tabs
    btnNavMod.style.display =
      (profile.role === "moderator" || profile.role === "app_admin")
        ? "inline-flex" : "none";

    btnNavAdmin.style.display =
      profile.role === "app_admin" ? "inline-flex" : "none";

    await loadUserFamilyGroups();
    await loadExchangeRates();

    switchView("dashboard");
    await loadExpenses();
  } catch (err) {
    showAlert(err.message || "Error establishing user session.");
  }
}

(async function initApp() {
  try {
    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    if (data?.session?.user) {
      currentUser = data.session.user;
      await handleUserSession();
    } else {
      switchView("auth");
    }
  } catch (err) {
    switchView("auth");
  } finally {
    isAuthListenerReady = true;
  }
})();

authToggleLink.addEventListener("click", (e) => {
  e.preventDefault();
  hideAlert();
  isSignUpMode = !isSignUpMode;

  authTitle.textContent =
    isSignUpMode ? "Create an Account" : "Sign In to SpendWise";

  btnAuthSubmit.textContent = isSignUpMode ? "Sign Up" : "Sign In";

  authToggleText.textContent =
    isSignUpMode ? "Already have an account?" : "Don't have an account?";

  authToggleLink.textContent = isSignUpMode ? "Sign In" : "Sign Up";
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert();

  const email = authEmail.value.trim();
  const password = authPassword.value;

  if (isSignUpMode) {
    const { error } = await supabase.auth.signUp({ email, password });

    if (error) showAlert(error.message);
    else showAlert("Account created! Logging in...", "success");
  } else {
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) showAlert(error.message);
  }
});

btnGithubLogin.addEventListener("click", async (e) => {
  e.preventDefault();
  hideAlert();

  let redirectUrl = window.location.origin + window.location.pathname;

  redirectUrl = redirectUrl
    .replace(/\/index\.html?$/i, "")
    .replace(/\/+$/, "");

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: redirectUrl || window.location.origin
    }
  });

  if (error) showAlert(error.message);
});

onboardingForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert();

  const username = onboardingUsername.value.trim().toLowerCase();

  try {
    const { error } = await supabase.from("profiles").upsert({
      id: currentUser.id,
      username,
      updated_at: new Date().toISOString()
    });

    if (error) throw error;

    await handleUserSession();
  } catch (err) {
    showAlert(err.message || "Failed to set handle.");
  }
});

// ============================================
// EXPENSES
// ============================================
async function loadExpenses() {
  expensesTbody.innerHTML =
    '<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">Loading...</td></tr>';

  try {
    // No nested joins to prevent 400 errors
    let query = supabase
      .from("expenses")
      .select("*")
      .order("date", { ascending: false });

    if (expenseViewFilter.value === "personal") {
      query = query
        .eq("user_id", currentUser.id)
        .is("family_id", null);
    }

    const { data: expenses, error } = await query;

    if (error) throw error;

    renderExpensesTable(expenses || []);

    if (!exchangeRates) {
      loadExchangeRates().then(() => renderExpensesTable(expenses || []));
    }
  } catch (err) {
    showAlert("Failed to load expenses: " + err.message);
  }
}

expenseViewFilter.addEventListener("change", loadExpenses);

function renderExpensesTable(expenses) {
  expensesTbody.innerHTML = "";

  let totalUSD = 0;
  let totalCanConvert = Boolean(exchangeRates);

  if (expenses.length === 0) {
    expensesTbody.innerHTML =
      '<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No entries found.</td></tr>';

    totalSpendingEl.textContent = formatCurrency(0, "USD");
    return;
  }

  expenses.forEach(item => {
    const amountNum = parseFloat(item.amount) || 0;
    const itemCurrency = (item.currency || "USD").toUpperCase();
    const amountUSD = convertCurrency(amountNum, itemCurrency, "USD");

    if (amountUSD === null) {
      totalCanConvert = false;
    } else {
      totalUSD += amountUSD;
    }

    // Find group name locally instead of querying
    let groupName = "Personal";

    if (item.family_id) {
      const grp = userFamilyGroups.find(g => g.family_id === item.family_id);

      if (grp) groupName = grp.name;
      else groupName = "Family";
    }

    const tr = document.createElement("tr");

    tr.innerHTML = `
      <td>${item.date}</td>
      <td>${item.title} ${item.is_flagged ? '<span style="color:var(--danger); font-size:0.75rem;">[FLAGGED]</span>' : ""}</td>
      <td>${item.category}</td>
      <td>${groupName}</td>
      <td style="font-weight:600;">${formatCurrency(amountNum, itemCurrency)}</td>
      <td>
        ${item.receipt_path ? `<span class="receipt-link" onclick="openReceipt('${item.receipt_path}')">📎 View</span> | ` : ""}
        <button class="btn btn-danger btn-sm" onclick="askDeleteExpense('${item.id}', '${item.receipt_path || ""}')">Delete</button>
      </td>
    `;

    expensesTbody.appendChild(tr);
  });

  totalSpendingEl.textContent = totalCanConvert
    ? `${formatCurrency(totalUSD, "USD")} (USD equivalent)`
    : "Mixed currencies — rates unavailable";
}

async function openReceipt(receiptPath) {
  try {
    const { data, error } = await supabase
      .storage
      .from("receipts")
      .createSignedUrl(receiptPath, 60);

    if (error) throw error;

    if (data && data.signedUrl) {
      window.open(data.signedUrl, "_blank");
    }
  } catch (err) {
    showAlert("Failed to open receipt: " + err.message);
  }
}

window.askDeleteExpense = function(id, path) {
  askConfirmation(
    "Delete Expense?",
    "Are you sure you want to delete this expense entry? This cannot be undone.",
    async () => {
      try {
        if (path) {
          await supabase.storage.from("receipts").remove([path]);
        }

        const { error } = await supabase
          .from("expenses")
          .delete()
          .eq("id", id);

        if (error) throw error;

        showAlert("Expense deleted.", "success");
        await loadExpenses();
      } catch (err) {
        showAlert("Failed to delete: " + err.message);
      }
    }
  );
};

expenseForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert();

  const title = expenseTitle.value.trim();
  const amount = parseFloat(expenseAmount.value);
  const category = expenseCategory.value;
  const date = expenseDate.value;
  const family_id = expenseFamilySelect.value || null;
  const file = expenseReceipt.files[0];

  let receiptPath = null;

  try {
    if (file) {
      if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
        return showAlert("Invalid file type.");
      }

      if (file.size > 5 * 1024 * 1024) {
        return showAlert("File size exceeds 5 MB limit.");
      }

      const fileExt = file.name.split(".").pop();
      const fileName =
        `${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;

      receiptPath = `${currentUser.id}/${fileName}`;

      const { error: uploadError } = await supabase
        .storage
        .from("receipts")
        .upload(receiptPath, file);

      if (uploadError) throw uploadError;
    }

    const { error } = await supabase.from("expenses").insert({
      user_id: currentUser.id,
      family_id,
      title,
      amount,
      category,
      date,
      receipt_path: receiptPath,
      currency: expenseCurrencySelect?.value ||
        currentProfile?.default_currency || "USD"
    });

    if (error) throw error;

    expenseForm.reset();
    expenseDate.value = new Date().toISOString().split("T")[0];

    if (expenseCurrencySelect) {
      expenseCurrencySelect.value = currentProfile?.default_currency || "USD";
    }

    showAlert("Expense saved!", "success");
    await loadExpenses();
  } catch (err) {
    showAlert(err.message || "Failed to save expense.");
  }
});

// ============================================
// FAMILY GROUPS
// ============================================
async function loadUserFamilyGroups() {
  try {
    const { data, error } = await supabase
      .from("family_members")
      .select("family_id, role")
      .eq("user_id", currentUser.id);

    if (error) throw error;

    userFamilyGroups = [];

    for (const m of (data || [])) {
      const { data: grp } = await supabase
        .from("family_groups")
        .select("name")
        .eq("id", m.family_id)
        .single();

      if (grp) {
        userFamilyGroups.push({
          family_id: m.family_id,
          role: m.role,
          name: grp.name
        });
      }
    }

    expenseFamilySelect.innerHTML =
      '<option value="">Personal Only (No Family Group)</option>';

    userFamilyGroups.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m.family_id;
      opt.textContent = `${m.name} (${m.role})`;
      expenseFamilySelect.appendChild(opt);
    });
  } catch (err) {
    console.warn("Family groups warning:", err.message);
  }
}

async function loadFamilyView() {
  await loadUserFamilyGroups();
  renderFamilyGroupsList();

  if (familyInvitesList) {
    familyInvitesList.innerHTML =
      "<p style='color:var(--text-muted);'>Add members directly inside your group below.</p>";
  }
}

createFamilyForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert();

  const name = familyNameInput.value.trim();
  if (!name) return;

  try {
    const { error } = await supabase.rpc("create_family_group", {
      group_name: name
    });

    if (error) throw error;

    familyNameInput.value = "";
    showAlert(`Family group "${name}" created!`, "success");
    await loadFamilyView();
  } catch (err) {
    showAlert(err.message || "Failed to create group.");
  }
});

function renderFamilyGroupsList() {
  familyGroupsContainer.innerHTML = "";

  if (userFamilyGroups.length === 0) {
    familyGroupsContainer.innerHTML =
      "<p style='color:var(--text-muted);'>No family groups joined yet.</p>";
    return;
  }

  userFamilyGroups.forEach(item => {
    const div = document.createElement("div");
    div.className = "card";
    div.style.marginBottom = "12px";

    const isGroupAdmin = item.role === "group_admin";

    div.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3>${item.name} <span class="badge badge-user">${item.role}</span></h3>
      </div>

      ${isGroupAdmin ? `
        <div style="margin-top:12px; display:flex; gap:8px;">
          <input type="text" placeholder="Add user by username" id="add-member-input-${item.family_id}" style="padding:6px; font-size:0.85rem;" />
          <button class="btn btn-sm" onclick="addMemberDirectly('${item.family_id}')">Add Member</button>
        </div>
      ` : ""}

      <div class="table-responsive" style="margin-top:12px;">
        <table>
          <thead>
            <tr><th>Members</th><th>Role</th><th>Joined</th></tr>
          </thead>
          <tbody id="members-tbody-${item.family_id}">
            <tr><td colspan="3" style="text-align:center;">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    `;

    familyGroupsContainer.appendChild(div);
    loadGroupMembers(item.family_id);
  });
}

async function loadGroupMembers(familyId) {
  const tbody = document.getElementById(`members-tbody-${familyId}`);
  if (!tbody) return;

  const { data, error } = await supabase
    .from("family_members")
    .select("*")
    .eq("family_id", familyId);

  if (error) {
    tbody.innerHTML =
      `<tr><td colspan="3" style="color:red;">${error.message}</td></tr>`;
    return;
  }

  tbody.innerHTML = "";

  for (const m of data) {
    const { data: pData } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", m.user_id)
      .single();

    const tr = document.createElement("tr");

    tr.innerHTML = `
      <td>@${pData ? pData.username : "unknown"}</td>
      <td>${m.role}</td>
      <td>${new Date(m.created_at).toLocaleDateString()}</td>
    `;

    tbody.appendChild(tr);
  }
}

window.addMemberDirectly = async function(familyId) {
  const input = document.getElementById(`add-member-input-${familyId}`);
  const username = input.value.trim().toLowerCase();

  if (!username) return;

  try {
    const { error } = await supabase.rpc("add_family_member", {
      member_username: username
    });

    if (error) throw error;

    showAlert(`@${username} added!`, "success");
    input.value = "";

    await loadGroupMembers(familyId);
  } catch (err) {
    showAlert("Failed to add member: " + err.message);
  }
};

// ============================================
// MODERATOR PANEL
// ============================================
async function loadModPanel() {
  modTbody.innerHTML =
    '<tr><td colspan="5" style="text-align:center;">Loading...</td></tr>';

  try {
    const { data: expenses, error } = await supabase
      .from("expenses")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    modTbody.innerHTML = "";

    if (expenses.length === 0) {
      modTbody.innerHTML =
        '<tr><td colspan="5" style="text-align:center;">No entries.</td></tr>';
      return;
    }

    expenses.forEach(item => {
      const tr = document.createElement("tr");

      tr.innerHTML = `
        <td>${item.user_id.substring(0, 8)}...</td>
        <td>${item.title}</td>
        <td>${formatCurrency(parseFloat(item.amount), item.currency || "USD")}</td>
        <td>${item.is_flagged ? '<strong style="color:var(--danger)">Yes</strong>' : "No"}</td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="toggleFlagExpense('${item.id}', ${!item.is_flagged})">
            ${item.is_flagged ? "Unflag" : "Flag"}
          </button>
          <button class="btn btn-danger btn-sm" onclick="confirmModDelete('${item.id}', '${item.receipt_path || ""}')">
            Remove
          </button>
        </td>
      `;

      modTbody.appendChild(tr);
    });
  } catch (err) {
    showAlert("Failed to load mod panel: " + err.message);
  }
}

window.toggleFlagExpense = async function(id, flagStatus) {
  try {
    await supabase
      .from("expenses")
      .update({ is_flagged: flagStatus })
      .eq("id", id);

    await loadModPanel();
  } catch (err) {
    showAlert(err.message);
  }
};

window.confirmModDelete = function(id, receiptPath) {
  askConfirmation(
    "Remove Post?",
    "Moderator: Permanently delete this entry?",
    async () => {
      if (receiptPath) {
        await supabase.storage.from("receipts").remove([receiptPath]);
      }

      await supabase.from("expenses").delete().eq("id", id);
      await loadModPanel();
    }
  );
};

// ============================================
// ADMIN PANEL
// ============================================
async function loadAdminPanel() {
  // Only app admins can load the admin panel.
  if (currentProfile?.role !== "app_admin") {
    showAlert("Access denied. Only app admins can open the admin panel.");
    switchView("dashboard");
    return;
  }

  adminTbody.innerHTML =
    '<tr><td colspan="5" style="text-align:center;">Loading...</td></tr>';

  try {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("*")
      .order("updated_at", { ascending: false });

    if (error) throw error;

    adminTbody.innerHTML = "";

    profiles.forEach(p => {
      const tr = document.createElement("tr");

      // Tag the row with the user's UUID so we can target it for removal
      tr.setAttribute("data-user-id", p.id);

      tr.innerHTML = `
        <td>${p.id.substring(0, 8)}...</td>
        <td>@${p.username}</td>
        <td>
          <span class="badge ${p.role === "app_admin" ? "badge-admin" : p.role === "moderator" ? "badge-mod" : "badge-user"}">
            ${p.role}
          </span>
        </td>
        <td>
          ${
            p.role === "app_admin"
              ? '<span class="badge badge-admin">Protected Admin</span>'
              : `<select onchange="changeUserRole('${p.id}', this.value)" style="padding:4px; font-size:0.75rem; width:auto;">
                  <option value="user" ${p.role === "user" ? "selected" : ""}>User</option>
                  <option value="moderator" ${p.role === "moderator" ? "selected" : ""}>Moderator</option>
                </select>`
          }
        </td>
        <td>
          <button class="btn btn-danger btn-sm" onclick="confirmDeleteUserAccount('${p.id}', '${p.username}')">
            Delete User
          </button>
        </td>
      `;

      adminTbody.appendChild(tr);
    });
  } catch (err) {
    showAlert("Failed to load admin panel: " + err.message);
  }
}

window.changeUserRole = function(userId, newRole) {
  // Verify the current profile is an app admin.
  if (currentProfile?.role !== "app_admin") {
    showAlert("Access denied. Only app admins can change user roles.");
    return;
  }

  // App admins cannot promote accounts to app_admin through this function.
  if (!["user", "moderator"].includes(newRole)) {
    showAlert("Invalid role. Accounts can only be assigned User or Moderator here.");
    loadAdminPanel();
    return;
  }

  askConfirmation(
    "Change Role?",
    `Change role to "${newRole}"?`,
    async () => {
      try {
        const { error } = await supabase
          .from("profiles")
          .update({ role: newRole })
          .eq("id", userId);

        if (error) throw error;

        showAlert("Role updated successfully.", "success");
        await loadAdminPanel();
      } catch (err) {
        showAlert("Failed to update role: " + err.message);
      }
    }
  );
};

// Admin delete: verifies the row was actually removed (RLS-safe), then
// fades the row out of the DOM. The SQL trigger `handle_profile_auth_cleanup`
// also removes the underlying auth.users row, so the user truly disappears.
window.confirmDeleteUserAccount = function(userId, username) {
  askConfirmation(
    "DELETE USER?",
    `Permanently delete account @${username}?`,
    async () => {
      try {
        const row = adminTbody.querySelector(`tr[data-user-id="${userId}"]`);

        const { data: deletedRows, error } = await supabase
          .from("profiles")
          .delete()
          .eq("id", userId)
          .select();

        if (error) throw error;

        if (!deletedRows || deletedRows.length === 0) {
          throw new Error(
            "Delete was blocked by the database (are you trying to delete the last app admin?)."
          );
        }

        if (row) {
          row.style.transition = "opacity 0.25s ease";
          row.style.opacity = "0";
          setTimeout(() => row.remove(), 250);
        }

        showAlert(`User @${username} deleted.`, "success");
        await loadAdminPanel();
      } catch (err) {
        showAlert("Failed to delete user: " + err.message);
        await loadAdminPanel();
      }
    }
  );
};

// ============================================
// SETTINGS & ACCOUNT
// ============================================
// Self-delete: verified with .select() (RLS-safe). The DB trigger also
// removes auth.users + cascades expenses, so this is a permanent wipe.
btnUserDeleteSelfData.addEventListener("click", () => {
  askConfirmation(
    "DELETE YOUR ACCOUNT?",
    "WARNING: Permanently delete your account and ALL data? The database will also remove your login credentials — you will not be able to sign in again. This cannot be undone.",
    async () => {
      try {
        const { data: deletedRows, error } = await supabase
          .from("profiles")
          .delete()
          .eq("id", currentUser.id)
          .select();

        if (error) throw error;

        if (!deletedRows || deletedRows.length === 0) {
          throw new Error(
            "Deletion was blocked (you may be the last remaining app admin — promote another admin first)."
          );
        }

        // The auth.users row is already gone via the DB trigger. Clear the
        // local session best-effort — signOut may 401 since the user no
        // longer exists, but the local session will be wiped regardless.
        try {
          await supabase.auth.signOut();
        } catch (_) {
          /* ignore */
        }

        showAlert("Account deleted successfully.", "success");
      } catch (err) {
        showAlert("Failed to delete account: " + err.message);
      }
    }
  );
});

passwordForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert();

  const newPassword = document.getElementById("new-password").value;

  // Validate password rules (from original app.js)
  if (
    newPassword.length < 8 ||
    !/[A-Z]/.test(newPassword) ||
    !/[a-z]/.test(newPassword) ||
    !/[0-9]/.test(newPassword)
  ) {
    return showAlert(
      "Must be at least 8 characters with 1 uppercase, 1 lowercase, and 1 number."
    );
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });

  if (error) {
    showAlert(error.message);
  } else {
    showAlert("Password updated!", "success");
    document.getElementById("new-password").value = "";
  }

// ============================================
// SPENDWISE AI INSIGHTS
// Uses the authenticated user's Supabase session.
// The spendwise-ai Edge Function enforces RLS.
// ============================================

let aiInsightsLoading = false;

function buildAIInsightsUI() {
  if (
    btnNavSettings &&
    btnNavSettings.parentElement &&
    !document.getElementById("btn-nav-ai-insights")
  ) {
    const aiNavButton = document.createElement("button");
    aiNavButton.type = "button";
    aiNavButton.id = "btn-nav-ai-insights";
    aiNavButton.className = btnNavSettings.className || "btn";
    aiNavButton.textContent = "✨ AI Insights";

    aiNavButton.addEventListener("click", async () => {
      switchView("aiInsights");
      await loadAIInsights();
    });

    btnNavSettings.parentElement.insertBefore(
      aiNavButton,
      btnNavSettings
    );
  }

  if (!document.getElementById("ai-insights-view")) {
    const view = document.createElement("section");
    view.id = "ai-insights-view";
    view.className = "view";

    view.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <h2>✨ SpendWise AI Insights</h2>
            <p style="color:var(--text-muted);margin-top:6px;">
              Understand your spending patterns with AI-powered analysis.
            </p>
          </div>

          <button type="button"
                  id="btn-generate-ai-insights"
                  class="btn">
            Generate Insights
          </button>
        </div>

        <p id="ai-insights-status"
           role="status"
           aria-live="polite"
           style="color:var(--text-muted);margin:16px 0;">
          Select Generate Insights to analyse your expenses.
        </p>

        <div id="ai-insights-results"></div>
      </div>
    `;

    const appContainer =
      document.querySelector("main") ||
      document.querySelector("#app") ||
      document.body;

    appContainer.appendChild(view);

    document.getElementById("btn-generate-ai-insights")
      .addEventListener("click", loadAIInsights);
  }

  views.aiInsights =
    document.getElementById("ai-insights-view");
}

function appendAIInsightSection(container, headingText, content) {
  const card = document.createElement("div");
  card.className = "card";
  card.style.marginTop = "14px";

  const heading = document.createElement("h3");
  heading.textContent = headingText;
  card.appendChild(heading);

  if (Array.isArray(content)) {
    if (content.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "No observations available yet.";
      empty.style.color = "var(--text-muted)";
      card.appendChild(empty);
    } else {
      const list = document.createElement("ul");
      list.style.paddingLeft = "22px";

      content.forEach(item => {
        const listItem = document.createElement("li");
        listItem.textContent = String(item);
        listItem.style.marginBottom = "8px";
        list.appendChild(listItem);
      });

      card.appendChild(list);
    }
  } else {
    const paragraph = document.createElement("p");
    paragraph.textContent =
      String(content || "No overview available.");
    card.appendChild(paragraph);
  }

  container.appendChild(card);
}

async function loadAIInsights() {
  if (!currentUser) {
    showAlert("Please sign in to use AI Insights.");
    return;
  }

  if (aiInsightsLoading) return;

  const status =
    document.getElementById("ai-insights-status");

  const results =
    document.getElementById("ai-insights-results");

  const button =
    document.getElementById("btn-generate-ai-insights");

  if (!status || !results || !button) return;

  aiInsightsLoading = true;

  button.disabled = true;
  button.textContent = "Analysing...";

  status.textContent =
    "Analysing your authorised expense records...";

  results.replaceChildren();

  try {
    const { data, error } =
      await supabase.functions.invoke("spendwise-ai", {
        body: {
          action: "insights"
        }
      });

    if (error) throw error;

    if (!data || data.success !== true) {
      throw new Error(
        data?.error || "The AI Insights request failed."
      );
    }

    if (!data.hasExpenses) {
      status.textContent =
        data.message ||
        "Add expenses before generating insights.";

      return;
    }

    const insights = data.insights;

    if (!insights || typeof insights !== "object") {
      throw new Error(
        "The AI returned an incomplete insights response."
      );
    }

    const count =
      Number(data.transactionsAnalysed) || 0;

    status.textContent =
      `Analysis complete. ${count} expense records analysed.`;

    appendAIInsightSection(
      results,
      "📊 Spending Overview",
      insights.overview
    );

    appendAIInsightSection(
      results,
      "📁 Category Analysis",
      insights.categoryInsights
    );

    appendAIInsightSection(
      results,
      "📈 Spending Trends",
      insights.trends
    );

    appendAIInsightSection(
      results,
      "🔍 Notable Patterns",
      insights.notablePatterns
    );

    appendAIInsightSection(
      results,
      "💡 Smart Recommendations",
      insights.recommendations
    );

    const disclaimer = document.createElement("p");

    disclaimer.textContent =
      "AI-generated observations are informational and may not capture every detail of your finances. Check figures against your original records.";

    disclaimer.style.cssText =
      "font-size:0.85rem;color:var(--text-muted);margin-top:16px;";

    results.appendChild(disclaimer);

  } catch (err) {
    console.error("SpendWise AI Insights error:", err);

    status.textContent =
      "Could not generate insights.";

    showAlert(
      "AI Insights error: " +
      (err?.message || "Unknown error")
    );

  } finally {
    aiInsightsLoading = false;

    button.disabled = false;
    button.textContent = "Refresh Insights";
  }
}

// Initialise AI Insights
buildAIInsightsUI();

});