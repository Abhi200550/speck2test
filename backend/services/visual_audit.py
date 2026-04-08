import asyncio
import google.generativeai as genai
import os
import base64

api_key = os.getenv("GEMINI_API_KEY", "")
if api_key:
    genai.configure(api_key=api_key)

try:
    from playwright.async_api import async_playwright
    PLAYWRIGHT_INSTALLED = True
except ImportError:
    PLAYWRIGHT_INSTALLED = False

async def run_visual_audit(url: str) -> dict:
    if not PLAYWRIGHT_INSTALLED:
        return {"error": "", "report": "Mock Report: Playwright not installed. Simulated UI Audit passed with minor contrast issues on the header.", "image_base64": ""}
        
    if not api_key:
        return {"error": "API Key not set", "report": "Mock UI Report for " + url, "image_base64": ""}
    
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            page = await browser.new_page()
            # Wait until network is mostly idle to ensure UI loads
            await page.goto(url, wait_until='networkidle', timeout=30000)
            screenshot_bytes = await page.screenshot(full_page=True)
            await browser.close()
            
        b64_image = base64.b64encode(screenshot_bytes).decode('utf-8')
        
        model = genai.GenerativeModel('gemini-1.5-pro')
        prompt = """You are a Senior UI/UX QA Architect. Analyze this screenshot of a web application and provide a highly professional 'Visual UI Test Audit' report in Markdown format. 
        Evaluate the following categories:
        1. Layout & Alignment (spacing, grid, overlapping elements)
        2. Visual Hierarchy & Typography
        3. Color Contrast & Accessibility (WCAG heuristics)
        4. Obvious Usability/UX friction points
        Highlight any potential defects. Use professional QA terminology."""
        
        response = model.generate_content([
            {'mime_type': 'image/png', 'data': b64_image}, 
            prompt
        ])
        
        return {"report": response.text.strip(), "image_base64": b64_image}
    except Exception as e:
        return {"error": str(e), "report": f"Failed to run visual audit: {e}", "image_base64": ""}
