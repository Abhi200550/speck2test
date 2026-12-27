from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from models.schemas import GenerationRequest, GenerationResponse, BugReportRequest, ExportRequest, ChatRequest, TestDataRequest, DocsRequest, VisualAuditRequest, RegressionLogRequest, PrdCompareRequest, PrdCompareResponse
from services.ai_engine import generate_test_scenarios, qa_chat, generate_test_data, generate_qa_docs, compare_prd_versions
from services.jira_client import sync_scenarios_to_jira, draft_bug_report
from services.exporter import export_to_code
from services.file_parser import parse_file_content
from services.visual_audit import run_visual_audit
from services.regression_engine import log_test_run, get_regression_stats
import os
import secrets
import base64
from fastapi.responses import JSONResponse

app = FastAPI(title="Spec2Test API", version="1.0.0")

@app.middleware("http")
async def owner_only(request, call_next):
    if os.getenv("APP_ENV") != "local" and request.url.path != "/health":
        password = os.getenv("SPEC2TEST_PASSWORD", "")
        if len(password) < 20:
            return JSONResponse({"detail": "Owner access not configured"}, status_code=503)
        expected = b"Basic " + base64.b64encode(("owner:" + password).encode())
        if not secrets.compare_digest(request.headers.get("authorization", "").encode(), expected):
            return JSONResponse({"detail": "Sign in required"}, status_code=401,
                                headers={"WWW-Authenticate": 'Basic realm="Spec2Test"'})
        if request.url.path.rstrip("/") == "/api/visual-audit":
            return JSONResponse({"detail": "Local use only"}, status_code=403)
        origin = request.headers.get("origin")
        if request.method == "POST" and origin and origin not in os.getenv("FRONTEND_ORIGINS", "").split(","):
            return JSONResponse({"detail": "Origin rejected"}, status_code=403)
    return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(","),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Welcome to Spec2Test API"}

@app.get("/health")
def health_check():
    return {"status": "healthy"}

@app.post("/api/generate-scenarios", response_model=GenerationResponse)
def generate_scenarios_endpoint(request: GenerationRequest):
    if request.type not in ("text", "prd_text") or not request.data.strip():
        raise HTTPException(status_code=422, detail="Paste nonempty requirement text.")
    try:
        return generate_test_scenarios(request.data)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

@app.post("/api/upload-prd", response_model=GenerationResponse)
async def upload_prd_endpoint(file: UploadFile = File(...)):
    try:
        contents = await file.read(5 * 1024 * 1024 + 1)
        if len(contents) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Maximum file size is 5 MiB.")
        prd_text = parse_file_content(file.filename, contents)
        return generate_test_scenarios(prd_text)
    except HTTPException:
        raise
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Unable to read this document.") from exc

@app.post("/api/sync-jira")
def sync_jira_endpoint(request: ExportRequest):
    try:
        # Convert Pydantic models to dict
        scenarios_dict = [s.dict() for s in request.scenarios]
        result = sync_scenarios_to_jira(scenarios_dict)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/report-bug")
def report_bug_endpoint(request: BugReportRequest):
    try:
        result = draft_bug_report(request.scenario_id)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/export")
def export_endpoint(request: ExportRequest):
    try:
        scenarios_dict = [s.dict() for s in request.scenarios]
        code = export_to_code(scenarios_dict, request.framework)
        return {"code": code, "framework": request.framework}
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/chat")
def chat_endpoint(request: ChatRequest):
    try:
        history_dicts = [h.dict() for h in request.history]
        reply = qa_chat(request.message, history_dicts, request.context)
        return {"reply": reply}
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/generate-data")
def generate_data_endpoint(request: TestDataRequest):
    try:
        data = generate_test_data(request.data_type, request.count)
        return {"table": data}
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/generate-docs")
def generate_docs_endpoint(request: DocsRequest):
    try:
        doc = generate_qa_docs(request.doc_type, request.context)
        return {"document": doc}
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/visual-audit")
async def visual_audit_endpoint(request: VisualAuditRequest):
    try:
        result = await run_visual_audit(request.url)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/regression/log")
def log_regression(request: RegressionLogRequest):
    try:
        run = log_test_run(request.scenarios_tested, request.passed, request.failed)
        return {"success": True, "run": run}
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.get("/api/regression/stats")
def get_regression():
    try:
        stats = get_regression_stats()
        return stats
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")

@app.post("/api/compare-prd", response_model=PrdCompareResponse)
def compare_prd_endpoint(request: PrdCompareRequest):
    try:
        scenarios_dict = [s.dict() for s in request.existing_scenarios]
        result = compare_prd_versions(request.old_prd_text, request.new_prd_text, scenarios_dict)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail="Request failed")