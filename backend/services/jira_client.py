import os
from jira import JIRA

JIRA_SERVER = os.getenv("JIRA_SERVER", "https://your-domain.atlassian.net")
JIRA_USER = os.getenv("JIRA_USER", "email@example.com")
JIRA_API_TOKEN = os.getenv("JIRA_API_TOKEN", "")

def _get_jira_client():
    if not JIRA_API_TOKEN:
        return None
    try:
        return JIRA(server=JIRA_SERVER, basic_auth=(JIRA_USER, JIRA_API_TOKEN))
    except Exception as e:
        print(f"Jira connection error: {e}")
        return None

def sync_scenarios_to_jira(scenarios: list) -> dict:
    jira = _get_jira_client()
    if not jira:
        # Mock logic
        print(f"Mocking Jira Sync for {len(scenarios)} scenarios.")
        return {"status": "success", "message": f"Successfully synced {len(scenarios)} scenarios as Tickets (Mocked)."}
    
    # Real logic: Creating Jira tickets for each scenario
    count = 0
    for s in scenarios:
        issue_dict = {
            'project': {'key': 'PROJ'},
            'summary': f"[Test] {s['title']}",
            'description': f"Test Type: {s['type']}\nRisk: {s['risk']}\n\nDescription:\n{s['description']}",
            'issuetype': {'name': 'Task'},
        }
        try:
            jira.create_issue(fields=issue_dict)
            count += 1
        except Exception as e:
            print(f"Error creating issue: {e}")

    return {"status": "success", "message": f"Successfully synced {count} scenarios."}

def draft_bug_report(scenario_id: int) -> dict:
    jira = _get_jira_client()
    # Mocking drafting a high severity bug report
    bug_title = f"System failed to handle Negative Scenario #{scenario_id}"
    bug_desc = "Bug Auto-Draft: The negative test failed to show an error message. System did not handle the error correctly."
    
    if not jira:
        print(f"Mocking Bug Report: {bug_title}")
        return {"status": "success", "message": "Bug draft created in Jira (Mocked).", "ticket_id": "PROJ-BUG-1"}

    try:
        issue_dict = {
            'project': {'key': 'PROJ'},
            'summary': bug_title,
            'description': bug_desc,
            'issuetype': {'name': 'Bug'},
            'priority': {'name': 'High'},
        }
        new_issue = jira.create_issue(fields=issue_dict)
        return {"status": "success", "message": "Bug draft created.", "ticket_id": new_issue.key}
    except Exception as e:
        print(f"Error drafting bug: {e}")
        return {"status": "error", "message": str(e)}
