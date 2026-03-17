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

  if (intStr !== "0") {
    const firstOne = intStr.indexOf("1");
    exponent = intStr.length - firstOne - 1;
    mantissa = intStr.slice(firstOne + 1) + fracStr;
  } else {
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
    exponent = -firstOne - 1;
    mantissa = fracStr.slice(firstOne + 1);
  }

  if (mantissa.length < mantissaBits) {
    mantissa = mantissa.padEnd(mantissaBits, "0");
  } else if (mantissa.length > mantissaBits) {
    mantissa = mantissa.slice(0, mantissaBits);
  }

  const asString = `${sign ? "-" : "+"}1.${mantissa} · 2^${exponent}`;

  return { sign, exponent, mantissaBits: mantissa, asString, isZero: false };
}

function fromNormalized({ sign, exponent, mantissaBits }) {
  if (mantissaBits.split("").every((c) => c === "0") && exponent === 0) {
    return 0;
  }

  const m = parseInt(`1${mantissaBits}`, 2);
  const value = m * 2 ** (exponent - mantissaBits.length);
  return sign ? -value : value;
}

function alignAndAdd(aNorm, bNorm, opCode) {
  if (aNorm.isZero && bNorm.isZero) {
    return {
      steps: "Обидва числа дорівнюють 0.\nРезультат: 0",
      resultNorm: normalizeBinary(0, aNorm.mantissaBits.length),
      exact: 0,
      approx: 0,
    };
  }

  const mBits = aNorm.mantissaBits.length;

  let signA = aNorm.sign;
  let signB = bNorm.sign;

  if (opCode === "pp") {
    signA = 0;
    signB = 0;
  } else if (opCode === "pn") {
    signA = 0;
    signB = 1;
  } else if (opCode === "np") {
    signA = 1;
    signB = 0;
  } else if (opCode === "nn") {
    signA = 1;
    signB = 1;
  }

  const mAint = parseInt(`1${aNorm.mantissaBits}`, 2);
  const mBint = parseInt(`1${bNorm.mantissaBits}`, 2);

  let expA = aNorm.exponent;
  let expB = bNorm.exponent;

  let steps = "";
  steps += "Вирівнювання порядків:\n";

  let MA = mAint;
  let MB = mBint;

  if (expA > expB) {
    const shift = expA - expB;
    steps += `  E_A = ${expA}, E_B = ${expB} → зсуваємо мантису B праворуч на ${shift} біт(и).\n`;
    MB >>= shift;
    expB = expA;
  } else if (expB > expA) {
    const shift = expB - expA;
    steps += `  E_B = ${expB}, E_A = ${expA} → зсуваємо мантису A праворуч на ${shift} біт(и).\n`;
    MA >>= shift;
    expA = expB;
  } else {
    steps += `  Порядки вже однакові: E = ${expA}.\n`;
  }

  const commonExp = expA;

  steps += "\nОперація над мантисами (у додатковому сенсі знаку):\n";
  steps += `  M_A = ${signA ? "-" : "+"}${MA.toString(2)}\n`;
  steps += `  M_B = ${signB ? "-" : "+"}${MB.toString(2)}\n`;

  const signedMA = signA ? -MA : MA;
  const signedMB = signB ? -MB : MB;

  const sumMant = signedMA + signedMB;
  steps += `  Сума мантис: M_sum = ${sumMant} (дес.) = ${sumMant.toString(2)} (дв.)\n`;

  if (sumMant === 0) {
    steps += "\nМантиса результату дорівнює 0 → результат 0.\n";
    const zeroNorm = normalizeBinary(0, mBits);
    return {
      steps,
      resultNorm: zeroNorm,
      exact: 0,
      approx: 0,
    };
  }

  let signR = sumMant < 0 ? 1 : 0;
  let mag = Math.abs(sumMant);

  let expR = commonExp;
  const fullBits = mag.toString(2);

  if (fullBits.length > mBits + 1) {
    const shift = fullBits.length - (mBits + 1);
    steps += `\nНормалізація: переповнення мантиси, зсуваємо праворуч на ${shift}.\n`;
    mag >>= shift;
    expR += shift;
  } else {
    const shift = (mBits + 1) - fullBits.length;
    if (shift > 0) {
      steps += `\nНормалізація: зсуваємо вліво на ${shift}, щоб отримати 1.x форму.\n`;
      mag <<= shift;
      expR -= shift;
    } else {
      steps += "\nНормалізація: довжина мантиси вже дорівнює m+1.\n";
    }
  }

  const magBin = mag.toString(2).padStart(mBits + 1, "0");
  const mantissaBits = magBin.slice(1, 1 + mBits);

  const norm = {
    sign: signR,
    exponent: expR,
    mantissaBits,
    asString: `${signR ? "-" : "+"}1.${mantissaBits} · 2^${expR}`,
    isZero: false,
  };

  steps += `\nНормалізована мантиса: 1.${mantissaBits}, порядок E = ${expR}.\n`;

  const exact = fromNormalized(aNorm) * (signA ? -1 : 1) / (aNorm.sign ? -1 : 1) + fromNormalized(bNorm) * (signB ? -1 : 1) / (bNorm.sign ? -1 : 1);
  const approx = fromNormalized(norm);

  return { steps, resultNorm: norm, exact, approx };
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

    document.getElementById("aBinary").textContent =
      `A₁₀ = ${formatNumber(aVal)}\n` +
      `A₂  = ${aBin}\n`;

    document.getElementById("bBinary").textContent =
      `B₁₀ = ${formatNumber(bVal)}\n` +
      `B₂  = ${bBin}\n`;

    document.getElementById("aNorm").textContent =
      `Знак: ${aNorm.sign}\n` +
      `Порядок E: ${aNorm.exponent}\n` +
      `Мантиса (m = ${mantissaBits}): ${aNorm.mantissaBits}\n` +
      `Нормалізована форма: ${aNorm.asString}`;

    document.getElementById("bNorm").textContent =
      `Знак: ${bNorm.sign}\n` +
      `Порядок E: ${bNorm.exponent}\n` +
      `Мантиса (m = ${mantissaBits}): ${bNorm.mantissaBits}\n` +
      `Нормалізована форма: ${bNorm.asString}`;

    window.__normA = aNorm;
    window.__normB = bNorm;
  } catch (err) {
    alert(err.message);
  }
}

function handleOperation(opCode) {
  try {
    const aNorm = window.__normA;
    const bNorm = window.__normB;
    if (!aNorm || !bNorm) {
      alert("Спочатку натисніть кнопку обчислення двійкового подання (розділ 1).");
      return;
    }

    const { steps, resultNorm, exact, approx } = alignAndAdd(aNorm, bNorm, opCode);

    let header = "";
    if (opCode === "pp") header = "(+A) + (+B)";
    else if (opCode === "pn") header = "(+A) + (-B)";
    else if (opCode === "np") header = "(-A) + (+B)";
    else if (opCode === "nn") header = "(-A) + (-B)";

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

