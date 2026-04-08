from pydantic import BaseModel, Field
from typing import List, Optional

class Scenario(BaseModel):
    id: int
    title: str
    type: str # 'positive', 'negative', 'bva', 'accessibility', 'api'
    description: str
    risk: str # 'P0', 'P1', 'P2', 'P3'
    isNegative: Optional[bool] = False
    smoke_test: Optional[bool] = False
    prerequisites: Optional[str] = None
    steps: Optional[List[str]] = None
    expected_result: Optional[str] = None
    test_data: Optional[str] = None # Suggested JSON payload or input data

class PrdCompareRequest(BaseModel):
    old_prd_text: str
    new_prd_text: str
    existing_scenarios: List[Scenario]
    
class PrdCompareResponse(BaseModel):
    analysis: str
    impacted_scenario_ids: List[int]

class TraceabilityRelationship(BaseModel):
    requirement: str
    scenarios: List[Scenario]

class GroomingIssue(BaseModel):
    issue_type: str # 'ambiguity', 'missing_detail', 'conflict'
    description: str
    suggestion: str

class GroomingReport(BaseModel):
    is_ready_for_testing: bool
    issues: List[GroomingIssue]
    overall_score: int # 0-100 score of how well-written the PRD is

class GenerationRequest(BaseModel):
    type: str # 'jira_link' or 'prd_text'
    data: str

class GenerationResponse(BaseModel):
    grooming_report: GroomingReport
    scenarios: List[Scenario]
    traceability: List[TraceabilityRelationship]

class BugReportRequest(BaseModel):
    scenario_id: int
    
class ExportRequest(BaseModel):
    scenarios: List[Scenario]
    framework: str # 'playwright' or 'cypress'

class ChatMessage(BaseModel):
    role: str
    content: str
    
class ChatRequest(BaseModel):
    message: str
    history: List[ChatMessage]
    context: str

class TestDataRequest(BaseModel):
    data_type: str # 'credit_card', 'email', 'phone', 'names'
    count: int

class DocsRequest(BaseModel):
    doc_type: str
    context: str

class VisualAuditRequest(BaseModel):
    url: str

class RegressionLogRequest(BaseModel):
    scenarios_tested: int
    passed: int
    failed: int
