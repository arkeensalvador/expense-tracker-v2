"""Run against npm run preview with Playwright and Chromium installed."""
from playwright.sync_api import Page, expect, sync_playwright

ORIGIN = 'http://127.0.0.1:4173/'
EXPECTED_STEPS = 25


def walk(page: Page):
    total = 0
    titles = []
    page.wait_for_selector('.tour-ring')
    while True:
        page.wait_for_timeout(260)
        total += 1
        card = page.locator('.tour-card')
        expect(card).to_be_visible()
        title = page.locator('#tour-title').inner_text()
        titles.append(title)
        expect(page.locator('.tour-step-label')).to_have_text(
            f'Step {total} of {EXPECTED_STEPS}'
        )
        vw, vh = page.evaluate('[innerWidth, innerHeight]')
        box = card.bounding_box()
        assert box and box['x'] >= -1 and box['y'] >= -1, (total, title, 'card off top/left', box)
        assert (
            box['x'] + box['width'] <= vw + 1 and box['y'] + box['height'] <= vh + 1
        ), (total, title, 'card off bottom/right', box, vw, vh)
        nav = page.locator('nav.bottom')
        if nav.is_visible():
            nav_box = nav.bounding_box()
            assert box['y'] + box['height'] <= nav_box['y'] + 0.5, (
                total,
                title,
                'card covers the bottom nav',
                box,
                nav_box,
            )
        ring = page.locator('.tour-ring')
        expect(ring).to_have_count(1)
        r = ring.bounding_box()
        assert r and r['width'] > 8 and r['height'] > 8, (total, title, 'missing spotlight', r)
        button = page.locator('.tour-footer .btn.primary')
        if button.inner_text().strip() == 'Finish':
            button.click()
            break
        assert total < EXPECTED_STEPS + 1, 'Walkthrough did not finish'
        page.keyboard.press('ArrowRight')
        expect(page.locator('#tour-title')).not_to_have_text(title)
        page.wait_for_selector('.tour-ring')
    expect(page.locator('.tour-card')).to_have_count(0)
    expect(page.get_by_role('heading', name='Guide', exact=True)).to_be_visible()
    return titles


def exercise(page: Page):
    page.set_default_timeout(8000)
    page.goto(ORIGIN, wait_until='networkidle')
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    # A fresh visit opens the Welcome to Saldo intro automatically.
    expect(page.locator('.tour-welcome')).to_be_visible()
    expect(page.locator('#tour-welcome-title')).to_have_text('Welcome to Saldo')
    expect(page.locator('.tour-welcome')).to_contain_text('Philippine pesos')
    expect(page.locator('.tour-ring')).to_have_count(0)
    page.get_by_role('button', name='Next', exact=True).click()
    expect(page.locator('.tour-welcome')).to_have_count(0)
    titles = walk(page)
    assert titles[0] == 'Find your way around'
    assert len(titles) == EXPECTED_STEPS
    assert page.evaluate("localStorage.getItem('saldo.onboarding.seen')") == '1'

    # Later visits start on the Dashboard without the tour.
    page.reload(wait_until='networkidle')
    expect(page.locator('.tour-card')).to_have_count(0)
    expect(page.get_by_role('heading', name='Dashboard', exact=True)).to_be_visible()

    # The tour can be replayed from the Guide, with keyboard step navigation,
    # focus containment and Escape.
    page.get_by_role('button', name='Guide', exact=True).click()
    page.get_by_role('button', name='Start walkthrough').click()
    expect(page.locator('.tour-welcome')).to_be_visible()
    expect(page.locator('#tour-welcome-title')).to_have_text('Welcome to Saldo')
    page.get_by_role('button', name='Next', exact=True).click()
    expect(page.locator('.tour-welcome')).to_have_count(0)
    page.wait_for_selector('.tour-ring')
    page.keyboard.press('ArrowRight')
    expect(page.locator('.tour-step-label')).to_have_text(f'Step 2 of {EXPECTED_STEPS}')
    page.locator('.tour-footer .btn').filter(has_text='Back').click()
    expect(page.locator('.tour-step-label')).to_have_text(f'Step 1 of {EXPECTED_STEPS}')
    page.wait_for_selector('.tour-ring')
    for _ in range(6):
        page.keyboard.press('Tab')
        assert page.evaluate("!!document.activeElement.closest('.tour-card')"), (
            'Focus escaped the walkthrough'
        )
    page.keyboard.press('Escape')
    expect(page.locator('.tour-card')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        desktop = browser.new_page(viewport={'width': 1440, 'height': 950})
        exercise(desktop)
        desktop.close()

        mobile = browser.new_page(viewport={'width': 390, 'height': 844})
        mobile.set_default_timeout(8000)
        mobile.goto(ORIGIN, wait_until='networkidle')
        expect(mobile.locator('.tour-welcome')).to_be_visible()
        expect(mobile.locator('#tour-welcome-title')).to_have_text('Welcome to Saldo')
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        nav = mobile.locator('nav.bottom')
        nav_box = nav.bounding_box()
        welcome_box = mobile.locator('.tour-welcome').bounding_box()
        assert welcome_box['y'] + welcome_box['height'] <= nav_box['y'] + 0.5
        mobile.get_by_role('button', name='Next', exact=True).click()
        assert len(walk(mobile)) == EXPECTED_STEPS
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        assert mobile.evaluate("localStorage.getItem('saldo.onboarding.seen')") == '1'
        mobile.reload(wait_until='networkidle')
        expect(mobile.locator('.tour-card')).to_have_count(0)
        # The bottom navigation stays fixed above the bottom edge while scrolling.
        nav_box = nav.bounding_box()
        assert nav_box and nav_box['y'] + nav_box['height'] >= 844 - 20, nav_box
        nav_top = nav_box['y']
        mobile.evaluate('window.scrollTo(0, 500)')
        mobile.wait_for_timeout(120)
        nav_box = nav.bounding_box()
        assert nav_box and abs(nav_box['y'] - nav_top) < 0.5, nav_box
        mobile.evaluate('window.scrollTo(0, 0)')
        mobile.get_by_role('button', name='More', exact=True).click()
        mobile.get_by_role('button', name='Guide', exact=True).click()
        mobile.get_by_role('button', name='Start walkthrough').click()
        expect(mobile.locator('.tour-welcome')).to_be_visible()
        expect(mobile.locator('#tour-welcome-title')).to_have_text('Welcome to Saldo')
        mobile.get_by_role('button', name='Close walkthrough').click()
        expect(mobile.locator('.tour-welcome')).to_have_count(0)
        mobile.close()
        browser.close()
        print('Guide walkthrough covers every step on desktop and mobile.')
