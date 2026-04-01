const expressionDisplay = document.getElementById("expressionDisplay");
const resultDisplay = document.getElementById("resultDisplay");
const themeToggle = document.getElementById("themeToggle");
const angleToggle = document.getElementById("angleToggle");
const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const historyToggle = document.getElementById("historyToggle");
const historyPanel = document.getElementById("historyPanel");

let expression = "";
let angleMode = localStorage.getItem("smartcalc-angle") || "DEG";
let history = JSON.parse(localStorage.getItem("smartcalc-history") || "[]");
let lastAnswer = Number(localStorage.getItem("smartcalc-last-answer") || "0");

const savedTheme = localStorage.getItem("smartcalc-theme") || "dark";
if (savedTheme === "light") {
  document.body.classList.add("light-theme");
}
updateThemeButton();
updateAngleButton();
renderHistory();
refreshDisplay();

function updateThemeButton() {
  const isLight = document.body.classList.contains("light-theme");
  themeToggle.textContent = isLight ? "☀ Light" : "🌙 Dark";
}

function updateAngleButton() {
  angleToggle.textContent = angleMode;
}

function saveState() {
  localStorage.setItem("smartcalc-history", JSON.stringify(history.slice(0, 20)));
  localStorage.setItem("smartcalc-last-answer", String(lastAnswer));
  localStorage.setItem("smartcalc-angle", angleMode);
}

function refreshDisplay(previewOverride = null) {
  expressionDisplay.textContent = expression || "0";

  if (!expression) {
    resultDisplay.textContent = "0";
    return;
  }

  if (previewOverride !== null) {
    resultDisplay.textContent = previewOverride;
    return;
  }

  try {
    const value = evaluateExpression(expression);
    resultDisplay.textContent = formatNumber(value);
  } catch {
    resultDisplay.textContent = "…";
  }
}

function appendValue(value) {
  expression += value;
  refreshDisplay();
}

function clearAll() {
  expression = "";
  refreshDisplay();
}

function backspace() {
  expression = expression.slice(0, -1);
  refreshDisplay();
}

function addToHistory(expr, result) {
  history.unshift({ expr, result });
  history = history.slice(0, 20);
  saveState();
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";

  if (!history.length) {
    historyList.innerHTML = '<div class="history-empty">No calculations yet</div>';
    return;
  }

  history.forEach((item) => {
    const row = document.createElement("button");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-expression">${escapeHtml(item.expr)}</div>
      <div class="history-result">${escapeHtml(item.result)}</div>
    `;
    row.addEventListener("click", () => {
      expression = item.expr;
      refreshDisplay();
      if (window.innerWidth <= 980) historyPanel.classList.remove("open");
    });
    historyList.appendChild(row);
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatNumber(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "Error";
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "-∞";
  const rounded = Number.parseFloat(value.toPrecision(12));
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function factorial(n) {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    throw new Error("Factorial supports non-negative integers only");
  }
  if (n > 170) throw new Error("Number too large");
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

function convertAngleIn(value) {
  return angleMode === "DEG" ? value * (Math.PI / 180) : value;
}

function convertAngleOut(value) {
  return angleMode === "DEG" ? value * (180 / Math.PI) : value;
}

function preprocess(expr) {
  let js = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "PI");

  js = js.replace(/(^|[^A-Za-z])e(?=[^A-Za-z]|$)/g, "$1E");

  js = js.replace(/(\d)(?=PI|E|[A-Za-z(])/g, "$1*");
  js = js.replace(/(PI|E|\))(?=\d|PI|E|[A-Za-z(])/g, "$1*");

  js = js.replace(/(\d+(?:\.\d+)?|PI|E|\)|\b[A-Za-z]+\([^()]*\))%/g, "percent($1)");

  const factorialPattern = /((?:[A-Za-z]+\([^()]*\))|(?:\([^()]*\))|(?:\d+(?:\.\d+)?)|(?:PI)|(?:E))!/g;
  while (factorialPattern.test(js)) {
    js = js.replace(factorialPattern, "fact($1)");
  }

  js = js.replace(/\^/g, "**");
  return js;
}

function evaluateExpression(expr) {
  const sanitized = expr.replace(/\s+/g, "");
  if (!/^[0-9+\-*/().,%!^A-Za-zπ×÷]+$/.test(sanitized)) {
    throw new Error("Invalid characters");
  }

  const jsExpr = preprocess(sanitized);

  const evaluator = new Function(
    "fact",
    "percent",
    "sin",
    "cos",
    "tan",
    "asin",
    "acos",
    "atan",
    "sqrt",
    "ln",
    "log",
    "abs",
    "PI",
    "E",
    `return (${jsExpr});`
  );

  const result = evaluator(
    factorial,
    (x) => x / 100,
    (x) => Math.sin(convertAngleIn(x)),
    (x) => Math.cos(convertAngleIn(x)),
    (x) => Math.tan(convertAngleIn(x)),
    (x) => convertAngleOut(Math.asin(x)),
    (x) => convertAngleOut(Math.acos(x)),
    (x) => convertAngleOut(Math.atan(x)),
    Math.sqrt,
    Math.log,
    Math.log10,
    Math.abs,
    Math.PI,
    Math.E
  );

  if (Number.isNaN(result)) throw new Error("Invalid expression");
  return result;
}

function calculate() {
  if (!expression) return;
  try {
    const result = evaluateExpression(expression);
    const formatted = formatNumber(result);
    addToHistory(expression, formatted);
    expression = formatted;
    lastAnswer = result;
    saveState();
    refreshDisplay(formatted);
  } catch (error) {
    refreshDisplay("Error");
  }
}

function toggleSign() {
  if (!expression) {
    expression = "-";
    refreshDisplay();
    return;
  }

  const match = expression.match(/([\d.]+|PI|E|\([^()]*\))$/);
  if (match) {
    const token = match[0];
    const start = match.index;
    expression = expression.slice(0, start) + `(-${token})`;
  } else {
    expression = `(-(${expression}))`;
  }
  refreshDisplay();
}

function squareCurrent() {
  if (!expression) return appendValue("^2");
  expression = `(${expression})^2`;
  refreshDisplay();
}

function reciprocalCurrent() {
  if (!expression) {
    appendValue("1/(");
    return;
  }
  expression = `1/(${expression})`;
  refreshDisplay();
}

function useAns() {
  appendValue(formatNumber(lastAnswer));
}

document.querySelectorAll(".btn").forEach((button) => {
  button.addEventListener("click", () => {
    const value = button.dataset.value;
    const action = button.dataset.action;

    if (value) return appendValue(value);

    switch (action) {
      case "clear":
        clearAll();
        break;
      case "backspace":
        backspace();
        break;
      case "equals":
        calculate();
        break;
      case "square":
        squareCurrent();
        break;
      case "reciprocal":
        reciprocalCurrent();
        break;
      case "ans":
        useAns();
        break;
      case "negate":
        toggleSign();
        break;
      default:
        break;
    }
  });
});

themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("light-theme");
  localStorage.setItem(
    "smartcalc-theme",
    document.body.classList.contains("light-theme") ? "light" : "dark"
  );
  updateThemeButton();
});

angleToggle.addEventListener("click", () => {
  angleMode = angleMode === "DEG" ? "RAD" : "DEG";
  updateAngleButton();
  saveState();
  refreshDisplay();
});

clearHistoryBtn.addEventListener("click", () => {
  history = [];
  saveState();
  renderHistory();
});

historyToggle?.addEventListener("click", () => {
  historyPanel.classList.toggle("open");
});

document.addEventListener("keydown", (event) => {
  const { key } = event;

  if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "l") return;

  if (/^[0-9]$/.test(key)) return appendValue(key);
  if (["+", "-", "/", "(", ")", ".", "%", "^"].includes(key)) return appendValue(key);
  if (key === "*") return appendValue("×");
  if (key === "Enter" || key === "=") {
    event.preventDefault();
    return calculate();
  }
  if (key === "Backspace") return backspace();
  if (key === "Delete" || key === "Escape") return clearAll();
  if (key.toLowerCase() === "p") return appendValue("π");
  if (key.toLowerCase() === "e") return appendValue("e");
  if (key === "!") return appendValue("!");
});
