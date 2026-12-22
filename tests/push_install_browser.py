"""Open Settings while the first service worker registration is still pending."""
from playwright.sync_api import expect, sync_playwright


def exercise(browser):
    page = browser.new_page(
        viewport={'width': 390, 'height': 844},
        user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
    )
    page.add_init_script("""(() => {
        try { localStorage.setItem('saldo.walkthrough.seen', '1') } catch (e) {}
        Object.defineProperty(navigator, 'standalone', {value: true})
        Object.defineProperty(Notification, 'permission', {value: 'default'})
        const register = navigator.serviceWorker.register.bind(navigator.serviceWorker)
        navigator.serviceWorker.register = (...args) => new Promise((resolve) => {
            window.finishInstall = () => resolve(register(...args))
        })
    })()""")
    page.route('**/api/reminders', lambda route: route.fulfill(json={'publicKey': 'B' + 'a' * 86}))
    page.goto('http://127.0.0.1:4173/', wait_until='networkidle')
    page.get_by_role('button', name='More', exact=True).click()
    with page.expect_response('**/api/reminders'):
        page.get_by_role('button', name='Settings', exact=True).click()
    panel = page.locator('.reminders')
    enable = panel.get_by_role('button', name='Enable notifications')
    expect(enable).to_be_disabled()
    expect(panel.get_by_role('status')).to_have_text('Preparing notifications…')
    page.evaluate('window.finishInstall()')
    expect(enable).to_be_enabled(timeout=10000)
    expect(panel.get_by_role('status')).to_have_count(0)
    expect(panel.get_by_role('button', name='Retry')).to_have_count(0)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        exercise(chromium)
        chromium.close()
        print('First launch enables notification setup without a reload or retry.')
