// ============================================================================
// SUPABASE CONFIGURATION
// Paste your Project URL and Publishable Key from Supabase > Settings > API Keys
// ============================================================================
const SUPABASE_URL = "https://gwoicsnqdtdwijmrqwjm.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_xMvF-VvQFhZOIrW92LeUog_XWFx04Qv";

const isConfigured =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_PUBLISHABLE_KEY !== "YOUR_SUPABASE_PUBLISHABLE_KEY";

if (!isConfigured) {
  document.getElementById("config-warning").classList.remove("hidden");
}

const db = isConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
  : null;

// ============================================================================
// STATE & DOM REFERENCES
// ============================================================================
let allTransactions = [];
let isSignUpMode = false;

const authSection = document.getElementById("auth-section");
const dashboardSection = document.getElementById("dashboard-section");
const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authSwitchText = document.getElementById("auth-switch-text");
const toggleAuthModeBtn = document.getElementById("toggle-auth-mode");
const authMessage = document.getElementById("auth-message");

const userEmailDisplay = document.getElementById("user-email-display");
const logoutBtn = document.getElementById("logout-btn");
const exportCsvBtn = document.getElementById("export-csv-btn");

const totalBalanceEl = document.getElementById("total-balance");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");

const formHeading = document.getElementById("form-heading");
const transactionForm = document.getElementById("transaction-form");
const editTxIdInput = document.getElementById("edit-tx-id");
const txDescriptionInput = document.getElementById("tx-description");
const txAmountInput = document.getElementById("tx-amount");
const txDateInput = document.getElementById("tx-date");
const txCategorySelect = document.getElementById("tx-category");
const txSubmitBtn = document.getElementById("tx-submit-btn");
const cancelEditBtn = document.getElementById("cancel-edit-btn");
const formStatus = document.getElementById("form-status");

const categoryBreakdownEl = document.getElementById("category-breakdown");
const transactionListEl = document.getElementById("transaction-list");
const txCountEl = document.getElementById("tx-count");

const filterSearchInput = document.getElementById("filter-search");
const filterTypeSelect = document.getElementById("filter-type");
const filterCategorySelect = document.getElementById("filter-category");
const filterMonthInput = document.getElementById("filter-month");
const clearFiltersBtn = document.getElementById("clear-filters-btn");

// Default date to today
function getTodayISO() {
  return new Date().toISOString().split("T")[0];
}
txDateInput.value = getTodayISO();

// ============================================================================
// UTILITIES
// ============================================================================
const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatINR(value) {
  return inrFormatter.format(Number(value) || 0);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function showStatus(element, message, type = "error") {
  element.textContent = message;
  element.className = `status-msg ${type}`;
  element.classList.remove("hidden");
}

function hideStatus(element) {
  element.classList.add("hidden");
}

// ============================================================================
// AUTHENTICATION
// ============================================================================
toggleAuthModeBtn.addEventListener("click", () => {
  isSignUpMode = !isSignUpMode;
  hideStatus(authMessage);

  if (isSignUpMode) {
    authTitle.textContent = "Create Account";
    authSubtitle.textContent = "Start syncing your transactions securely.";
    authSubmitBtn.textContent = "Sign Up";
    authSwitchText.textContent = "Already have an account?";
    toggleAuthModeBtn.textContent = "Sign In";
  } else {
    authTitle.textContent = "Sign In";
    authSubtitle.textContent = "Track your income and expenses across devices.";
    authSubmitBtn.textContent = "Sign In";
    authSwitchText.textContent = "Don't have an account?";
    toggleAuthModeBtn.textContent = "Create Account";
  }
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!db) return;

  hideStatus(authMessage);
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value;

  authSubmitBtn.disabled = true;

  try {
    if (isSignUpMode) {
      const { data, error } = await db.auth.signUp({ email, password });
      if (error) throw error;

      if (data.user && !data.session) {
        showStatus(
          authMessage,
          "Account created. Check your inbox to verify your email before signing in.",
          "success"
        );
      }
    } else {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) {
    showStatus(authMessage, err.message || "Authentication failed.", "error");
  } finally {
    authSubmitBtn.disabled = false;
  }
});

logoutBtn.addEventListener("click", async () => {
  if (!db) return;
  await db.auth.signOut();
});

if (db) {
  db.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      authSection.classList.add("hidden");
      dashboardSection.classList.remove("hidden");
      userEmailDisplay.textContent = session.user.email;
      fetchTransactions();
    } else {
      dashboardSection.classList.add("hidden");
      authSection.classList.remove("hidden");
      allTransactions = [];
    }
  });
}

// ============================================================================
// DATABASE CRUD OPERATIONS
// ============================================================================
async function fetchTransactions() {
  if (!db) return;
  transactionListEl.innerHTML = `<p class="muted">Loading transactions...</p>`;

  const { data, error } = await db
    .from("transactions")
    .select("*")
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    transactionListEl.innerHTML = `<p class="expense-text">Failed to load data: ${escapeHtml(
      error.message
    )}</p>`;
    return;
  }

  allTransactions = data || [];
  renderDashboard();
}

transactionForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!db) return;

  hideStatus(formStatus);

  const editId = editTxIdInput.value;
  const type = document.querySelector('input[name="tx-type"]:checked').value;
  const description = txDescriptionInput.value.trim();
  const amount = parseFloat(txAmountInput.value);
  const transaction_date = txDateInput.value;
  const category = txCategorySelect.value;

  if (!description || isNaN(amount) || amount <= 0) {
    showStatus(formStatus, "Enter a valid description and positive amount.", "error");
    return;
  }

  txSubmitBtn.disabled = true;

  try {
    if (editId) {
      const { error } = await db
        .from("transactions")
        .update({ type, description, amount, transaction_date, category })
        .eq("id", editId);

      if (error) throw error;
      resetFormMode();
      showStatus(formStatus, "Transaction updated.", "success");
    } else {
      const { error } = await db
        .from("transactions")
        .insert([{ type, description, amount, transaction_date, category }]);

      if (error) throw error;
      transactionForm.reset();
      txDateInput.value = getTodayISO();
      document.getElementById("tx-type-expense").checked = true;
      showStatus(formStatus, "Transaction saved.", "success");
    }

    await fetchTransactions();
    setTimeout(() => hideStatus(formStatus), 2500);
  } catch (err) {
    showStatus(formStatus, err.message || "Could not save transaction.", "error");
  } finally {
    txSubmitBtn.disabled = false;
  }
});

function startEditTransaction(id) {
  const tx = allTransactions.find((item) => item.id === id);
  if (!tx) return;

  editTxIdInput.value = tx.id;
  txDescriptionInput.value = tx.description;
  txAmountInput.value = tx.amount;
  txDateInput.value = tx.transaction_date;
  txCategorySelect.value = tx.category;

  if (tx.type === "income") {
    document.getElementById("tx-type-income").checked = true;
  } else {
    document.getElementById("tx-type-expense").checked = true;
  }

  formHeading.textContent = "Edit Transaction";
  txSubmitBtn.textContent = "Update Transaction";
  cancelEditBtn.classList.remove("hidden");
  hideStatus(formStatus);
  transactionForm.scrollIntoView({ behavior: "smooth" });
}

function resetFormMode() {
  editTxIdInput.value = "";
  transactionForm.reset();
  txDateInput.value = getTodayISO();
  document.getElementById("tx-type-expense").checked = true;
  formHeading.textContent = "Add Transaction";
  txSubmitBtn.textContent = "Add Transaction";
  cancelEditBtn.classList.add("hidden");
}

cancelEditBtn.addEventListener("click", () => {
  resetFormMode();
  hideStatus(formStatus);
});

async function deleteTransaction(id) {
  if (!db) return;
  if (!confirm("Delete this transaction?")) return;

  const { error } = await db.from("transactions").delete().eq("id", id);

  if (error) {
    alert("Error deleting transaction: " + error.message);
    return;
  }

  if (editTxIdInput.value === id) {
    resetFormMode();
  }

  await fetchTransactions();
}

// ============================================================================
// FILTERING & RENDERING
// ============================================================================
function getFilteredTransactions() {
  const searchQuery = filterSearchInput.value.trim().toLowerCase();
  const typeFilter = filterTypeSelect.value;
  const categoryFilter = filterCategorySelect.value;
  const monthFilter = filterMonthInput.value; // Format: YYYY-MM

  return allTransactions.filter((tx) => {
    const matchesSearch =
      !searchQuery || tx.description.toLowerCase().includes(searchQuery);
    const matchesType = typeFilter === "all" || tx.type === typeFilter;
    const matchesCategory =
      categoryFilter === "all" || tx.category === categoryFilter;
    const matchesMonth =
      !monthFilter || tx.transaction_date.startsWith(monthFilter);

    return matchesSearch && matchesType && matchesCategory && matchesMonth;
  });
}

function renderDashboard() {
  const filtered = getFilteredTransactions();

  // 1. Summary Totals (calculated from active filtered view)
  let income = 0;
  let expense = 0;

  filtered.forEach((tx) => {
    const val = Number(tx.amount);
    if (tx.type === "income") income += val;
    else expense += val;
  });

  const balance = income - expense;

  totalBalanceEl.textContent = formatINR(balance);
  totalBalanceEl.className = `amount ${balance < 0 ? "expense-text" : ""}`;
  totalIncomeEl.textContent = formatINR(income);
  totalExpenseEl.textContent = formatINR(expense);

  // 2. Transaction History List
  txCountEl.textContent = `${filtered.length} ${
    filtered.length === 1 ? "item" : "items"
  }`;

  if (filtered.length === 0) {
    transactionListEl.innerHTML = `<p class="muted">No matching transactions found.</p>`;
  } else {
    transactionListEl.innerHTML = filtered
      .map((tx) => {
        const isIncome = tx.type === "income";
        const sign = isIncome ? "+" : "-";
        const amountClass = isIncome ? "income-text" : "expense-text";

        return `
          <div class="tx-item">
            <div class="tx-info">
              <div class="tx-desc">${escapeHtml(tx.description)}</div>
              <div class="tx-meta">
                <span class="cat-pill">${escapeHtml(tx.category)}</span>
                <span>${escapeHtml(tx.transaction_date)}</span>
              </div>
            </div>
            <div class="tx-right">
              <span class="tx-amount ${amountClass}">${sign}${formatINR(tx.amount)}</span>
              <div class="icon-actions">
                <button type="button" class="icon-btn" onclick="startEditTransaction('${tx.id}')">Edit</button>
                <button type="button" class="icon-btn delete" onclick="deleteTransaction('${tx.id}')">Delete</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  // 3. Category Expense Breakdown
  renderBreakdown(filtered, expense);
}

function renderBreakdown(transactions, totalExpense) {
  const expensesOnly = transactions.filter((tx) => tx.type === "expense");

  if (expensesOnly.length === 0 || totalExpense <= 0) {
    categoryBreakdownEl.innerHTML = `<p class="muted small">No expenses in the current view.</p>`;
    return;
  }

  const totalsByCategory = {};
  expensesOnly.forEach((tx) => {
    totalsByCategory[tx.category] =
      (totalsByCategory[tx.category] || 0) + Number(tx.amount);
  });

  const sortedCategories = Object.entries(totalsByCategory).sort(
    (a, b) => b[1] - a[1]
  );

  categoryBreakdownEl.innerHTML = sortedCategories
    .map(([category, amount]) => {
      const pct = Math.round((amount / totalExpense) * 100);
      return `
        <div>
          <div class="breakdown-item-header">
            <span><strong>${escapeHtml(category)}</strong> (${pct}%)</span>
            <span>${formatINR(amount)}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

// Filter listeners
[filterSearchInput, filterTypeSelect, filterCategorySelect, filterMonthInput].forEach(
  (el) => el.addEventListener("input", renderDashboard)
);

clearFiltersBtn.addEventListener("click", () => {
  filterSearchInput.value = "";
  filterTypeSelect.value = "all";
  filterCategorySelect.value = "all";
  filterMonthInput.value = "";
  renderDashboard();
});

// ============================================================================
// CSV EXPORT
// ============================================================================
exportCsvBtn.addEventListener("click", () => {
  const rows = getFilteredTransactions();
  if (rows.length === 0) {
    alert("No transactions to export.");
    return;
  }

  const headers = ["Date", "Description", "Type", "Category", "Amount (INR)"];
  const csvLines = [
    headers.join(","),
    ...rows.map((tx) =>
      [
        tx.transaction_date,
        `"${tx.description.replace(/"/g, '""')}"`,
        tx.type,
        `"${tx.category.replace(/"/g, '""')}"`,
        Number(tx.amount).toFixed(2),
      ].join(",")
    ),
  ];

  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `money-tracker-${getTodayISO()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});