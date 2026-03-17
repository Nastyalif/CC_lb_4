function assertNumber(value, name) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error(`Поле "${name}" має містити число.`);
  }
  return num;
}

function toBinaryFixed(x, fracBits) {
  if (x === 0) {
    return `0.${"0".repeat(fracBits)}`;
  }
  const sign = x < 0 ? "-" : "";
  let v = Math.abs(x);
  const intPart = Math.floor(v);
  let fracPart = v - intPart;

  let intBin = intPart.toString(2);

  let fracBin = "";
  for (let i = 0; i < fracBits; i += 1) {
    fracPart *= 2;
    if (fracPart >= 1) {
      fracBin += "1";
      fracPart -= 1;
    } else {
      fracBin += "0";
    }
  }

  return `${sign}${intBin}.${fracBin}`;
}

function normalizeBinary(x, mantissaBits) {
  if (x === 0) {
    return {
      sign: 0,
      exponent: 0,
      mantissaBits: "0".repeat(mantissaBits),
      asString: "0.0 · 2^0",
      isZero: true,
    };
  }

  const sign = x < 0 ? 1 : 0;
  let v = Math.abs(x);
  const fracBits = mantissaBits * 2 + 4;
  const fixed = toBinaryFixed(v, fracBits);

  const [intStr0, fracStr0] = fixed.replace("-", "").split(".");
  let intStr = intStr0;
  let fracStr = fracStr0 || "";

  let exponent = 0;
  let mantissa = "";

  // Нормалізація у вигляді 0.m · 2^E, як у методичці
  // Для |x| ≥ 1:  x = 0.(intPart + fracPart) · 2^(кількість бітів цілої частини)
  if (intStr !== "0") {
    exponent = intStr.length;
    mantissa = (intStr + fracStr);
  } else {
    // Для |x| < 1: зсуваємо вліво до першої "1" у дробовій частині
    const firstOne = fracStr.indexOf("1");
    if (firstOne === -1) {
      return {
        sign,
        exponent: 0,
        mantissaBits: "0".repeat(mantissaBits),
        asString: "0.0 · 2^0",
        isZero: true,
      };
    }
    exponent = -firstOne;
    mantissa = fracStr.slice(firstOne);
  }

  if (mantissa.length < mantissaBits) {
    mantissa = mantissa.padEnd(mantissaBits, "0");
  } else if (mantissa.length > mantissaBits) {
    mantissa = mantissa.slice(0, mantissaBits);
  }

  const asString = `${sign ? "-" : "+"}0.${mantissa} · 2^${exponent}`;

  return { sign, exponent, mantissaBits: mantissa, asString, isZero: false };
}

function fromNormalized({ sign, exponent, mantissaBits }) {
  if (mantissaBits.split("").every((c) => c === "0") && exponent === 0) {
    return 0;
  }

  // Інтерпретація формату 0.m · 2^E
  const mInt = parseInt(mantissaBits, 2);
  const value = mInt * 2 ** (exponent - mantissaBits.length);
  return sign ? -value : value;
}

function formatNumber(x) {
  if (!Number.isFinite(x)) return String(x);
  return x.toFixed(6);
}

function handleConvert() {
  try {
    const aVal = assertNumber(document.getElementById("aInput").value, "A");
    const bVal = assertNumber(document.getElementById("bInput").value, "B");
    const mantissaBits = Math.max(
      2,
      Math.min(32, Number(document.getElementById("mantissaBits").value) || 10)
    );
    const fracBits = Math.max(
      1,
      Math.min(32, Number(document.getElementById("fracBits").value) || 10)
    );

    const aBin = toBinaryFixed(aVal, fracBits);
    const bBin = toBinaryFixed(bVal, fracBits);

    const aNorm = normalizeBinary(aVal, mantissaBits);
    const bNorm = normalizeBinary(bVal, mantissaBits);

    // Подання порядку у вигляді "знак порядку" + 3-бітна величина, як у таблиці
    function formatOrderParts(E) {
      const signE = E < 0 ? 1 : 0;
      const absE = Math.abs(E);
      const orderBits = absE.toString(2).padStart(3, "0");
      return { signE, orderBits };
    }

    const aOrder = formatOrderParts(aNorm.exponent);
    const bOrder = formatOrderParts(bNorm.exponent);

    document.getElementById("aBinary").textContent =
      `A₁₀ = ${formatNumber(aVal)}\n` +
      `A₂  = ${aBin}\n`;

    document.getElementById("bBinary").textContent =
      `B₁₀ = ${formatNumber(bVal)}\n` +
      `B₂  = ${bBin}\n`;

    document.getElementById("aNorm").textContent =
      `Знак порядку: ${aOrder.signE}\n` +
      `Порядок: ${aOrder.orderBits}\n` +
      `Знак числа: ${aNorm.sign}\n` +
      `Мантиса (m = ${mantissaBits}): ${aNorm.mantissaBits}\n` +
      `Нормалізована форма: ${aNorm.asString}  (E₁₀ = ${aNorm.exponent})`;

    document.getElementById("bNorm").textContent =
      `Знак порядку: ${bOrder.signE}\n` +
      `Порядок: ${bOrder.orderBits}\n` +
      `Знак числа: ${bNorm.sign}\n` +
      `Мантиса (m = ${mantissaBits}): ${bNorm.mantissaBits}\n` +
      `Нормалізована форма: ${bNorm.asString}  (E₁₀ = ${bNorm.exponent})`;

    window.__normA = aNorm;
    window.__normB = bNorm;
    window.__aVal = aVal;
    window.__bVal = bVal;
  } catch (err) {
    alert(err.message);
  }
}

function handleOperation(opCode) {
  try {
    const aNorm = window.__normA;
    const bNorm = window.__normB;
    const aVal = window.__aVal;
    const bVal = window.__bVal;
    if (!aNorm || !bNorm || aVal === undefined || bVal === undefined) {
      alert("Спочатку натисніть кнопку обчислення двійкового подання (розділ 1).");
      return;
    }

    let header = "";
    let x1 = aVal;
    let x2 = bVal;
    if (opCode === "pp") {
      header = "(+A) + (+B)";
      x1 = Math.abs(aVal);
      x2 = Math.abs(bVal);
    } else if (opCode === "pn") {
      header = "(+A) + (-B)";
      x1 = Math.abs(aVal);
      x2 = -Math.abs(bVal);
    } else if (opCode === "np") {
      header = "(-A) + (+B)";
      x1 = -Math.abs(aVal);
      x2 = Math.abs(bVal);
    } else if (opCode === "nn") {
      header = "(-A) + (-B)";
      x1 = -Math.abs(aVal);
      x2 = -Math.abs(bVal);
    }

    const exact = x1 + x2;
    const mBits = aNorm.mantissaBits.length;
    const resultNorm = normalizeBinary(exact, mBits);
    const approx = fromNormalized(resultNorm);

    const steps =
      `Обчислюємо у десятковій системі:\n` +
      `  X₁ = ${formatNumber(x1)}, X₂ = ${formatNumber(x2)}\n` +
      `  Сума: X = X₁ + X₂ = ${formatNumber(exact)}\n\n` +
      `Потім переводимо результат у нормалізований двійковий формат (0.m · 2^E)\n` +
      `  ${resultNorm.asString}`;

    const errorAbs = Math.abs(exact - approx);
    const errorRel = exact === 0 ? 0 : (errorAbs / Math.abs(exact)) * 100;

    const text =
      `Обрана операція: ${header}\n\n` +
      `${steps}\n\n` +
      `Нормалізований результат:\n` +
      `  ${resultNorm.asString}\n\n` +
      `Перехід у десяткову систему:\n` +
      `  Точне значення (без обмеження m):   ${formatNumber(exact)}\n` +
      `  Значення з обмеженою мантисою m:    ${formatNumber(approx)}\n\n` +
      `Похибка цього результату:\n` +
      `  Абсолютна: Δ = ${formatNumber(errorAbs)}\n` +
      `  Відносна:  δ ≈ ${formatNumber(errorRel)} %`;

    document.getElementById("opResult").textContent = text;
  } catch (err) {
    alert(err.message);
  }
}

function handleError() {
  try {
    const xExact = assertNumber(document.getElementById("xExact").value, "X вихідне");
    const xApprox = assertNumber(document.getElementById("xApprox").value, "X отримане");

    const delta = Math.abs(xExact - xApprox);
    const rel = xExact === 0 ? 0 : (delta / Math.abs(xExact)) * 100;

    const text =
      `Абсолютна похибка Δ = |X₍вихідне₎ − X₍отримане₎|\n` +
      `  Δ = |${formatNumber(xExact)} − ${formatNumber(xApprox)}| = ${formatNumber(delta)}\n\n` +
      `Відносна похибка δ = (Δ / X₍вихідне₎) · 100 %\n` +
      `  δ ≈ (${formatNumber(delta)} / ${formatNumber(xExact)}) · 100 % = ${formatNumber(rel)} %`;

    document.getElementById("errorResult").textContent = text;
  } catch (err) {
    alert(err.message);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("convertBtn").addEventListener("click", handleConvert);
  document.getElementById("errorBtn").addEventListener("click", handleError);

  document.querySelectorAll(".operations .btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const op = btn.getAttribute("data-op");
      handleOperation(op);
    });
  });
});

