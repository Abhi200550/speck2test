"""
Spec2Test API — loads environment variables from `backend/.env` when present.
"""
from pathlib import Path

from dotenv import load_dotenv

# Load secrets before importing services (e.g. GEMINI_API_KEY is read at import in ai_engine).
load_dotenv(Path(__file__).resolve().parent / ".env")

from fastapi import FastAPI, HTTPException, UploadFile, File, Response
from fastapi.middleware.cors import CORSMiddleware
from models.schemas import (
    GenerationRequest,
    GenerationResponse,
    BugReportRequest,
    ExportRequest,
    ChatRequest,
    TestDataRequest,
    DocsRequest,
    VisualAuditRequest,
    RegressionLogRequest,
    PrdCompareRequest,
    PrdCompareResponse,
    PrdTestCaseRequest,
    TestCasesFromPrdResponse,
)
from services.ai_engine import (
    generate_test_scenarios,
    qa_chat,
    generate_test_data,
    generate_qa_docs,
    compare_prd_versions,
    generate_test_cases,
)
from services.jira_client import sync_scenarios_to_jira, draft_bug_report
from services.exporter import export_to_code
from services.file_parser import parse_file_content
from services.visual_audit import run_visual_audit
from services.regression_engine import log_test_run, get_regression_stats
import os

app = FastAPI(title="Spec2Test API", version="1.0.0")

# Local dev: any port on localhost / 127.0.0.1 / ::1 (Vite may use 5173, 5174, etc.).
# Production: set CORS_ORIGIN_REGEX to your UI origin(s), e.g. r"https://app\.example\.com$"
_cors_regex = os.getenv(
    "CORS_ORIGIN_REGEX",
    r"https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$",
)
_cors_extra = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_extra,
    allow_origin_regex=_cors_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Welcome to Spec2Test API"}

@app.get("/health")
def health_check():
    # Clients use this to avoid binding to an old Spec2Test process on :8000.
    return {"status": "healthy", "spec2test_api": 2}

@app.post("/api/generate-scenarios", response_model=GenerationResponse)
def generate_scenarios_endpoint(request: GenerationRequest):
    try:
        # Mocking getting PRD from Jira if it's a jira_link
        prd_text = request.data
        if request.type == 'jira_link':
            prd_text = f"Simulated user story extracted from: {request.data}\nAs a user, I want to log in so I can access my dashboard."
            
        result = generate_test_scenarios(prd_text)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/upload-prd", response_model=GenerationResponse)
async def upload_prd_endpoint(file: UploadFile = File(...)):
    try:
        contents = await file.read()
        prd_text = parse_file_content(file.filename, contents)
        result = generate_test_scenarios(prd_text)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/sync-jira")
def sync_jira_endpoint(request: ExportRequest):
    try:
        # Convert Pydantic models to dict
        scenarios_dict = [s.dict() for s in request.scenarios]
        result = sync_scenarios_to_jira(scenarios_dict)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/report-bug")
def report_bug_endpoint(request: BugReportRequest):
    try:
        result = draft_bug_report(request.scenario_id)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/export")
def export_endpoint(request: ExportRequest):
    try:
        scenarios_dict = [s.dict() for s in request.scenarios]
        code = export_to_code(scenarios_dict, request.framework)
        return {"code": code, "framework": request.framework}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/chat")
def chat_endpoint(request: ChatRequest):
    try:
        history_dicts = [h.dict() for h in request.history]
        reply = qa_chat(request.message, history_dicts, request.context)
        return {"reply": reply}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/generate-data")
def generate_data_endpoint(request: TestDataRequest, response: Response):
    """
    Synthetic test data as Markdown. Response includes meta so clients can confirm they
    are not talking to an old server process (stale uvicorn shows legacy email-only mock).
    """
    try:
        dt = (request.data_type or "email").strip().lower().replace("-", "_")
        table, engine = generate_test_data(dt, request.count)
        response.headers["X-Spec2Test-Generator"] = "v2"
        return {
            "table": table,
            "meta": {
                "data_type": dt,
                "rows_requested": request.count,
                "engine": engine,
                "generator_version": 2,
            },
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/generate-docs")
def generate_docs_endpoint(request: DocsRequest):
    try:
        doc = generate_qa_docs(request.doc_type, request.context)
        return {"document": doc}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/visual-audit")
async def visual_audit_endpoint(request: VisualAuditRequest):
    try:
        result = await run_visual_audit(request.url)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/regression/log")
def log_regression(request: RegressionLogRequest):
    try:
        run = log_test_run(request.scenarios_tested, request.passed, request.failed)
        return {"success": True, "run": run}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/regression/stats")
def get_regression():
    try:
        stats = get_regression_stats()
        return stats
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/compare-prd", response_model=PrdCompareResponse)
def compare_prd_endpoint(request: PrdCompareRequest):
    try:
        scenarios_dict = [s.dict() for s in request.existing_scenarios]
        result = compare_prd_versions(request.old_prd_text, request.new_prd_text, scenarios_dict)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/generate-testcases", response_model=TestCasesFromPrdResponse)
async def generate_testcases_endpoint(request: PrdTestCaseRequest):
    """
    Turn PRD text into PRD-grounded test cases (title, preconditions, steps, expected_result,
    type: positive|negative|edge, requirement_reference).

    Uses OpenAI when OPENAI_API_KEY is set; otherwise builds cases from phrases in the PRD only.
    Very short PRD text returns HTTP 400 with detail \"Insufficient PRD content\".
    """
    # Reject empty / whitespace-only PRD before calling the AI layer
    if not request.prd_text or not request.prd_text.strip():
        raise HTTPException(
            status_code=400,
            detail="prd_text cannot be empty. Paste your PRD content in the prd_text field.",
        )
    try:
        result = await generate_test_cases(request.prd_text)
        # Service returns {"error": "..."} for insufficient PRD depth (see ai_engine).
        if isinstance(result, dict) and result.get("error"):
            raise HTTPException(status_code=400, detail=result["error"])
        return result
    except ValueError as e:
        # Validation-style errors from the service
        raise HTTPException(status_code=400, detail=str(e)) from e
    except RuntimeError as e:
        # OpenAI/network/parsing failures when a real key is configured
        raise HTTPException(
            status_code=502,
            detail=f"Failed to generate test cases: {e}",
        ) from e


# -----------------------------------------------------------------------------
# How to run the server
# -----------------------------------------------------------------------------
# 1. Create a virtual environment (recommended):
#    python -m venv .venv
#    .venv\Scripts\activate          # Windows
#    source .venv/bin/activate        # macOS / Linux
#
# 2. Install dependencies:
#    pip install -r requirements.txt
#
# 3. OpenAI for /generate-testcases (otherwise mock data is returned):
#    Copy backend/.env.example to backend/.env and set:
#      OPENAI_API_KEY=sk-...
#    Or set the variable in the shell:
#    set OPENAI_API_KEY=sk-...        # Windows CMD
#    $env:OPENAI_API_KEY="sk-..."    # Windows PowerShell
#    export OPENAI_API_KEY=sk-...     # macOS / Linux
#    Optional: OPENAI_MODEL=gpt-4o-mini
#
# 4. Start Uvicorn from the backend folder (port 8001 — see start_backend.cmd):
#    cd backend
#    uvicorn main:app --reload --host 127.0.0.1 --port 8001
#
# Example curl (PowerShell users can use curl.exe or Invoke-RestMethod):
#
#   curl -X POST "http://127.0.0.1:8001/generate-testcases" ^
#     -H "Content-Type: application/json" ^
#     -d "{\"prd_text\": \"As a user, I want to reset my password via email link.\"}"
#
# -----------------------------------------------------------------------------
