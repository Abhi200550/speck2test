import os
import json
import google.generativeai as genai
from typing import Dict, Any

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
"""

def generate_test_scenarios(prd_text: str) -> Dict[str, Any]:
    if not api_key:
        raise RuntimeError("Configure GEMINI_API_KEY before generating AI scenarios")

    try:
        model = genai.GenerativeModel(
            model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-pro"),
            system_instruction=SYSTEM_INSTRUCTION
        )
        response = model.generate_content(
            f"Analyze this PRD and generate the testing suite:\n\n{prd_text}"
        )
        
        resp_text = response.text.strip()
        if resp_text.startswith("```json"):
            resp_text = resp_text[7:]
        if resp_text.endswith("```"):
            resp_text = resp_text[:-3]
            
        return json.loads(resp_text)
    except Exception as e:
        raise RuntimeError("Scenario generation failed") from e


def qa_chat(message: str, history: list, context: str) -> str:
    if not api_key: return f"Mock AI Response: Set API key to use Chatbot. Context received: {len(context)} chars."
    try:
        model = genai.GenerativeModel(
            model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-pro"),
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

def generate_test_data(data_type: str, count: int) -> str:
    if not api_key: 
        return "Mock Data Table\n| Type | Value | Status |\n|---|---|---|\n| Email | test@spec2test.com | Valid |\n| Email | bad@com | Invalid |"
    try:
        model = genai.GenerativeModel(
            model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-pro"),
            system_instruction="You are a Synthetic Test Data Generator. You output ONLY a Markdown table containing the realistic synthetic data requested. Include valid, invalid, and edge-case values."
        )
        prompt = f"Generate a detailed markdown table containing exactly {count} rows of test data for: {data_type}. Include columns for Value, Type (Valid/Invalid/Edge Case), and Reason."
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as e:
         return f"Error generating test data: {e}"

def generate_qa_docs(doc_type: str, context: str) -> str:
    if not api_key: return f"Mock Document generated for {doc_type}."
    try:
        model = genai.GenerativeModel(
            model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-pro"),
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
            model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-pro"),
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