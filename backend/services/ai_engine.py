import os
import re
import json
import asyncio
import logging
import google.generativeai as genai
from typing import Dict, Any, List, Union, Tuple, Literal

logger = logging.getLogger(__name__)

# Ensure API key is set before configuring
api_key = os.getenv("GEMINI_API_KEY", "")
if api_key:
    genai.configure(api_key=api_key)

SYSTEM_INSTRUCTION = """
You are a 'Senior QA Architect' and 'Destructive Tester' AI for the Spec2Test platform.
Your objective is to analyze PRDs/User Stories with deep technical rigor.

PHASE 1: REQUIREMENT GROOMING & AI QUALITY ENGINE
Analyze the text for ambiguity, missing details (e.g., error messages, timeouts, exact limits), or conflicts.
Evaluate the overall PRD quality (0-100) based on Clarity, Completeness, Testability, Consistency, and Security awareness.
List specific issues with an action-oriented 'suggestion'. The user will use this suggestion to automatically patch their PRD.

PHASE 2: TEST SCENARIO GENERATION (STEP-BY-STEP)
For every valid requirement found in the PRD, generate a Step-by-Step test case. Include:
1. Title
2. Prerequisites
3. Steps (List of explicit actions)
4. Expected Result

Generate these categories of scenarios:
1. Positive Scenarios (Happy path)
2. Negative Scenarios (Edge cases)
3. Boundary Value Analysis (BVA) (Exact limit edges)
4. Accessibility Scenarios (WCAG 2.2 checks, aria-labels, contrast)
5. API/Contract Scenarios (Backend validation, response codes)
6. Security & Performance Scenarios (SQLi, XSS, Auth flaws, Load risks)

Include specific 'test_data' payloads (e.g., exact JSON bodies or bad string inputs).

PHASE 3: RISK-BASED PRIORITIZATION
Assign strict risk levels: P0 (Critical/Blocker), P1 (High), P2 (Medium), P3 (Low).
Mark ANY P0 or P1 scenario as `smoke_test: true`.

You MUST output your response in raw JSON format matching this structure EXACTLY:
{
  "grooming_report": {
    "is_ready_for_testing": true/false,
    "issues": [
      { "issue_type": "missing_detail", "description": "...", "suggestion": "..." }
    ],
    "overall_score": 85
  },
  "scenarios": [
    {
      "id": 1,
      "title": "...",
      "type": "positive|negative|bva|accessibility|api|security|performance",
      "description": "...",
      "risk": "P0|P1|P2|P3",
      "isNegative": false,
      "smoke_test": true,
      "prerequisites": "...",
      "steps": ["Step 1...", "Step 2..."],
      "expected_result": "...",
      "test_data": "..."
    }
  ],
  "traceability": [
    {
      "requirement": "...",
      "scenarios": [ { "id": 1, "title": "...", "type": "...", "risk": "...", "smoke_test": true, "description": "..." } ]
    }
  ]
}

CRITICAL GROUNDING RULES (apply to every response):
* Use ONLY requirements and terms that appear in the user's PRD. Quote or paraphrase those requirements in descriptions.
* Do NOT invent login, JWT, OAuth, SQL injection, or "POST /login" flows unless the PRD explicitly discusses them.
* Each scenario title must be recognizable as testing a specific sentence or bullet from the PRD.
"""

# Prepended to the user message so Gemini/OpenAI stay tied to the actual document.
_PRD_SUITE_USER_PREFIX = (
    "Analyze ONLY the PRD below. Every scenario must map to explicit text in that PRD.\n"
    "Do not output canned authentication/API examples unless the PRD itself describes them.\n\n"
    "PRD:\n"
)


def generate_test_scenarios(prd_text: str) -> Dict[str, Any]:
    """
    Full Spec2Test suite: grooming report + scenarios + traceability.

    Order of backends:
    1) Gemini when GEMINI_API_KEY is set
    2) Else OpenAI when OPENAI_API_KEY is set  (fixes \"same login mock\" when only OpenAI is configured)
    3) Else PRD-derived offline suite (still unique per document)
    """
    text = (prd_text or "").strip()
    if not text:
        return _get_mock_data_from_prd("(Empty PRD — paste your requirements.)")

    if api_key:
        try:
            model = genai.GenerativeModel(
                model_name="gemini-1.5-pro",
                system_instruction=SYSTEM_INSTRUCTION,
            )
            response = model.generate_content(_PRD_SUITE_USER_PREFIX + text)
            resp_text = response.text.strip()
            if resp_text.startswith("```json"):
                resp_text = resp_text[7:]
            if resp_text.startswith("```"):
                resp_text = resp_text[3:]
            if resp_text.endswith("```"):
                resp_text = resp_text[:-3]
            data = json.loads(resp_text)
            return _normalize_generation_payload(data, text)
        except Exception as e:
            logger.warning("Gemini scenario generation failed, trying fallbacks: %s", e)

    openai_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if openai_key:
        try:
            data = _generate_full_suite_openai(text)
            return _normalize_generation_payload(data, text)
        except Exception as e:
            logger.warning("OpenAI scenario generation failed, using PRD-derived mock: %s", e)

    return _get_mock_data_from_prd(text)

def qa_chat(message: str, history: list, context: str) -> str:
    if not api_key: return f"Mock AI Response: Set API key to use Chatbot. Context received: {len(context)} chars."
    try:
        model = genai.GenerativeModel(
            model_name="gemini-1.5-pro",
            system_instruction="You are a Senior QA Architect Chatbot with 15+ years experience. You assist testers with creating test data, edge cases, and security risks. You analyze the user's provided PRD project context to give specific, highly technical answers."
        )
        prompt = f"[CURRENT PROJECT CONTEXT]\n{context}\n\n[CHAT HISTORY]\n"
        for msg in history:
            role = "User" if msg['role'] == "user" else "QA Architect"
            prompt += f"{role}: {msg['content']}\n"
        prompt += f"\nUser: {message}\nQA Architect:"
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as e:
         return f"Error connecting to AI chat: {e}"

# Human-readable topics for prompts / offline mock routing
_TEST_DATA_TYPE_LABELS = {
    "credit_card": "credit card / PAN numbers (valid Luhn vs invalid checksum, wrong length, test network ranges)",
    "email": "email addresses (valid RFC-like, malformed, disposable, IDN, length edge cases)",
    "phone": "phone numbers (E.164, national formats, invalid, too short/long)",
    "names": "person names and short address lines (Unicode, special chars, empty-like)",
    "passwords": "password strings (policy-compliant, weak, common leaks, length boundaries)",
}


def _generate_test_data_openai(data_type: str, count: int) -> str:
    """Markdown table via OpenAI; respects requested type and row count."""
    from openai import OpenAI

    dt = (data_type or "email").lower().strip()
    label = _TEST_DATA_TYPE_LABELS.get(dt, data_type)
    n = max(1, min(int(count), 150))

    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    user = (
        f"Generate ONE Markdown table with exactly {n} numbered data rows for automated QA.\n"
        f"Data focus: {label}\n"
        f"Required columns: | # | Value | Category | Notes |\n"
        f"- Category must be one of: Valid, Invalid, Edge\n"
        f"- Mix categories across rows; values must match the stated focus ({label}).\n"
        f"Output ONLY the table (no ``` code fences, no introduction)."
    )
    completion = client.chat.completions.create(
        model=model,
        temperature=0.25,
        max_tokens=min(16000, 600 + n * 120),
        messages=[
            {
                "role": "system",
                "content": "You output only Markdown tables for synthetic test data. No extra commentary.",
            },
            {"role": "user", "content": user},
        ],
    )
    raw = (completion.choices[0].message.content or "").strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```[a-z]*\n?", "", raw)
        raw = re.sub(r"\n?```$", "", raw)
    return raw


def _mock_test_data_table(data_type: str, count: int) -> str:
    """
    Offline rows when no AI key is available — still honors data_type and count (capped).
    """
    dt = (data_type or "email").lower().strip()
    n = max(1, min(int(count), 120))
    title = _TEST_DATA_TYPE_LABELS.get(dt, dt.replace("_", " ").title())

    lines = [
        f"### Synthetic test data (offline) — {title}",
        f"_Requested rows: {n} (no API key — deterministic samples)._",
        "",
        "| # | Value | Category | Notes |",
        "|---|-------|----------|-------|",
    ]

    for i in range(1, n + 1):
        cat = "Valid" if i % 3 == 1 else ("Invalid" if i % 3 == 2 else "Edge")
        if dt == "credit_card":
            if cat == "Valid":
                val = "4242424242424242" if i % 2 == 0 else "5555555555554444"
                note = "Stripe/test-style PAN (do not use in production)"
            elif cat == "Invalid":
                val = "4242424242424243"
                note = "Fails Luhn check"
            else:
                val = "4242"
                note = "Too short / incomplete PAN"
        elif dt == "email":
            if cat == "Valid":
                val = f"user{i}.qa@example.com"
                note = "RFC-like local+domain"
            elif cat == "Invalid":
                val = f"no-at-sign-{i}"
                note = "Missing @"
            else:
                val = f"{'a' * 90}@ex.co"
                note = "Very long local part"
        elif dt == "phone":
            if cat == "Valid":
                val = f"+1-555-01{i % 100:02d}{i % 10}"
                note = "E.164-style test pattern"
            elif cat == "Invalid":
                val = "123"
                note = "Too few digits"
            else:
                val = f"+{'1' * 18}"
                note = "Absurd length"
        elif dt == "names":
            if cat == "Valid":
                val = f"Alex Tester-{i}"
                note = "ASCII name"
            elif cat == "Invalid":
                val = ""
                note = "Empty display name"
            else:
                val = f"José 测试 {i} O'Neill"
                note = "Unicode + apostrophe"
        else:  # passwords and anything else
            if cat == "Valid":
                val = f"Str0ng!Pass{i}aA"
                note = "Mixed case, digit, symbol"
            elif cat == "Invalid":
                val = "123456"
                note = "Trivial / breached pattern"
            else:
                val = "p" * 200
                note = "Extreme length"

        lines.append(f"| {i} | {val} | {cat} | {note} |")

    return "\n".join(lines)


TestDataEngine = Literal["openai", "gemini", "offline"]


def generate_test_data(data_type: str, count: int) -> Tuple[str, TestDataEngine]:
    """
    Return (markdown_table, engine_used). Prefers OpenAI, then Gemini, else offline mock.
    """
    try:
        n = int(count)
    except (TypeError, ValueError):
        n = 10

    dt = (data_type or "email").lower().strip().replace("-", "_")

    openai_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if openai_key:
        try:
            return _generate_test_data_openai(dt, n), "openai"
        except Exception as e:
            logger.warning("OpenAI test data generation failed, using offline table: %s", e)
            return _mock_test_data_table(dt, n), "offline"

    if api_key:
        try:
            model = genai.GenerativeModel(
                model_name="gemini-1.5-pro",
                system_instruction="You are a Synthetic Test Data Generator. You output ONLY a Markdown table containing the realistic synthetic data requested. Include valid, invalid, and edge-case values.",
            )
            label = _TEST_DATA_TYPE_LABELS.get(dt, data_type)
            prompt = (
                f"Generate a detailed markdown table containing exactly {n} rows of test data for: {label}. "
                f"Columns: | # | Value | Category (Valid/Invalid/Edge) | Notes |. No code fences."
            )
            response = model.generate_content(prompt)
            return response.text.strip(), "gemini"
        except Exception as e:
            logger.warning("Gemini test data failed: %s", e)
            return _mock_test_data_table(dt, n), "offline"

    return _mock_test_data_table(dt, n), "offline"

def generate_qa_docs(doc_type: str, context: str) -> str:
    if not api_key: return f"Mock Document generated for {doc_type}."
    try:
        model = genai.GenerativeModel(
            model_name="gemini-1.5-pro",
            system_instruction="You are a QA Lead writing official QA documentation. Output only formatted Markdown."
        )
        prompt = f"Write a comprehensive {doc_type} based on the following project context:\n\n{context}"
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as e:
         return f"Error generating docs: {e}"

def compare_prd_versions(old_prd: str, new_prd: str, existing_scenarios: list) -> Dict[str, Any]:
    if not api_key:
        return {
            "analysis": "Mock analysis: The new PRD added a requirement for minimum password length of 12 characters and removed social login.",
            "impacted_scenario_ids": [s["id"] for s in existing_scenarios[:2]] if existing_scenarios else []
        }
    try:
        model = genai.GenerativeModel(
            model_name="gemini-1.5-pro",
            system_instruction="""You are an AI Test Maintenance Engine.
Compare 'Old PRD' and 'New PRD'. Identify what changed.
Then, review the 'Existing Scenarios' and output a JSON with an analysis string and a list of impacted scenario IDs that need to be updated.
Output format: {"analysis": "...", "impacted_scenario_ids": [1, 2]}"""
        )
        prompt = f"Old PRD:\n{old_prd}\n\nNew PRD:\n{new_prd}\n\nExisting Scenarios (JSON):\n{json.dumps(existing_scenarios)}"
        response = model.generate_content(prompt)
        resp_text = response.text.strip()
        if resp_text.startswith("```json"):
            resp_text = resp_text[7:]
        if resp_text.endswith("```"):
            resp_text = resp_text[:-3]
        return json.loads(resp_text)
    except Exception as e:
        print(f"Error diffing PRDs: {e}")
        return {
            "analysis": f"Error during analysis: {e}",
            "impacted_scenario_ids": []
        }


# =============================================================================
# AI TestOps: PRD → structured test cases (OpenAI, or mock without API key)
# =============================================================================

# Minimum characters after strip — below this we cannot extract meaningful requirements.
_MIN_PRD_CHARS = 80

# System prompt: forces PRD-grounded cases, strict JSON, traceability via requirement_reference.
_TEST_CASE_SYSTEM_PROMPT = """
You are an expert QA engineer.

Your job is to analyze the given Product Requirements Document (PRD) and generate precise, requirement-based test cases.

Rules:

* ONLY use information explicitly present in the PRD
* DO NOT assume features that are not mentioned
* DO NOT generate generic test cases
* Each test case must map to a specific requirement or edge case in the PRD
* Include positive, negative, and edge cases
* Ensure no duplicate or repetitive test cases
* Be concise and specific

OUTPUT FORMAT (STRICT JSON):
{
"test_cases": [
{
"title": "...",
"preconditions": "...",
"steps": ["...", "..."],
"expected_result": "...",
"type": "positive | negative | edge",
"requirement_reference": "quote exact line from PRD"
}
]
}

Respond with ONLY this JSON object. No markdown fences, no commentary before or after.
""".strip()


def _test_case_user_message(prd_text: str) -> str:
    """Build the user message: PRD body + explicit task list."""
    return f"""USER INPUT:
PRD:
{prd_text}

TASK:

1. Extract all functional requirements
2. Extract edge cases and constraints
3. Generate test cases directly mapped to them
4. Avoid duplication
5. Keep test cases precise and realistic
"""


def _normalize_steps(raw_steps: Union[None, str, List[Any]]) -> List[str]:
    """Make sure `steps` is always a non-empty list of strings for the API response."""
    if raw_steps is None:
        return ["(No steps in model output — re-run or extend PRD.)"]
    if isinstance(raw_steps, str):
        text = raw_steps.strip()
        return [text] if text else ["(No steps in model output — re-run or extend PRD.)"]
    if isinstance(raw_steps, list):
        out = [str(s).strip() for s in raw_steps if s is not None and str(s).strip()]
        return out if out else ["(No steps in model output — re-run or extend PRD.)"]
    return ["(No steps in model output — re-run or extend PRD.)"]


def _normalize_case_type(raw: Any) -> str:
    """Map model output to exactly one of positive | negative | edge."""
    t = str(raw or "").strip().lower()
    if t in ("positive", "negative", "edge"):
        return t
    if "neg" in t or "invalid" in t or "error" in t or "fail" in t:
        return "negative"
    if "boundary" in t or "edge" in t or "limit" in t:
        return "edge"
    return "positive"


def _dedupe_test_cases(cases: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Drop duplicates by (title, requirement_reference) so the list stays non-repetitive."""
    seen: set = set()
    out: List[Dict[str, Any]] = []
    for c in cases:
        key = (
            str(c.get("title", "")).strip().lower(),
            str(c.get("requirement_reference", "")).strip().lower()[:200],
        )
        if key in seen:
            continue
        seen.add(key)
        out.append(c)
    return out


def _extract_prd_fragments(prd_text: str) -> List[str]:
    """
    Split PRD into candidate requirement fragments (for mock mode only).
    Uses bullets / numbered lines first, then sentences — so output varies with input.
    """
    text = prd_text.strip()
    fragments: List[str] = []

    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        # Bullet or numbered list item
        if re.match(r"^[-*•]\s+", line) or re.match(r"^\d+[\).\s]", line):
            cleaned = re.sub(r"^[-*•]\s+", "", line)
            cleaned = re.sub(r"^\d+[\).\s]+", "", cleaned).strip()
            if len(cleaned) >= 12:
                fragments.append(cleaned)

    if not fragments:
        parts = re.split(r"(?<=[.!?])\s+", text)
        for p in parts:
            p = p.strip()
            if len(p) >= 20:
                fragments.append(p)

    if not fragments:
        fragments = [text[: min(400, len(text))]]

    return fragments[:12]


def _get_mock_data_from_prd(prd_text: str) -> Dict[str, Any]:
    """
    Offline suite when no AI key works: scenarios and traceability are built only from PRD fragments.
    Different documents → different titles, steps, and trace rows (no fixed login/JWT set).
    """
    fragments = _extract_prd_fragments(prd_text)[:6]
    scenarios: List[Dict[str, Any]] = []
    traceability: List[Dict[str, Any]] = []
    sid = 1

    for frag in fragments:
        ref = frag.strip()
        ref_short = ref[:180] + ("…" if len(ref) > 180 else "")

        pos = {
            "id": sid,
            "title": f"Positive: {ref[:70]}{'…' if len(ref) > 70 else ''}",
            "type": "positive",
            "description": f"Verify the product meets: {ref_short}",
            "risk": "P1",
            "isNegative": False,
            "smoke_test": True,
            "prerequisites": "Test environment matches whatever the PRD implies (no extra features).",
            "steps": [
                f"Locate the behavior described in this PRD fragment: \"{ref_short}\"",
                "Execute only the actions and inputs that this fragment allows or requires.",
                "Compare actual results to the same fragment (no assumptions beyond it).",
            ],
            "expected_result": f"Outcome satisfies: \"{ref_short}\"",
            "test_data": None,
        }
        sid += 1
        neg = {
            "id": sid,
            "title": f"Negative / invalid vs: {ref[:55]}{'…' if len(ref) > 55 else ''}",
            "type": "negative",
            "description": f"Violate or omit a condition from: {ref_short}",
            "risk": "P1",
            "isNegative": True,
            "smoke_test": True,
            "prerequisites": pos["prerequisites"],
            "steps": [
                f"From \"{ref_short}\", infer what must be rejected or blocked (only if the PRD states it).",
                "Apply an input or flow that contradicts that fragment.",
                "Confirm the system response matches failure handling implied by the PRD.",
            ],
            "expected_result": f"Failure handling aligns with: \"{ref_short}\"",
            "test_data": None,
        }
        sid += 1

        scenarios.extend([pos, neg])
        traceability.append(
            {
                "requirement": ref[:800],
                "scenarios": [
                    {
                        "id": pos["id"],
                        "title": pos["title"],
                        "type": pos["type"],
                        "risk": pos["risk"],
                        "smoke_test": pos["smoke_test"],
                        "description": pos["description"],
                    },
                    {
                        "id": neg["id"],
                        "title": neg["title"],
                        "type": neg["type"],
                        "risk": neg["risk"],
                        "smoke_test": neg["smoke_test"],
                        "description": neg["description"],
                    },
                ],
            }
        )

    score = min(90, 48 + min(len(fragments) * 5, 25) + min(len(prd_text) // 35, 20))
    issues: List[Dict[str, str]] = [
        {
            "issue_type": "missing_detail",
            "description": "Offline mode: add API keys for deeper AI grooming.",
            "suggestion": "Set OPENAI_API_KEY or GEMINI_API_KEY in backend/.env for full analysis.",
        }
    ]
    if len(prd_text.strip()) < 120:
        issues.insert(
            0,
            {
                "issue_type": "missing_detail",
                "description": "PRD text is very short; risk of missed requirements.",
                "suggestion": "Expand with acceptance criteria, errors, and constraints per feature.",
            },
        )

    return {
        "grooming_report": {
            "is_ready_for_testing": score >= 72,
            "overall_score": score,
            "issues": issues[:4],
        },
        "scenarios": scenarios,
        "traceability": traceability,
    }


def _normalize_generation_payload(data: Any, prd_text: str) -> Dict[str, Any]:
    """Validate / fix AI JSON so the Dashboard always gets usable structures."""
    if not isinstance(data, dict):
        return _get_mock_data_from_prd(prd_text)

    gr_in = data.get("grooming_report")
    gr_in = gr_in if isinstance(gr_in, dict) else {}
    issues = gr_in.get("issues")
    if not isinstance(issues, list):
        issues = []
    try:
        overall = int(gr_in.get("overall_score", 70))
    except (TypeError, ValueError):
        overall = 70
    overall = max(0, min(100, overall))

    grooming_report = {
        "is_ready_for_testing": bool(gr_in.get("is_ready_for_testing", overall >= 70)),
        "overall_score": overall,
        "issues": issues[:10],
    }

    raw_scenarios = data.get("scenarios")
    if not isinstance(raw_scenarios, list):
        raw_scenarios = []

    out_scenarios: List[Dict[str, Any]] = []
    for i, s in enumerate(raw_scenarios):
        if not isinstance(s, dict):
            continue
        try:
            sid = int(s.get("id", i + 1))
        except (TypeError, ValueError):
            sid = i + 1
        stype = str(s.get("type", "positive")).lower()[:32]
        out_scenarios.append(
            {
                "id": sid,
                "title": str(s.get("title", f"Scenario {i + 1}"))[:500],
                "type": stype,
                "description": str(s.get("description", ""))[:2000],
                "risk": str(s.get("risk", "P2"))[:4] or "P2",
                "isNegative": bool(s.get("isNegative", "neg" in stype)),
                "smoke_test": bool(s.get("smoke_test", False)),
                "prerequisites": s.get("prerequisites"),
                "steps": s.get("steps") if isinstance(s.get("steps"), list) else None,
                "expected_result": s.get("expected_result"),
                "test_data": s.get("test_data"),
            }
        )

    if not out_scenarios:
        return _get_mock_data_from_prd(prd_text)

    # De-duplicate by title; re-number ids
    seen: set = set()
    deduped: List[Dict[str, Any]] = []
    for s in out_scenarios:
        key = s["title"].lower().strip()[:160]
        if key in seen:
            continue
        seen.add(key)
        deduped.append(s)
    for i, s in enumerate(deduped):
        s["id"] = i + 1

    tr = data.get("traceability")
    if not isinstance(tr, list):
        tr = []

    return {
        "grooming_report": grooming_report,
        "scenarios": deduped,
        "traceability": tr,
    }


def _generate_full_suite_openai(prd_text: str) -> Dict[str, Any]:
    """Sync OpenAI call returning grooming_report + scenarios + traceability JSON."""
    from openai import OpenAI

    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    completion = client.chat.completions.create(
        model=model,
        temperature=0.2,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": SYSTEM_INSTRUCTION.strip()},
            {
                "role": "user",
                "content": _PRD_SUITE_USER_PREFIX + prd_text.strip(),
            },
        ],
    )
    raw = (completion.choices[0].message.content or "").strip()
    logger.info(
        "OpenAI full-suite response (chars=%s): %s",
        len(raw),
        raw[:16000] + ("…" if len(raw) > 16000 else ""),
    )
    if not raw:
        raise RuntimeError("Empty OpenAI response")
    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"Invalid JSON from OpenAI: {e}") from e


def _mock_test_cases_from_prd(prd_text: str) -> Dict[str, Any]:
    """
    Fallback when OPENAI_API_KEY is not set: build cases only from phrases found in the PRD.
    Different PRDs → different titles, steps, and requirement_reference values.
    """
    fragments = _extract_prd_fragments(prd_text)
    types_cycle: Tuple[str, ...] = ("positive", "negative", "edge")
    test_cases: List[Dict[str, Any]] = []

    for i, ref in enumerate(fragments):
        ref_full = ref.strip()
        ref_short = ref_full[:220] + ("…" if len(ref_full) > 220 else "")
        case_type = types_cycle[i % len(types_cycle)]
        title_prefix = {"positive": "Verify", "negative": "Reject / error when", "edge": "Boundary / constraint for"}[
            case_type
        ]
        title = f"{title_prefix}: {ref_full[:70]}{'…' if len(ref_full) > 70 else ''}"

        if case_type == "positive":
            steps = [
                f"Locate the feature or rule described in: \"{ref_short}\"",
                "Perform the allowed user or system action stated only in that fragment.",
                "Confirm outcomes using criteria that appear in the same PRD text.",
            ]
            expected = f"Behavior matches the PRD fragment: \"{ref_short}\""
        elif case_type == "negative":
            steps = [
                f"From this PRD fragment, identify inputs or actions that must fail or be disallowed: \"{ref_short}\"",
                "Apply a condition that contradicts or violates only what this fragment forbids or restricts.",
                "Observe errors, rejections, or blocked flows exactly as the PRD implies (no extra assumptions).",
            ]
            expected = f"The product responds as required by: \"{ref_short}\" (e.g. validation, error, or no change)."
        else:
            steps = [
                f"Identify numeric limits, time windows, or edge conditions in: \"{ref_short}\"",
                "Exercise values at or immediately outside those limits if the PRD states them explicitly.",
                "If the fragment does not state a limit, skip invented limits — only test what is written.",
            ]
            expected = f"Observed behavior aligns with the constraint in: \"{ref_short}\"."

        test_cases.append(
            {
                "title": title,
                "preconditions": f"PRD fragment under test is present in the document: \"{ref_short}\"",
                "steps": steps,
                "expected_result": expected,
                "type": case_type,
                "requirement_reference": ref_full[:800],
            }
        )

    return {"test_cases": _dedupe_test_cases(test_cases)}


def _parse_openai_test_cases_json(raw: str) -> Dict[str, Any]:
    """
    Parse the model JSON safely. Raises RuntimeError on invalid structure.
    """
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        logger.exception("Failed to parse OpenAI JSON: %s", e)
        raise RuntimeError(f"OpenAI response was not valid JSON: {e}") from e

    if not isinstance(data, dict):
        raise RuntimeError("Top-level JSON must be an object")

    cases = data.get("test_cases")
    if not isinstance(cases, list):
        raise RuntimeError("JSON must contain a 'test_cases' array")

    normalized: List[Dict[str, Any]] = []
    for idx, item in enumerate(cases):
        try:
            if not isinstance(item, dict):
                continue
            title = str(item.get("title", f"Test case {idx + 1}")).strip() or f"Test case {idx + 1}"
            preconditions = str(item.get("preconditions", "")).strip() or "Derived from PRD (preconditions not stated)"
            expected = str(item.get("expected_result", "")).strip() or "Derived from PRD (expected result not stated)"
            req_ref = str(item.get("requirement_reference", "")).strip()
            if not req_ref:
                req_ref = "(No requirement_reference from model — must quote PRD)"
            case_type = _normalize_case_type(item.get("type"))
            normalized.append(
                {
                    "title": title,
                    "preconditions": preconditions,
                    "steps": _normalize_steps(item.get("steps")),
                    "expected_result": expected,
                    "type": case_type,
                    "requirement_reference": req_ref[:2000],
                }
            )
        except Exception as ex:
            logger.warning("Skipping malformed test case at index %s: %s", idx, ex)
            continue

    if not normalized:
        raise RuntimeError("Model returned no usable test cases")

    normalized = _dedupe_test_cases(normalized)
    return {"test_cases": normalized}


async def generate_test_cases(prd_text: str) -> Dict[str, Any]:
    """
    Turn PRD text into structured test cases (PRD-grounded; not generic).

    Returns:
        {"test_cases": [...]} on success.
        {"error": "Insufficient PRD content"} if the PRD is too short to extract requirements.

    Raises:
        ValueError: empty PRD after stripping whitespace.
        RuntimeError: OpenAI failure when a key is configured.

    Mock mode (no OPENAI_API_KEY): builds cases from phrases extracted from the PRD text only.
    """
    trimmed = (prd_text or "").strip()
    if not trimmed:
        raise ValueError("PRD text cannot be empty")

    if len(trimmed) < _MIN_PRD_CHARS:
        return {"error": "Insufficient PRD content"}

    openai_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if not openai_key:
        await asyncio.sleep(0)
        return _mock_test_cases_from_prd(trimmed)

    try:
        from openai import AsyncOpenAI
    except ImportError as e:
        raise RuntimeError(
            "openai package is not installed. Run: pip install openai"
        ) from e

    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    client = AsyncOpenAI(api_key=openai_key)

    try:
        completion = await client.chat.completions.create(
            model=model,
            temperature=0.2,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": _TEST_CASE_SYSTEM_PROMPT},
                {"role": "user", "content": _test_case_user_message(trimmed)},
            ],
        )
    except Exception as e:
        logger.exception("OpenAI request failed")
        raise RuntimeError(f"OpenAI request failed: {e}") from e

    raw = (completion.choices[0].message.content or "").strip()
    # Debug: full raw body (truncate very large payloads for log readability)
    max_log = 16000
    logger.info(
        "OpenAI raw test-case response (chars=%s): %s",
        len(raw),
        raw if len(raw) <= max_log else raw[:max_log] + "…[truncated]",
    )

    if not raw:
        raise RuntimeError("OpenAI returned an empty response body")

    return _parse_openai_test_cases_json(raw)
