def export_to_code(scenarios: list, framework: str) -> str:
    if framework.lower() == 'playwright':
        return _export_playwright(scenarios)
    elif framework.lower() == 'cypress':
        return _export_cypress(scenarios)
    else:
        return "// Unsupported framework"

def _export_playwright(scenarios: list) -> str:
    code = "import { test, expect } from '@playwright/test';\n\n"
    for s in scenarios:
        code += f"test('{s['title']} ({s['type']})', async ({{ page }}) => {{\n"
        code += f"  // Risk Level: {s['risk']} | Smoke Test: {s.get('smoke_test', False)}\n"
        code += f"  // Description: {s['description']}\n"
        if s.get('test_data'):
            code += f"  // Suggested Test Data: {s['test_data']}\n"
        code += "\n  await page.goto('/');\n"
        code += "  try {\n"
        code += "    // TODO: Add primary UI locators\n"
        if s['type'] == 'positive' or s['type'] == 'api':
             code += "    // await expect(page).toHaveURL(/.*success/);\n"
        elif s['type'] == 'negative':
             code += "    // await expect(page.locator('.error-message')).toBeVisible();\n"
        code += "  } catch (error) {\n"
        code += "    console.warn(`[Self-Healing triggered for: ${test.info().title}]`);\n"
        code += "    // Fallback: AI indicates that 'button[type=submit]' or '#login-btn' may have been renamed.\n"
        code += "    // await page.locator('text=\"Submit\"').click(); // Semantic fallback\n"
        code += "    throw error;\n"
        code += "  }\n"
        code += "});\n\n"
    return code

def _export_cypress(scenarios: list) -> str:
    code = "describe('Generated Test Suite', () => {\n"
    for s in scenarios:
        code += f"  it('{s['title']} ({s['type']})', () => {{\n"
        code += f"    // Risk Level: {s['risk']} | Smoke Test: {s.get('smoke_test', False)}\n"
        code += f"    // Description: {s['description']}\n"
        if s.get('test_data'):
            code += f"    // Suggested Test Data: {s['test_data']}\n"
        code += "\n    cy.visit('/');\n"
        code += "    // TODO: Add auto-generated steps based on UI\n"
        if s['type'] == 'positive' or s['type'] == 'api':
             code += "    // cy.url().should('include', 'success');\n"
        elif s['type'] == 'negative':
             code += "    // cy.get('.error-message').should('be.visible');\n"
        code += "  });\n\n"
    code += "});\n"
    return code
