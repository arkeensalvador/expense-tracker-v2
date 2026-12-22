"""Run against the production preview using isolated, offline browser profiles."""
import os
from playwright.sync_api import expect, sync_playwright


def check_feedback(page, width, dark):
    page.set_default_timeout(5000)
    page.add_init_script(
        "try { localStorage.setItem('saldo.walkthrough.seen', '1') } catch (e) {}"
    )
    page.goto('http://127.0.0.1:4173/', wait_until='networkidle')
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    page.context.set_offline(True)
    page.set_viewport_size({'width': width, 'height': 810})
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    dialog = page.get_by_role('dialog')
    alert = page.get_by_role('alert')
    theme = 'dark' if dark else 'light'
    tokens = {
        'light': ('rgb(255, 255, 255)', 'rgb(167, 53, 43)', 'rgb(255, 240, 237)', 'rgb(254, 244, 217)'),
        'dark': ('rgb(25, 35, 48)', 'rgb(255, 171, 163)', 'rgb(64, 41, 46)', 'rgb(70, 57, 32)'),
    }
    surface, error, tint, warning = tokens[theme]

    def capture(label):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if os.environ.get('SALDO_SCREENSHOTS'):
            page.screenshot(path=f'.qa/{label}-{theme}-{width}.png', animations='disabled')

    def check_toast(kind):
        item = page.locator(f'.notification[data-type="{kind}"][data-front="true"]')
        expect(item).to_have_css('opacity', '1')
        expect(item).to_have_css('background-color', surface)
        expect(item).to_have_css('border-radius', '14px')
        expect(item.locator('.notification-close')).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
        assert 'DM Sans' in item.evaluate('el => getComputedStyle(el).fontFamily')
        assert item.evaluate('el => el.getBoundingClientRect().left >= 10 && el.getBoundingClientRect().right <= innerWidth - 10')
        if kind == 'error':
            expect(item.locator('.notification-icon')).to_have_css('color', error)
            expect(item.locator('.notification-icon')).to_have_css('background-color', tint)
        capture(kind)
        return item

    if dark:
        button('Dark mode').click()
        page.wait_for_function("document.documentElement.classList.contains('dark')")
    button('Accounts').click()
    button('Add account').click()
    name = dialog.locator('[name=name]')
    amount = dialog.locator('[name=amount]')
    amount.fill('9.555')
    submit = dialog.locator('form button.primary')
    submit.click()
    expect(alert).to_have_count(2)
    expect(alert.first).to_have_css('color', error)
    expect(amount).to_have_css('border-color', error)
    for field in [name, amount]:
        expect(field).to_have_attribute('aria-invalid', 'true')
        assert field.evaluate("el => !!document.getElementById(el.getAttribute('aria-describedby'))")
    capture('validation')
    name.fill('Travel fund')
    amount.fill('850.50')
    expect(alert).to_have_count(0)
    submit.click()
    item = check_toast('success')
    expect(item).to_contain_text('Account added')
    button('Dismiss notification').click()
    expect(item).to_have_count(0)

    button('Delete account Travel fund').click()
    confirmation = dialog.get_by_role('textbox')
    confirmation.fill('Delete')
    expect(confirmation).to_have_attribute('aria-invalid', 'true')
    expect(alert).to_have_css('color', error)
    expect(button('Delete account')).to_be_disabled()
    confirmation.fill('delete')
    expect(alert).to_have_count(0)
    button('Cancel').click()
    button('Transfer').click()
    button('Date and time').click()
    clock = page.get_by_label('Time (24h)')
    clock.fill('26:04')
    expect(clock).to_have_css('border-color', error)
    expect(alert).to_have_css('color', error)
    expect(button('Done')).to_be_disabled()
    capture('clock')
    clock.fill('10:30')
    button('Done').click()
    button('Cancel').click()

    if width < 960:
        button('More').click()
    button('Settings').click()
    expect(page.locator('.notice')).to_have_css('background-color', warning)
    page.locator('input[type=file]').set_input_files({
        'name': 'invalid.json', 'mimeType': 'application/json', 'buffer': b'{}'
    })
    expect(alert).to_contain_text('JSON backup exported from Saldo')
    expect(alert).to_have_css('color', error)
    expect(alert).to_have_css('background-color', tint)
    alert.scroll_into_view_if_needed()
    capture('import')
    page.evaluate("window.showDirectoryPicker = async () => ({requestPermission: async () => 'denied'})")
    button('Choose Backup Folder').click()
    item = check_toast('error')
    if width >= 960:
        button('Light mode' if dark else 'Dark mode').click()
        other = tokens['light' if dark else 'dark']
        expect(item).to_have_css('background-color', other[0])
        expect(item.locator('.notification-icon')).to_have_css('background-color', other[2])
    button('Dismiss notification').click()
    expect(item).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        try:
            for width in [1280, 320]:
                for dark in [False, True]:
                    page = browser.new_page()
                    errors = []
                    page.on('pageerror', lambda err: errors.append(str(err)))
                    check_feedback(page, width, dark)
                    assert not errors, errors
                    page.close()
            print('Light and dark toasts, dismissals, field errors, backup messages and theme switching passed.')
        finally:
            browser.close()
