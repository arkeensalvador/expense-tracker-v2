"""Exercise the production PWA with an isolated subscription and a simulated push service."""
from datetime import datetime, timedelta, timezone
import json
import os
from playwright.sync_api import expect, sync_playwright

origin = 'http://127.0.0.1:4173'
today = datetime.now(timezone(timedelta(hours=8))).date()
posts = []


def api(route):
    if route.request.method == 'GET':
        return route.fulfill(json={'publicKey': 'B' + 'a' * 86})
    posts.append(route.request.post_data_json)
    return route.fulfill(json={'ok': True})


def simulate(page, kind='reminder'):
    # Let the installed worker read its own IndexedDB and render the notification.
    return page.context.service_workers[0].evaluate("""async payload => {
        const event = new PushEvent('push', {data: JSON.stringify(payload)})
        let done, result
        event.waitUntil = promise => { done = promise }
        self.registration.showNotification = async (title, data) => {result = data.body}
        self.dispatchEvent(event)
        await done
        return result
    }""", {'type': kind, 'date': today.isoformat()})


def exercise(browser):
    page = browser.new_page(timezone_id='Asia/Manila')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)
    page.add_init_script("""(() => {
      try { localStorage.setItem('saldo.walkthrough.seen', '1') } catch (e) {}
      Object.defineProperty(Notification, 'permission', {get: () => 'granted'})
      const fake = {
        toJSON: () => ({endpoint:'https://web.push.apple.com/example',
          keys:{auth:'A'.repeat(22),p256dh:'A'.repeat(87)}}),
        unsubscribe: async () => { localStorage.removeItem('sub'); return true }
      }
      PushManager.prototype.subscribe = async options => {
        if (!navigator.userActivation.isActive || !options.userVisibleOnly) throw Error('No gesture')
        localStorage.setItem('sub','1')
        return fake
      }
      PushManager.prototype.getSubscription = async () => localStorage.getItem('sub') ? fake : null
    })()""")
    page.route('**/api/reminders', api)
    page.goto(origin+'/?view=bills', wait_until='networkidle')
    expect(page.get_by_role('heading', name='Upcoming bills', exact=True).first).to_be_visible()
    expect(page).to_have_url(origin+'/')
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    check = lambda name: page.get_by_role('checkbox', name=name, exact=True)
    dialog = page.get_by_role('dialog')
    panel = page.locator('.reminders')

    def choose(name, option):
        page.get_by_role('combobox', name=name, exact=True).click()
        page.get_by_role('option', name=option, exact=True).click()

    button('Settings').click()
    expect(button('Enable notifications')).to_be_enabled()
    expect(check('Hide names and amounts')).to_be_checked()
    assert not posts
    check('7 days').click()
    expect(check('7 days')).to_be_checked()
    button('Enable notifications').click()
    expect(panel.locator('.reminder-status')).to_have_text('On')
    assert posts[-1]['dates'] == []
    button('Send test').click()
    expect(button('Send test')).to_be_enabled()
    assert posts[-1]['action'] == 'test'
    assert 'working' in simulate(page, 'test')
    button('Upcoming bills').click()
    button('Add bill').click()
    button('Due date').click()
    button('Today').click()
    dialog.locator('[name=name]').fill('Electricity')
    dialog.locator('[name=amount]').fill('271')
    choose('Category', 'Subscriptions')
    choose('Account', 'Cash')
    choose('Repeat', 'Weekly')
    with page.expect_request('**/api/reminders'):
        dialog.locator('form button.primary').click()
    expect(dialog).not_to_be_visible()
    assert posts[-1]['dates'] == [(today-timedelta(days=n)).isoformat() for n in (7,3,1,0)]
    assert posts[-1]['dailyFrom'] == (today+timedelta(days=1)).isoformat()
    assert 'Electricity' not in json.dumps(posts) and 'amount' not in json.dumps(posts)
    assert simulate(page) == 'A payment is due today'
    page.reload(wait_until='networkidle')
    button('Settings').click()
    expect(check('7 days')).to_be_checked()
    expect(panel.locator('.reminder-status')).to_have_text('On')
    page.context.set_offline(True)
    check('Recurring bills').click()
    expect(panel.get_by_role('alert')).to_contain_text('Connect to the internet')
    page.context.set_offline(False)
    expect(panel.locator('.reminder-status')).to_have_text('On')
    assert posts[-1]['dates'] == [] and posts[-1]['dailyFrom'] is None
    check('Recurring bills').click()
    expect(check('Recurring bills')).to_be_checked()
    expect(panel.locator('.reminder-status')).to_have_text('On')
    assert posts[-1]['dates'][-1] == today.isoformat()
    if os.getenv('SALDO_SCREENSHOTS'):
        panel.screenshot(path='.qa/notifications.png')
    choose('Appearance', 'Dark')
    expect(page.locator('html')).to_have_class('dark')
    for width in (390, 320):
        page.set_viewport_size({'width':width,'height': 940})
        page.evaluate('window.scrollTo(0,document.body.scrollHeight)')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert button('Turn off').bounding_box()['y'] + 42 <= page.locator('nav.bottom').bounding_box()['y']
        if os.getenv('SALDO_SCREENSHOTS'):
            panel.screenshot(path=f'.qa/notifications{width}.png')
    page.set_viewport_size({'width':1280,'height':900})
    check('Hide names and amounts').click()
    expect(panel.locator('.notice')).to_be_visible()
    body = simulate(page)
    assert 'Electricity' in body and '271.00' in body, body
    page.context.service_workers[0].evaluate("""async () => {
        let done
        const click = new Event('notificationclick')
        click.notification = {close() {}}
        click.waitUntil = promise => { done = promise }
        self.dispatchEvent(click)
        await done
    }""")
    button('Record payment').click()
    with page.expect_request('**/api/reminders'):
        dialog.locator('form button.primary').click()
    expect(dialog).not_to_be_visible()
    assert posts[-1]['dailyFrom'] == (today+timedelta(days=8)).isoformat()
    button('Settings').click()
    button('Turn off').click()
    expect(button('Enable notifications')).to_be_enabled()
    assert posts[-1]['action'] == 'disable'
    assert page.evaluate("localStorage.getItem('sub')") is None
    assert not errors, errors
    page.close()

    safari = browser.new_page(user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')
    safari.add_init_script(
        "try { localStorage.setItem('saldo.walkthrough.seen', '1') } catch (e) {}"
    )
    safari.goto(origin, wait_until='networkidle')
    safari.get_by_role('button', name='Settings', exact=True).click()
    expect(safari.locator('.reminder-info')).to_contain_text('Add to Home Screen')
    expect(safari.get_by_role('button',name='Enable notifications')).to_be_disabled()
    safari.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser)
        browser.close()
        print('Opt-in, private and detailed reminders, tap navigation, payment rescheduling and opt-out passed.')

