# 🚀 Spec2Test Stream

![Build Status](https://img.shields.io/badge/build-passing-brightgreen)
![License](https://img.shields.io/badge/license-MIT-blue)
![Version](https://img.shields.io/badge/version-1.0.0-orange)

## 📌 Professional Summary

Spec2Test is an Ultra Edition AI TestOps Platform designed to revolutionize quality assurance workflows. By automating the transformation of product requirement documents (PRD) into comprehensive testing artifacts, Spec2Test bridges the gap between product management and engineering. It intelligently extracts requirements from raw documents, generates structured step-by-step test cases, and automatically pushes updates directly to Jira. This architecture removes the friction of manual test authoring, ensuring consistent, high-quality QA alignment throughout the entire software development lifecycle.

## ✨ Key Features

*   **Extracts** actionable requirements and user stories automatically from uploaded PDF, DOCX, and TXT files using LangChain custom chunking logic.
*   **Generates** fully-structured test suites (Title, Prerequisites, Steps, Expected Results) side-by-side with PRD viewing through our sophisticated Generation Engine AI.
*   **Synchronizes** directly with Jira APIs to push generated test cases as sub-tasks into User Stories for trackability.
*   **Leverages** an intelligent QA Buddy Chatbot to answer specific testing-related questions and provide dynamic test case iteration based on immediate context.
*   **Optimizes** test maintenance by comparing PRD versions to identify requirement changes and auto-updating the corresponding test steps.

## 🏗️ Visual Architecture

```mermaid
graph TD
    A[User / QA Engineer] -->|Uploads PRD PRD.pdf/docx| B(Smart File Processor)
    B -->|Chunks & Extracts| C{Data Extraction & Embedding}
    C -->|Stores Context| D[(Vector DB / Context)]
    A -->|Clicks Generate| E[Generation Engine]
    D --> E
    E -->|Generates Test Suite| F(Test Case Storage / UI)
    F -->|Approves & Pushes| G[Jira Integration]
    G -->|Syncs to Issues| H[(Jira Agile Board)]
    A -->|Asks Questions| I[QA Buddy Chatbot]
    D -.-> I
```

## 🚀 Getting Started

### Prerequisites

*   Node.js (v16.0 or higher)
*   Python (3.8 or higher)
*   Git

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/your-username/speck2test.git && cd speck2test

# 2. Install backend dependencies
cd backend && pip install -r requirements.txt && cd ..

# 3. Install frontend dependencies
cd frontend && npm install && cd ..
```

## 💻 Usage Example

Here's an example of how the underlying AI engine transforms a document chunk into test cases:

```python
from services.ai_engine import generate_test_cases

# Example function demonstrating core feature extraction
async def process_prd_chunk(document_text: str):
    prompt_context = "Generate step-by-step test cases (Title, Prerequisites, Steps, Expected Result)."
    test_cases = await generate_test_cases(document_text, prompt_context)
    
    for test in test_cases:
        print(f"Test Title: {test.title}")
        print(f"Expected Result: {test.expected_result}")

# Run the processing module
# process_prd_chunk("User must be able to reset password via email link.")
```

## 🧠 Technical Deep-Dive

Spec2Test was architected explicitly with modularity and scalability in mind. The frontend and backend are decoupled, allowing the React UI to scale independently of the Python AI API layer. By utilizing LangChain for intelligent document chunking and context management, we handled gravity-defying constraints of context windows, ensuring the system can handle large, complex enterprise PRDs without hitting token limits or losing the thread of logic. The modular architecture guarantees the Jira integration and Chatbot modules act interchangeably without causing regressions in core Document Reader functionality.

## 📁 Directory Structure

```text
speck2test/
├── backend/
│   ├── services/
│   │   ├── ai_engine.py
│   │   └── ...
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── lib/
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
└── README.md
```

## 🗺️ Roadmap

*   **V1.0 - Current:** Core document extraction, Test Suite Generation, and basic QA Chatbot functionality.
*   **V1.1 - Planned Improvements:** Two-way Jira synchronization, Visual UI Test auditing overlays, and robust synthetic test data generators.
*   **V2.0 - Future Scale:** Enterprise SSO integration, cross-project analytics dashboard, and automated QA strategy documentation drafts.

## 🤝 Contributing & License

Contributions are always welcome. Please read the contribution guidelines first.

Distributed under the MIT License. See `LICENSE` for more information.
