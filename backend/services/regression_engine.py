import json
import os
from datetime import datetime

MEMORY_FILE = "regression_memory.json"

def load_memory():
    if not os.path.exists(MEMORY_FILE):
        return {"runs": [], "insights": "No test runs isolated yet."}
    with open(MEMORY_FILE, "r") as f:
        try:
            return json.load(f)
        except json.JSONDecodeError:
             return {"runs": [], "insights": "Corrupted memory file."}

def save_memory(data):
    with open(MEMORY_FILE, "w") as f:
        json.dump(data, f, indent=4)

def log_test_run(scenarios_tested: int, passed: int, failed: int) -> dict:
    data = load_memory()
    total = passed + failed
    run_entry = {
        "timestamp": datetime.now().isoformat() + "Z", # naive simulate format
        "scenarios_tested": scenarios_tested,
        "passed": passed,
        "failed": failed,
        "pass_rate": round(passed / total * 100, 2) if total > 0 else 0
    }
    data["runs"].append(run_entry)
    data["insights"] = _generate_simple_insights(data["runs"])
    save_memory(data)
    return run_entry

def get_regression_stats() -> dict:
    return load_memory()

def _generate_simple_insights(runs: list) -> str:
    if len(runs) < 2:
        return "Insufficient data for AI trend analysis. Maintain continuous testing!"
    
    latest = runs[-1]
    previous = runs[-2]
    
    if latest['pass_rate'] == 100:
        return "🌟 Excellent! 100% stable release candidate."
    elif latest['pass_rate'] < previous['pass_rate']:
        drop = round(previous['pass_rate'] - latest['pass_rate'], 1)
        return f"⚠️ Warning: Quality degraded by {drop}% since the previous run. Review failures immediately."
    elif latest['pass_rate'] > previous['pass_rate']:
        improvement = round(latest['pass_rate'] - previous['pass_rate'], 1)
        return f"📈 Improvement: Quality increased by {improvement}%. Keep stabilizing the build."
    else:
        return "✅ Quality is holding steady."
