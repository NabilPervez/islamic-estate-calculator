import { useState, useEffect, useRef, useCallback } from "react";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";

// ─────────────────────────────────────────────
// DESIGN TOKENS
// ─────────────────────────────────────────────
const COLORS = {
  debts:      "#c9a96e",
  wasiyyah:   "#6b8f71",
  husband:    "#4a7c9e",
  wife:       "#7b6ea6",
  son:        "#3d7a6e",
  daughter:   "#c47c5a",
  father:     "#5b7fa6",
  mother:     "#9e6b8a",
  mSibling:   "#7a9e6b",
  pSibling:   "#9e8a4a",
  fSibling:   "#6b8a9e",
  remainder:  "#b5bfba",
};

const HEIR_COLORS = [
  "#4a7c9e","#6b8f71","#c47c5a","#9e6b8a","#7b6ea6",
  "#3d7a6e","#5b7fa6","#9e8a4a","#7a9e6b","#6b8a9e",
  "#c9a96e","#8a6b9e","#6e9e8a","#9e6b6b","#4a8a7c",
];

const CURRENCY_SYMBOLS = {
  USD: "$", GBP: "£", EUR: "€", SAR: "﷼", AED: "د.إ", CAD: "C$", AUD: "A$",
};

// ─────────────────────────────────────────────
// CALCULATION ENGINE
// ─────────────────────────────────────────────
function calcEstate({ totalAssets, totalDebts, wasiyyahAmount, family }) {
  const netEstate = Math.max(0, totalAssets - totalDebts);
  const maxWasiyyah = netEstate / 3;
  const wasiyyah = Math.min(wasiyyahAmount, maxWasiyyah);
  const distributable = Math.max(0, netEstate - wasiyyah);

  const {
    fatherAlive, motherAlive,
    numHusbands, numWives,
    numSons, numDaughters,
    numMaternalSiblings, numFullBrothers, numFullSisters, numPaternalBrothers, numPaternalSisters,
  } = family;

  const hasChildren = numSons > 0 || numDaughters > 0;
  const hasParents = fatherAlive || motherAlive;
  const hasSiblings = numMaternalSiblings > 0 || numFullBrothers > 0 || numFullSisters > 0 || numPaternalBrothers > 0 || numPaternalSisters > 0;

  // Build heirs with fractions
  let heirs = [];

  // ── Spouse ──
  if (numHusbands > 0) {
    const frac = hasChildren ? 1 / 4 : 1 / 2;
    heirs.push({ key: "husband", label: `Husband`, fraction: frac / numHusbands, count: numHusbands, color: COLORS.husband });
  }
  if (numWives > 0) {
    const totalWifeFrac = hasChildren ? 1 / 8 : 1 / 4;
    heirs.push({ key: "wife", label: `Wife${numWives > 1 ? " (each)" : ""}`, fraction: totalWifeFrac / numWives, count: numWives, color: COLORS.wife });
  }

  // ── Parents ──
  if (fatherAlive) {
    if (hasChildren) {
      heirs.push({ key: "father", label: "Father", fraction: 1 / 6, count: 1, color: COLORS.father });
    } else {
      // Father gets residue after mother and spouses — handled post-normalization; assign residue placeholder
      heirs.push({ key: "father", label: "Father", fraction: null, residue: true, count: 1, color: COLORS.father });
    }
  }
  if (motherAlive) {
    if (hasChildren) {
      heirs.push({ key: "mother", label: "Mother", fraction: 1 / 6, count: 1, color: COLORS.mother });
    } else if (hasSiblings) {
      heirs.push({ key: "mother", label: "Mother", fraction: 1 / 6, count: 1, color: COLORS.mother });
    } else {
      heirs.push({ key: "mother", label: "Mother", fraction: 1 / 3, count: 1, color: COLORS.mother });
    }
  }

  // ── Children ──
  if (hasChildren) {
    if (numSons > 0 && numDaughters > 0) {
      // Asabah: sons and daughters share residue (2:1). Mark as residue group
      const totalUnits = numSons * 2 + numDaughters * 1;
      for (let i = 0; i < numSons; i++) {
        heirs.push({ key: `son_${i}`, label: `Son ${numSons > 1 ? i + 1 : ""}`.trim(), fraction: null, residue: true, residueUnits: 2, totalUnits, groupKey: "children", color: COLORS.son });
      }
      for (let i = 0; i < numDaughters; i++) {
        heirs.push({ key: `daughter_${i}`, label: `Daughter ${numDaughters > 1 ? i + 1 : ""}`.trim(), fraction: null, residue: true, residueUnits: 1, totalUnits, groupKey: "children", color: COLORS.daughter });
      }
    } else if (numSons > 0) {
      // Sons only → residue
      for (let i = 0; i < numSons; i++) {
        heirs.push({ key: `son_${i}`, label: `Son ${numSons > 1 ? i + 1 : ""}`.trim(), fraction: null, residue: true, residueUnits: 1, totalUnits: numSons, groupKey: "children", color: COLORS.son });
      }
    } else {
      // Daughters only
      const totalDaughterFrac = numDaughters >= 2 ? 2 / 3 : 1 / 2;
      for (let i = 0; i < numDaughters; i++) {
        heirs.push({ key: `daughter_${i}`, label: `Daughter ${numDaughters > 1 ? i + 1 : ""}`.trim(), fraction: totalDaughterFrac / numDaughters, count: 1, color: COLORS.daughter });
      }
    }
  }

  // ── Siblings (only if no children and no father — kalalah-like) ──
  if (!hasChildren && !fatherAlive) {
    // Maternal siblings
    if (numMaternalSiblings > 0) {
      const totalFrac = numMaternalSiblings === 1 ? 1 / 6 : 1 / 3;
      for (let i = 0; i < numMaternalSiblings; i++) {
        heirs.push({ key: `mSib_${i}`, label: `Maternal Sibling ${numMaternalSiblings > 1 ? i + 1 : ""}`.trim(), fraction: totalFrac / numMaternalSiblings, count: 1, color: COLORS.mSibling });
      }
    }
    
    // Full Siblings
    if (numFullBrothers > 0) {
      // Asabah
      const totalUnits = numFullBrothers * 2 + numFullSisters * 1;
      for (let i = 0; i < numFullBrothers; i++) {
        heirs.push({ key: `fBro_${i}`, label: `Full Brother ${numFullBrothers > 1 ? i + 1 : ""}`.trim(), fraction: null, residue: true, residueUnits: 2, totalUnits, groupKey: "fullSiblings", color: COLORS.fSibling });
      }
      for (let i = 0; i < numFullSisters; i++) {
        heirs.push({ key: `fSis_${i}`, label: `Full Sister ${numFullSisters > 1 ? i + 1 : ""}`.trim(), fraction: null, residue: true, residueUnits: 1, totalUnits, groupKey: "fullSiblings", color: COLORS.fSibling });
      }
    } else if (numFullSisters > 0) {
      // Fixed fractions
      const totalFrac = numFullSisters === 1 ? 1 / 2 : 2 / 3;
      for (let i = 0; i < numFullSisters; i++) {
        heirs.push({ key: `fSis_${i}`, label: `Full Sister ${numFullSisters > 1 ? i + 1 : ""}`.trim(), fraction: totalFrac / numFullSisters, count: 1, color: COLORS.fSibling });
      }
    }

    // Paternal Siblings (only if no full siblings)
    if (numFullBrothers === 0 && numFullSisters === 0) {
      if (numPaternalBrothers > 0) {
        const totalUnits = numPaternalBrothers * 2 + numPaternalSisters * 1;
        for (let i = 0; i < numPaternalBrothers; i++) {
          heirs.push({ key: `pBro_${i}`, label: `Paternal Brother ${numPaternalBrothers > 1 ? i + 1 : ""}`.trim(), fraction: null, residue: true, residueUnits: 2, totalUnits, groupKey: "patSiblings", color: COLORS.pSibling });
        }
        for (let i = 0; i < numPaternalSisters; i++) {
          heirs.push({ key: `pSis_${i}`, label: `Paternal Sister ${numPaternalSisters > 1 ? i + 1 : ""}`.trim(), fraction: null, residue: true, residueUnits: 1, totalUnits, groupKey: "patSiblings", color: COLORS.pSibling });
        }
      } else if (numPaternalSisters > 0) {
        const totalFrac = numPaternalSisters === 1 ? 1 / 2 : 2 / 3;
        for (let i = 0; i < numPaternalSisters; i++) {
          heirs.push({ key: `pSis_${i}`, label: `Paternal Sister ${numPaternalSisters > 1 ? i + 1 : ""}`.trim(), fraction: totalFrac / numPaternalSisters, count: 1, color: COLORS.pSibling });
        }
      }
    }
  }

  // ── Resolve fractions ──
  // First pass: sum fixed fractions
  const fixedSum = heirs.filter(h => h.fraction !== null).reduce((s, h) => s + h.fraction, 0);
  const residuePool = Math.max(0, 1 - fixedSum);

  // Assign residue
  heirs = heirs.map(h => {
    if (!h.residue) return h;
    if (h.groupKey === "children" || h.groupKey === "fullSiblings" || h.groupKey === "patSiblings") {
      return { ...h, fraction: (residuePool * h.residueUnits) / h.totalUnits };
    }
    // Father gets all residue
    if (h.key === "father") {
      return { ...h, fraction: residuePool };
    }
    return { ...h, fraction: 0 };
  });

  // ── Normalize (Awl / Radd) ──
  const totalFrac = heirs.reduce((s, h) => s + (h.fraction || 0), 0);
  if (totalFrac > 0) {
    heirs = heirs.map(h => ({ ...h, fraction: h.fraction / totalFrac }));
  }

  // Compute amounts
  heirs = heirs.map((h, i) => ({
    ...h,
    amount: distributable * h.fraction,
    color: h.color || HEIR_COLORS[i % HEIR_COLORS.length],
  }));

  return {
    netEstate,
    maxWasiyyah,
    wasiyyah,
    distributable,
    heirs,
    fixedSumOriginal: fixedSum,
    normalised: Math.abs(totalFrac - 1) > 0.001,
    normalisationType: totalFrac > 1 ? "awl" : totalFrac < 0.9999 ? "radd" : "exact",
  };
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function fmt(n, symbol = "$") {
  return `${symbol}${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}
function fmtFrac(f) {
  // Approximate to nearest nice fraction
  const fracs = [[1,2],[1,3],[2,3],[1,4],[3,4],[1,6],[5,6],[1,8],[7,8],[1,9],[2,9]];
  for (const [n,d] of fracs) {
    if (Math.abs(f - n/d) < 0.005) return `${n}/${d}`;
  }
  return `${(f * 100).toFixed(1)}%`;
}

// ─────────────────────────────────────────────
// COMPONENTS
// ─────────────────────────────────────────────
function NumInput({ label, value, onChange, prefix, hint, warning }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--label)", marginBottom: 6 }}>{label}</label>
      {hint && <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 6, marginTop: 0 }}>{hint}</p>}
      <div style={{ display: "flex", alignItems: "center", background: "var(--input-bg)", border: "1.5px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
        {prefix && <span style={{ padding: "0 10px", color: "var(--muted)", fontSize: 15, borderRight: "1px solid var(--border)" }}>{prefix}</span>}
        <input
          type="number"
          min={0}
          value={value || ""}
          onChange={e => onChange(parseFloat(e.target.value) || 0)}
          style={{ flex: 1, border: "none", outline: "none", padding: "10px 12px", fontSize: 15, background: "transparent", color: "var(--text)", fontFamily: "inherit" }}
        />
      </div>
      {warning && <p style={{ fontSize: 12, color: "#c47c5a", marginTop: 5, marginBottom: 0 }}>{warning}</p>}
    </div>
  );
}

function CheckRow({ label, checked, onChange }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, cursor: "pointer" }}>
      <div onClick={() => onChange(!checked)} style={{
        width: 20, height: 20, borderRadius: 5, border: "2px solid var(--accent)",
        background: checked ? "var(--accent)" : "transparent",
        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        transition: "background 0.15s",
      }}>
        {checked && <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4L4 7.5L10 1" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
      </div>
      <span style={{ fontSize: 14, color: "var(--text)" }}>{label}</span>
    </label>
  );
}

function DropRow({ label, value, onChange, max = 10 }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
      <span style={{ fontSize: 14, color: "var(--text)" }}>{label}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button onClick={() => onChange(Math.max(0, value - 1))} style={{ width: 28, height: 28, borderRadius: 6, border: "1.5px solid var(--border)", background: "var(--input-bg)", cursor: "pointer", color: "var(--text)", fontSize: 16, lineHeight: 1 }}>−</button>
        <span style={{ minWidth: 20, textAlign: "center", fontWeight: 700, color: "var(--accent)", fontFamily: "var(--font-serif)", fontSize: 16 }}>{value}</span>
        <button onClick={() => onChange(Math.min(max, value + 1))} style={{ width: 28, height: 28, borderRadius: 6, border: "1.5px solid var(--border)", background: "var(--input-bg)", cursor: "pointer", color: "var(--text)", fontSize: 16, lineHeight: 1 }}>+</button>
      </div>
    </div>
  );
}

function Section({ title, subtitle, children }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <div style={{ borderLeft: "3px solid var(--accent)", paddingLeft: 12, marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--accent)", fontFamily: "var(--font-sans)" }}>{title}</h3>
        {subtitle && <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--muted)" }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

const CustomTooltip = ({ active, payload, currencySymbol }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "var(--text)", boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }}>
      <div style={{ fontWeight: 700 }}>{d.label || d.name}</div>
      {d.fraction !== undefined && <div style={{ color: "var(--muted)", fontSize: 12 }}>{fmtFrac(d.fraction)} of distributable</div>}
      <div style={{ color: "var(--accent)", fontWeight: 700, fontFamily: "var(--font-serif)", fontSize: 15 }}>{fmt(d.amount || d.value, currencySymbol)}</div>
    </div>
  );
};

// ─────────────────────────────────────────────
// WELCOME MODAL
// ─────────────────────────────────────────────
function WelcomeModal({ onClose, dark }) {
  const steps = [
    { n: "1", title: "Enter Estate & Debts", desc: "Input your total assets and all liabilities. We calculate the Net Estate automatically." },
    { n: "2", title: "Set Your Wasiyyah", desc: "Specify bequests (charity, non-heirs). Capped at ⅓ of the Net Estate per Islamic law." },
    { n: "3", title: "Define Your Family Tree", desc: "Toggle which relatives survive you. The calculator identifies valid Fara'id heirs." },
    { n: "4", title: "See Instant Results", desc: "Watch the charts and table recalculate in real time as you adjust any input." },
  ];
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ background: "var(--card)", borderRadius: 18, maxWidth: 480, width: "100%", padding: 36, boxShadow: "0 24px 60px rgba(0,0,0,0.25)", position: "relative" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>☽</div>
          <h2 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: 24, color: "var(--text)" }}>Islamic Estate Calculator</h2>
          <p style={{ margin: "8px 0 0", color: "var(--muted)", fontSize: 14 }}>Understand your Wasiyyah & Fara'id — simply and visually.</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {steps.map(s => (
            <div key={s.n} style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--accent)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 14, flexShrink: 0, fontFamily: "var(--font-serif)" }}>{s.n}</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text)" }}>{s.title}</div>
                <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 8, padding: "12px 16px", background: "var(--note-bg)", borderRadius: 10, fontSize: 12, color: "var(--muted)", marginTop: 20 }}>
          <strong style={{ color: "var(--text)" }}>Privacy notice:</strong> All calculations happen entirely in your browser. No financial or family data is ever transmitted or stored.
        </div>
        <button onClick={onClose} style={{ marginTop: 22, width: "100%", padding: "13px", background: "var(--accent)", color: "#fff", border: "none", borderRadius: 10, fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: "var(--font-serif)", letterSpacing: "0.02em" }}>
          Begin Calculating
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// HOW IT WORKS MODAL
// ─────────────────────────────────────────────
function HowItWorksModal({ onClose }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, overflowY: "auto" }}>
      <div style={{ background: "var(--card)", borderRadius: 18, maxWidth: 520, width: "100%", padding: 36, boxShadow: "0 24px 60px rgba(0,0,0,0.25)", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: 22, color: "var(--text)" }}>How It Works</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "var(--muted)" }}>×</button>
        </div>
        {[
          { title: "Order of Operations", body: "Before heirs receive anything, debts and funeral expenses are settled first. Then the Wasiyyah (bequest) is deducted — capped at ⅓ of the net estate. The remaining pool (at least ⅔) is the Fara'id pool." },
          { title: "Fixed Shares (Fara'id)", body: "The Quran assigns specific fractions in Surah An-Nisa (4:11–12, 4:176): ½, ¼, ⅛, ⅔, ⅓, ⅙. These are the starting points for each heir's entitlement." },
          { title: "Awl (Proportional Reduction)", body: "If the fixed fractions total more than 100%, each share is reduced proportionally so they sum to exactly 100%. This is Awl." },
          { title: "Radd (Proportional Return)", body: "If fractions total less than 100% (no residuary heir like a son or father), the surplus is returned to the fixed-share heirs proportionally. This is Radd." },
          { title: "Residue Heirs (Asabah)", body: "Sons, fathers, and full/paternal brothers are Asabah — they inherit whatever remains after all fixed shares are distributed. Sons and daughters share in a 2:1 ratio per Islamic law." },
          { title: "Kalalah (No Descendants)", body: "If the deceased leaves no children or father, siblings may inherit. Maternal siblings share ⅙ (one) or ⅓ (two+) equally. Full/paternal siblings share the remainder." },
        ].map(s => (
          <div key={s.title} style={{ marginBottom: 20 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "var(--accent)", marginBottom: 6 }}>{s.title}</div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.7 }}>{s.body}</p>
          </div>
        ))}
        <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 20, fontStyle: "italic" }}>
          This calculator is for educational purposes only. For binding legal or religious rulings, please consult a qualified Islamic scholar.
        </p>
        <button onClick={onClose} style={{ marginTop: 8, width: "100%", padding: "12px", background: "var(--accent)", color: "#fff", border: "none", borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-serif)" }}>
          Close
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// MAIN APP
// ─────────────────────────────────────────────
export default function App() {
  const [dark, setDark] = useState(false);
  const [currency, setCurrency] = useState("USD");
  const [showWelcome, setShowWelcome] = useState(true);
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const [totalAssets, setTotalAssets] = useState(500000);
  const [totalDebts, setTotalDebts] = useState(50000);
  const [wasiyyahAmount, setWasiyyahAmount] = useState(0);

  const [fatherAlive, setFatherAlive] = useState(false);
  const [motherAlive, setMotherAlive] = useState(false);
  const [numHusbands, setNumHusbands] = useState(0);
  const [numWives, setNumWives] = useState(1);
  const [numSons, setNumSons] = useState(2);
  const [numDaughters, setNumDaughters] = useState(1);
  const [numMaternalSiblings, setNumMaternalSiblings] = useState(0);
  const [numFullBrothers, setNumFullBrothers] = useState(0);
  const [numFullSisters, setNumFullSisters] = useState(0);
  const [numPaternalBrothers, setNumPaternalBrothers] = useState(0);
  const [numPaternalSisters, setNumPaternalSisters] = useState(0);

  const hasChildren = numSons > 0 || numDaughters > 0;
  const hasParents = fatherAlive || motherAlive;
  const showSiblings = !hasChildren && !fatherAlive;

  const family = { fatherAlive, motherAlive, numHusbands, numWives, numSons, numDaughters, numMaternalSiblings: showSiblings ? numMaternalSiblings : 0, numFullBrothers: showSiblings ? numFullBrothers : 0, numFullSisters: showSiblings ? numFullSisters : 0, numPaternalBrothers: showSiblings ? numPaternalBrothers : 0, numPaternalSisters: showSiblings ? numPaternalSisters : 0 };
  const result = calcEstate({ totalAssets, totalDebts, wasiyyahAmount, family });
  const cs = CURRENCY_SYMBOLS[currency] || "$";

  const isWasiyyahOver = wasiyyahAmount > result.maxWasiyyah;
  const hasHeirConflict = numHusbands > 0 && numWives > 0;

  const reset = () => {
    setTotalAssets(500000); setTotalDebts(50000); setWasiyyahAmount(0);
    setFatherAlive(false); setMotherAlive(false);
    setNumHusbands(0); setNumWives(1); setNumSons(2); setNumDaughters(1);
    setNumMaternalSiblings(0); setNumFullBrothers(0); setNumFullSisters(0); setNumPaternalBrothers(0); setNumPaternalSisters(0);
  };

  // Pie data
  const pieData = [
    { name: "Debts & Expenses", label: "Debts & Expenses", value: totalDebts, fraction: totalDebts / totalAssets, amount: totalDebts, color: COLORS.debts },
    ...(result.wasiyyah > 0 ? [{ name: "Wasiyyah", label: "Wasiyyah (Bequest)", value: result.wasiyyah, fraction: result.wasiyyah / totalAssets, amount: result.wasiyyah, color: COLORS.wasiyyah }] : []),
    ...result.heirs.map(h => ({ name: h.label, label: h.label, value: h.amount, fraction: h.fraction, amount: h.amount, color: h.color })),
  ].filter(d => d.value > 0);

  // CSS vars
  const cssVars = dark ? {
    "--bg": "#1a1c18",
    "--card": "#222620",
    "--border": "#333830",
    "--text": "#e8e4dc",
    "--muted": "#7a7e74",
    "--label": "#9a9e94",
    "--accent": "#b8975a",
    "--accent2": "#6b8f71",
    "--input-bg": "#1e2019",
    "--note-bg": "#1e2019",
    "--topbar": "#1e2019",
    "--font-serif": "'Playfair Display', Georgia, serif",
    "--font-sans": "'DM Sans', system-ui, sans-serif",
  } : {
    "--bg": "#f5f0e8",
    "--card": "#faf8f3",
    "--border": "#e0d9cc",
    "--text": "#2a2820",
    "--muted": "#8a8478",
    "--label": "#6a6458",
    "--accent": "#7a6040",
    "--accent2": "#4a7c5a",
    "--input-bg": "#f0ebe0",
    "--note-bg": "#eee9de",
    "--topbar": "#faf8f3",
    "--font-serif": "'Playfair Display', Georgia, serif",
    "--font-sans": "'DM Sans', system-ui, sans-serif",
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=DM+Sans:wght@300;400;500;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: var(--bg); color: var(--text); font-family: var(--font-sans); }
        input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; }
        input[type=number] { -moz-appearance: textfield; }
        ::-webkit-scrollbar { width: 6px; } ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }
        select { appearance: none; -webkit-appearance: none; cursor: pointer; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .fade-in { animation: fadeIn 0.4s ease forwards; }
        .recharts-tooltip-wrapper { z-index: 100; }
        @media (max-width: 768px) {
          .layout { flex-direction: column !important; }
          .viz-panel { position: fixed !important; bottom: 0 !important; top: auto !important; width: 100% !important; max-height: 50vh !important; border-top: 2px solid var(--border) !important; border-radius: 24px 24px 0 0 !important; overflow-y: auto; padding-top: 16px !important; box-shadow: 0 -10px 40px rgba(0,0,0,0.15) !important; z-index: 100 !important; }
          .input-panel { flex: none !important; width: 100% !important; padding: 20px 20px 52vh !important; border-right: none !important; }
        }
      `}</style>

      <div style={{ ...cssVars, minHeight: "100vh", background: "var(--bg)" }}>
        {showWelcome && <WelcomeModal onClose={() => setShowWelcome(false)} dark={dark} />}
        {showHowItWorks && <HowItWorksModal onClose={() => setShowHowItWorks(false)} />}

        {/* Topbar */}
        <div style={{ background: "var(--topbar)", borderBottom: "1.5px solid var(--border)", position: "sticky", top: 0, zIndex: 50, padding: "0 24px" }}>
          <div style={{ maxWidth: 1280, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", height: 58 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 20 }}>☽</span>
              <span style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: 17, color: "var(--text)", letterSpacing: "-0.01em" }}>Wasiyyah</span>
              <span style={{ fontFamily: "var(--font-sans)", fontWeight: 300, fontSize: 13, color: "var(--muted)", marginLeft: 2 }}>Estate Calculator</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button onClick={() => setShowHowItWorks(true)} style={{ background: "none", border: "none", fontSize: 13, color: "var(--muted)", cursor: "pointer", fontFamily: "var(--font-sans)", textDecoration: "underline", textUnderlineOffset: 3 }}>How it works</button>
              <select value={currency} onChange={e => setCurrency(e.target.value)} style={{ background: "var(--input-bg)", border: "1.5px solid var(--border)", color: "var(--text)", borderRadius: 7, padding: "5px 10px", fontSize: 13, fontFamily: "var(--font-sans)" }}>
                {Object.keys(CURRENCY_SYMBOLS).map(k => <option key={k} value={k}>{k}</option>)}
              </select>
              <button onClick={() => setDark(d => !d)} title="Toggle theme" style={{ width: 36, height: 36, borderRadius: 8, border: "1.5px solid var(--border)", background: "var(--input-bg)", cursor: "pointer", fontSize: 16 }}>
                {dark ? "☀️" : "🌙"}
              </button>
            </div>
          </div>
        </div>

        {/* Main Layout */}
        <div className="layout" style={{ display: "flex", maxWidth: 1280, margin: "0 auto", minHeight: "calc(100vh - 58px)" }}>

          {/* ── LEFT: Inputs ── */}
          <div className="input-panel fade-in" style={{ flex: "0 0 420px", padding: "28px 28px 40px", overflowY: "auto", borderRight: "1.5px solid var(--border)" }}>

            <Section title="Estate & Debts" subtitle="All amounts in the selected currency">
              <NumInput label="Total Assets" value={totalAssets} onChange={setTotalAssets} prefix={cs} hint="Cash, property, investments, savings" />
              <NumInput label="Funeral Expenses & Debts" value={totalDebts} onChange={setTotalDebts} prefix={cs} hint="Mortgages, personal loans, unpaid mahr, burial costs" />
              <div style={{ background: "var(--note-bg)", borderRadius: 10, padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "var(--muted)" }}>Net Estate</span>
                <span style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: 18, color: "var(--text)" }}>{fmt(result.netEstate, cs)}</span>
              </div>
            </Section>

            <Section title="Wasiyyah" subtitle="Discretionary bequest — capped at ⅓ of Net Estate">
              <NumInput
                label="Bequest Amount"
                value={wasiyyahAmount}
                onChange={setWasiyyahAmount}
                prefix={cs}
                hint={`Max allowed: ${fmt(result.maxWasiyyah, cs)}`}
                warning={isWasiyyahOver ? `⚠ Exceeds ⅓ limit — capped at ${fmt(result.maxWasiyyah, cs)}` : ""}
              />
            </Section>

            <Section title="Spouse(s)" subtitle="A deceased may have had either a husband or wives, not both">
              {hasHeirConflict && <p style={{ fontSize: 12, color: "#c47c5a", marginBottom: 12 }}>⚠ A person cannot have both a husband and wives simultaneously.</p>}
              <DropRow label="Husband" value={numHusbands} onChange={v => { setNumHusbands(v); if (v > 0) setNumWives(0); }} max={1} />
              <DropRow label="Wives" value={numWives} onChange={v => { setNumWives(v); if (v > 0) setNumHusbands(0); }} max={4} />
            </Section>

            <Section title="Parents">
              <CheckRow label="Father is alive" checked={fatherAlive} onChange={setFatherAlive} />
              <CheckRow label="Mother is alive" checked={motherAlive} onChange={setMotherAlive} />
            </Section>

            <Section title="Children" subtitle="Sons inherit 2× daughters' share (asabah with daughters)">
              <DropRow label="Sons" value={numSons} onChange={setNumSons} max={12} />
              <DropRow label="Daughters" value={numDaughters} onChange={setNumDaughters} max={12} />
            </Section>

            {showSiblings && (
              <Section title="Siblings" subtitle="Only applicable when there are no children and no father (Kalalah)">
                <DropRow label="Maternal Siblings" value={numMaternalSiblings} onChange={setNumMaternalSiblings} max={10} />
                <div style={{ padding: "10px 0", borderTop: "1px dashed var(--border)", marginTop: 8 }}>
                  <DropRow label="Full Brothers" value={numFullBrothers} onChange={setNumFullBrothers} max={10} />
                  <DropRow label="Full Sisters" value={numFullSisters} onChange={setNumFullSisters} max={10} />
                </div>
                {numFullBrothers === 0 && numFullSisters === 0 && (
                  <div style={{ padding: "10px 0", borderTop: "1px dashed var(--border)" }}>
                    <DropRow label="Paternal Brothers" value={numPaternalBrothers} onChange={setNumPaternalBrothers} max={10} />
                    <DropRow label="Paternal Sisters" value={numPaternalSisters} onChange={setNumPaternalSisters} max={10} />
                  </div>
                )}
              </Section>
            )}

            <button onClick={reset} style={{ width: "100%", padding: "12px", background: "none", color: "var(--muted)", border: "1.5px solid var(--border)", borderRadius: 10, cursor: "pointer", fontSize: 13, fontFamily: "var(--font-sans)", letterSpacing: "0.04em" }}>
              ↺ Reset Calculator
            </button>
          </div>

          {/* ── RIGHT: Visualization ── */}
          <div className="viz-panel fade-in" style={{ flex: 1, position: "sticky", top: 58, height: "calc(100vh - 58px)", overflowY: "auto", padding: "28px 28px 40px", background: "var(--bg)" }}>

            {/* Summary strip */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24 }}>
              {[
                { label: "Net Estate", value: fmt(result.netEstate, cs) },
                { label: "Wasiyyah", value: fmt(result.wasiyyah, cs) },
                { label: "Distributable Pool", value: fmt(result.distributable, cs) },
              ].map(s => (
                <div key={s.label} style={{ background: "var(--card)", border: "1.5px solid var(--border)", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 6 }}>{s.label}</div>
                  <div style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: 18, color: "var(--text)" }}>{s.value}</div>
                </div>
              ))}
            </div>

            {result.normalised && (
              <div style={{ background: "var(--note-bg)", border: "1px solid var(--border)", borderRadius: 10, padding: "10px 14px", marginBottom: 20, fontSize: 12, color: "var(--muted)" }}>
                <strong style={{ color: "var(--text)" }}>{result.normalisationType === "awl" ? "Awl applied" : "Radd applied"}:</strong>{" "}
                {result.normalisationType === "awl"
                  ? "Fixed shares exceeded 100%, so all shares were proportionally reduced."
                  : "Fixed shares totaled less than 100%, so the surplus was returned to heirs proportionally."}
              </div>
            )}

            {result.heirs.length === 0 && (
              <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--muted)", fontSize: 14 }}>
                No heirs identified. Add family members to see the distribution.
              </div>
            )}

            {/* Pie Chart */}
            {pieData.length > 0 && (
              <div style={{ background: "var(--card)", border: "1.5px solid var(--border)", borderRadius: 16, padding: "20px 16px", marginBottom: 20 }}>
                <h4 style={{ fontFamily: "var(--font-serif)", fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 4 }}>Full Estate Breakdown</h4>
                <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16 }}>Includes debts, wasiyyah, and all heir shares</p>
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value" paddingAngle={2}>
                      {pieData.map((d, i) => <Cell key={i} fill={d.color} stroke="var(--card)" strokeWidth={2} />)}
                    </Pie>
                    <Tooltip content={<CustomTooltip currencySymbol={cs} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", justifyContent: "center", marginTop: 8 }}>
                  {pieData.map((d, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--muted)" }}>
                      <div style={{ width: 10, height: 10, borderRadius: 3, background: d.color, flexShrink: 0 }} />
                      {d.name}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bar Chart */}
            {result.heirs.length > 0 && (
              <div style={{ background: "var(--card)", border: "1.5px solid var(--border)", borderRadius: 16, padding: "20px 16px", marginBottom: 20 }}>
                <h4 style={{ fontFamily: "var(--font-serif)", fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 4 }}>Heir Amounts</h4>
                <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16 }}>Individual amount received from the distributable pool</p>
                <ResponsiveContainer width="100%" height={Math.max(160, result.heirs.length * 40)}>
                  <BarChart data={result.heirs.map(h => ({ ...h, name: h.label, value: h.amount }))} layout="vertical" margin={{ left: 0, right: 20 }}>
                    <XAxis type="number" tickFormatter={v => `${cs}${(v/1000).toFixed(0)}k`} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: "var(--text)" }} width={110} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip currencySymbol={cs} />} />
                    <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                      {result.heirs.map((h, i) => <Cell key={i} fill={h.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Breakdown Table */}
            {result.heirs.length > 0 && (
              <div style={{ background: "var(--card)", border: "1.5px solid var(--border)", borderRadius: 16, overflow: "hidden", marginBottom: 20 }}>
                <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
                  <h4 style={{ fontFamily: "var(--font-serif)", fontSize: 15, fontWeight: 700, color: "var(--text)", margin: 0 }}>Detailed Breakdown</h4>
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "var(--note-bg)" }}>
                      {["Heir", "Fraction", "Share %", "Amount"].map(h => (
                        <th key={h} style={{ padding: "10px 16px", textAlign: h === "Heir" ? "left" : "right", fontSize: 11, fontWeight: 600, color: "var(--muted)", letterSpacing: "0.06em", textTransform: "uppercase" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.heirs.map((h, i) => (
                      <tr key={h.key} style={{ borderTop: "1px solid var(--border)" }}>
                        <td style={{ padding: "11px 16px", display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ width: 10, height: 10, borderRadius: 3, background: h.color, flexShrink: 0 }} />
                          <span style={{ color: "var(--text)", fontWeight: 500 }}>{h.label}</span>
                        </td>
                        <td style={{ padding: "11px 16px", textAlign: "right", color: "var(--accent)", fontFamily: "var(--font-serif)", fontWeight: 600 }}>{fmtFrac(h.fraction)}</td>
                        <td style={{ padding: "11px 16px", textAlign: "right", color: "var(--muted)" }}>{(h.fraction * 100).toFixed(1)}%</td>
                        <td style={{ padding: "11px 16px", textAlign: "right", fontWeight: 700, color: "var(--text)", fontFamily: "var(--font-serif)" }}>{fmt(h.amount, cs)}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: "2px solid var(--border)", background: "var(--note-bg)" }}>
                      <td colSpan={2} style={{ padding: "11px 16px", fontWeight: 700, color: "var(--text)", fontSize: 13 }}>Total Distributed</td>
                      <td style={{ padding: "11px 16px", textAlign: "right", color: "var(--muted)", fontSize: 13 }}>100%</td>
                      <td style={{ padding: "11px 16px", textAlign: "right", fontWeight: 700, fontFamily: "var(--font-serif)", fontSize: 15, color: "var(--accent)" }}>{fmt(result.distributable, cs)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <p style={{ fontSize: 11, color: "var(--muted)", textAlign: "center", fontStyle: "italic", lineHeight: 1.6 }}>
              For educational purposes only. Consult a qualified Islamic scholar for binding rulings.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
