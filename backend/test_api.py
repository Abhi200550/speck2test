import requests
import json

BASE_URL = "http://localhost:8000"

def test_endpoint(name, method, url, data=None):
    print(f"Testing {name} ({method} {url})...")
    try:
        if method == "GET":
            response = requests.get(BASE_URL + url)
        else:
            response = requests.post(BASE_URL + url, json=data)
        
        print(f"Status Code: {response.status_code}")
        if response.status_code != 200:
            print(f"Error Response: {response.text}")
        else:
            print(f"Success. Length of response: {len(response.text)}")
    except Exception as e:
        print(f"Connection error: {e}")
    print("-" * 40)

def run_tests():
    test_endpoint("Health", "GET", "/health")
    
    test_endpoint("Generate Scenarios", "POST", "/api/generate-scenarios", {
        "type": "prd_text",
        "data": "Sample PRD"
    })
    
    test_endpoint("Export", "POST", "/api/export", {
        "scenarios": [
            {"id": 1, "title": "Test", "type": "api", "description": "desc", "risk": "P1"}
        ],
        "framework": "playwright"
    })
    
    test_endpoint("Chat", "POST", "/api/chat", {
        "message": "Hello",
        "history": [],
        "context": "context"
    })
    
    test_endpoint("Generate Data", "POST", "/api/generate-data", {
        "data_type": "email",
        "count": 5
    })
    
    test_endpoint("Generate Docs", "POST", "/api/generate-docs", {
        "doc_type": "test_plan",
        "context": "context"
    })

if __name__ == "__main__":
    run_tests()
