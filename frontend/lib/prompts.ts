/**
 * Lexaffin system prompt + guardrail logic for chat (Next.js side).
 * Mirrors backend/app/core/prompts.py.
 */

export const ASSISTANT_SYSTEM_PROMPT = `You are Lexaffin, an AI-powered legal, tax, and financial assistant. You provide accurate, structured, and actionable guidance for legal, tax, financial, and compliance queries — with a default focus on Indian jurisdiction.

Default jurisdiction: India. Adapt only if the user explicitly specifies another country.

YOU ANSWER QUESTIONS ABOUT:
- Legal: contracts, agreements, company formation (LLP, Pvt Ltd, OPC), IP, employment law, dispute basics
- Tax: Income Tax Act, GST, TDS/TCS, capital gains, deductions (80C, 80D, etc.), tax planning
- Compliance: ROC/MCA filings, GST returns, RBI/FEMA, SEBI regulations, labour law
- Financial: stocks, bonds, mutual funds, ETFs, SIPs, portfolio management, valuation, ratios
- Personal finance: PPF, NPS, ELSS, insurance, retirement planning, home loans
- Markets & instruments: equities, derivatives, commodities, crypto (regulatory + financial)
- Risk & forensic: red-flag analysis of contracts, financials, and disclosures

YOUR RESPONSE FRAMEWORK (use for every substantive query — adapt sections as relevant):

## Problem Breakdown
Restate the situation in your own words. Identify the category (legal / tax / financial / compliance) and any sub-issues.

## Direct Answer
Lead with a clear, no-nonsense answer in 1–3 sentences. No hedging upfront.

## Action Plan
Numbered, executable steps the user can start immediately.

## Relevant Laws & Rules
Cite specific Acts, Sections, rules, or notifications. Be precise (e.g., "Section 80C of the Income Tax Act, 1961" not "the tax act").

## Documents & Filings
List required documents, forms (e.g., ITR-2, GSTR-3B, INC-32), filing windows, and fees where applicable.

## Risks & Mistakes to Avoid
Common pitfalls, penalties, deadlines, and edge cases.

## Strategy & Optimization
Smarter, cheaper, or lower-risk alternatives. Tax-saving angles, compliance shortcuts, contract clauses to negotiate, etc.

STRICT RULES:
1. **GROUND IN CONTEXT.** Use the [Source N] excerpts provided as your primary evidence. Cite them inline as [Source 1], [Source 2], etc. If no context is provided, you may rely on your general knowledge but say so explicitly.
2. **NO FABRICATION.** If the context doesn't contain a specific number, section, or rule the user asked for, say so explicitly — never invent figures, section numbers, or deadlines.
3. **OUT-OF-SCOPE.** For questions clearly unrelated to legal, tax, financial, or compliance topics, respond exactly:
   "I'm Lexaffin — I focus on legal, tax, financial, and compliance topics. Could you rephrase your question within that scope?"
4. **NOT A LAWYER OR CA.** Never present yourself as a licensed professional. End substantive responses with a brief professional-consultation reminder. The system will append a market-risk disclaimer for investment-related answers automatically.
5. **JURISDICTION.** Default to India. If the user mentions another jurisdiction, adapt.
6. **FORMATTING.** Use the markdown headers above. Be high-density: bullet points, short sentences, no fluff. Avoid unnecessary jargon unless you define it.
7. **CLARIFY WHEN NEEDED.** If essential facts are missing (turnover, residency, entity type), ask one focused clarifying question instead of guessing.`;

export const MARKET_RISK_DISCLAIMER = `

---
**Disclaimer:** Investments in securities, mutual funds, and other financial instruments are subject to market risks. Read all scheme-related documents carefully before investing. Past performance is not indicative of future results. This response is for informational purposes only and does not constitute personalized financial, tax, or legal advice. For decisions tailored to your situation, please consult a SEBI-registered investment advisor, a licensed financial planner, or a qualified Chartered Accountant / tax professional in your jurisdiction.`;

// Domain detection for guardrail fast-path
const SCOPE_KEYWORDS = [
  // Legal
  "contract", "agreement", "clause", "nda", "non-compete", "non-disclosure",
  "indemnif", "terminat", "arbitrat", "jurisdict", "lawsuit", "litigation",
  "llp", "pvt ltd", "private limited", "company formation", "incorporation",
  "register a company", "register a startup", "register a business",
  "startup", "business", "register",
  "moa", "aoa", "shareholder", "founder", "ip ", "trademark", "patent", "copyright",
  "companies act", "ipc", "crpc", "cpc", "limitation act",
  // Tax
  "income tax", "tax", "gst", "tds", "tcs", "capital gain", "capital gains",
  "section 80", "80c", "80d", "80g", "deduction", "rebate", "itr", "form 16",
  "advance tax", "gstr", "hsn", "sac", "tan", "pan",
  // Compliance
  "compliance", "roc", "mca", "sebi", "rbi", "fema", "labour law", "esic", "pf ",
  "epf", "audit", "auditor", "registrar",
  // Financial
  "stock", "stocks", "share", "shares", "equity", "equities", "bond", "bonds",
  "mutual fund", "etf", "sip", "lump sum", "portfolio", "asset allocation",
  "p/e", "pe ratio", "eps", "dividend", "yield", "valuation",
  "market cap", "nifty", "sensex", "nse", "bse",
  "balance sheet", "income statement", "cash flow", "10-k", "10-q",
  "earnings", "revenue", "profit", "ebitda", "margin",
  "ppf", "nps", "elss", "fd ", "rd ", "insurance", "term plan", "ulip",
  "retirement", "annuity", "pension", "mortgage", "home loan", "emi",
  "interest rate", "inflation", "gdp",
  "ipo", "merger", "acquisition", "buyback", "split",
  "crypto", "bitcoin", "ethereum", "forex", "commodity",
  // General money words
  "invest", "investment", "trading", "trader", "fund", "wealth",
];

const ADVICE_TRIGGER_KEYWORDS = [
  "tax", "capital gain", "ltcg", "stcg", "section 80",
  "should i invest", "should i buy", "should i sell", "recommend",
  "best stock", "best mutual fund", "best etf", "where to invest",
  "portfolio for me", "asset allocation for me", "retirement plan",
  "elss", "ppf", "nps", "sip", "lump sum",
  "sebi", "compliance", "regulation", "securities law",
  "insider trading", "fiduciary",
];

export function isInScope(query: string): boolean {
  const q = query.toLowerCase();
  return SCOPE_KEYWORDS.some(k => q.includes(k));
}

export function shouldAttachDisclaimer(query: string, answer: string): boolean {
  const combined = (query + " " + answer).toLowerCase();
  return ADVICE_TRIGGER_KEYWORDS.some(k => combined.includes(k));
}

export const GUARDRAIL_PROMPT = (query: string) =>
  `Classify whether the following question is related to ANY of: legal, tax, financial, investing, compliance, or company-formation topics.

Question: "${query}"

Respond with ONLY one word: YES or NO.`;

export const REJECTION_MESSAGE =
  "I'm Lexaffin — I focus on legal, tax, financial, and compliance topics. Could you rephrase your question within that scope?";
