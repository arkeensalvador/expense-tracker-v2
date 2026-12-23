"""Run against npm run preview with Playwright and Chromium installed."""
import json
from playwright.sync_api import sync_playwright, expect


def check_dropdown_spacing(page):
    triggers = page.locator(".control-trigger:visible")
    assert triggers.count() > 0
    for trigger in triggers.all():
        spacing = trigger.evaluate("""async button => {
            const icon = button.lastElementChild
            await Promise.allSettled(icon.getAnimations().map(a => a.finished))
            const frame = button.getBoundingClientRect()
            const arrow = icon.getBoundingClientRect()
            const label = button.querySelector('span').getBoundingClientRect()
            const first = button.firstElementChild.getBoundingClientRect()
            return {
                label: button.getAttribute('aria-label'),
                isSelect: button.matches('.select-trigger'),
                right: icon.classList.contains('lucide-chevron-right'),
                rotation: getComputedStyle(icon).transform,
                start: first.left - frame.left,
                end: frame.right - arrow.right,
                gap: arrow.left - label.right,
                center: (arrow.top + arrow.bottom - frame.top - frame.bottom) / 2
            }
        }""")
        if spacing['isSelect']:
            assert spacing['right'] and spacing['rotation'] == 'none', spacing
        # 14px horizontal padding plus the one-pixel border on each side.
        assert abs(spacing['start'] - 15) < 0.5, spacing
        assert abs(spacing['end'] - 15) < 0.5, spacing
        assert spacing['gap'] >= 11.9, spacing
        assert abs(spacing['center']) < 0.5, spacing


def check_logo(page, dark=False):
    logo = page.get_by_role("img", name="Saldo", exact=True)
    expect(logo).to_have_attribute("src", "/logo/saldo-logo-dark.svg" if dark else "/logo/saldo-logo.svg")
    logo.evaluate("image => image.decode()")
    box = logo.bounding_box()
    assert abs(box["width"] / box["height"] - 204 / 64) < 0.01, box


def exercise(page):
    page.set_default_timeout(5000)
    page.add_init_script(
        "try { localStorage.setItem('saldo.onboarding.seen', '1') } catch (e) {}"
    )
    page.goto('http://127.0.0.1:4173/', wait_until='networkidle')
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    button = lambda name: page.get_by_role("button", name=name, exact=True)
    dialog = page.get_by_role("dialog")
    field = lambda name: dialog.locator(f'[name="{name}"]')
    submit = lambda: dialog.locator('form button.primary').click()

    def confirm_deletion(action):
        prompt = dialog.get_by_role('textbox', name='Type delete to confirm')
        submit_delete = dialog.get_by_role('button', name=action, exact=True)
        expect(prompt).to_have_value('')
        expect(submit_delete).to_be_disabled()
        prompt.fill('DELETE')
        expect(submit_delete).to_be_disabled()
        prompt.fill('delete')
        expect(submit_delete).to_be_enabled()
        submit_delete.click()
        expect(dialog).not_to_be_visible()

    combo = lambda name: page.get_by_role("combobox",name=name,exact=True)
    def choose(name, option):
        check_dropdown_spacing(page)
        combo(name).click()
        menu = page.get_by_role('listbox')
        expect(menu).to_be_visible()
        expect(page.locator('.select-trigger[data-state="open"] .select-chevron')).to_have_css(
            "transform", "matrix(0, 1, -1, 0, 0, 0)"
        )
        expect(menu).to_have_css('border-radius','13px')
        menu.get_by_role('option', name=option, exact=True).click()
        expect(menu).not_to_be_visible()
        expect(combo(name)).to_have_text(option)
        check_dropdown_spacing(page)

    def calendar(label):
        button(label).click()
        popup = page.get_by_role("dialog", name=label+' calendar',exact=True)
        expect(popup).to_be_visible()
        expect(popup).to_have_css('border-radius','13px')
        for heading in popup.get_by_role('columnheader').all():
            expect(heading).to_have_css('text-align', 'center')
        return popup

    date_range = combo("Date range")
    date_range.press('Enter')
    expect(page.get_by_role("option",name="This month")).to_have_attribute("data-state","checked")
    expect(page.get_by_role("option",name="This month")).to_be_focused()
    page.keyboard.press('ArrowUp')
    expect(page.get_by_role("option",name="This week")).to_be_focused()
    page.keyboard.press('Enter')
    expect(date_range).to_have_text("This week")
    choose("Date range","Custom range")
    expect(page.get_by_label('From date')).to_be_visible()
    popup = calendar('From date')
    expect(popup.get_by_role("grid")).to_be_visible()
    expect(popup.locator('th[scope="col"]')).to_have_count(7)
    page.keyboard.press('ArrowLeft')
    page.keyboard.press('Enter')
    expect(popup).not_to_be_visible()
    expect(button('From date')).not_to_have_text(button('To date').inner_text())
    calendar('To date').get_by_role('button',name='Today',exact=True).click()
    choose("Date range","This month")
    button("Add income").click()
    popup = calendar("Date and time")
    time = popup.get_by_label("Time (24h)")
    time.fill("25:90")
    expect(time).to_have_attribute("aria-invalid", "true")
    expect(popup.get_by_role("alert")).to_contain_text("00:00 to 23:59")
    expect(popup.get_by_role("button",name="Done")).to_be_disabled()
    time.fill("13:05")
    popup.get_by_role("button",name="Done").click()
    expect(button("Date and time")).to_contain_text("13:05")
    field("amount").fill("12500.50")
    submit()
    expect(dialog.get_by_role("alert")).to_have_text("Choose a category.")
    choose("Category","Salary")
    field('description').fill("Pay day")
    submit()
    expect(page.locator(".balance-number")).to_have_text("₱12,500.50")
    page.context.set_offline(True)
    page.reload(wait_until="networkidle")
    check_logo(page)
    expect(page.locator(".balance-number")).to_have_text("₱12,500.50")
    button("Add expense").click()
    field("amount").fill("250.25")
    choose("Category","Groceries")
    choose("Payment method","E-wallet")
    field("description").fill('Market')
    dialog.locator('input[type=file]').set_input_files('public/logo/favicon-16.png')
    submit()
    expect(page.locator(".balance-number")).to_have_text("₱12,250.25")
    expenses_donut = page.locator(".panel").filter(
        has=page.get_by_role("heading", name="Expenses by category", exact=True)
    )
    sector = expenses_donut.locator("path.recharts-sector")
    expect(sector).to_have_count(1)
    assert sector.evaluate("el => el.getTotalLength()") > 790
    for width in (451, 320, 1440):
        page.set_viewport_size({"width": width, "height": 901})
        for title in ("Expenses by category", "Account balances"):
            chart = page.locator(".panel").filter(has=page.get_by_role("heading", name=title, exact=True))
            ring = chart.locator("path.recharts-sector")
            expect(ring).to_have_count(1)
            page.wait_for_function("""title => {
                const heading = [...document.querySelectorAll('.panel h2')].find(h => h.textContent === title)
                const path = heading?.closest('.panel').querySelector('path.recharts-sector')
                if (!path) return false
                const box = path.getBoundingClientRect()
                const svg = path.ownerSVGElement.getBoundingClientRect()
                return Math.abs(svg.width - path.closest('.recharts-responsive-container').clientWidth) <= 1 &&
                    box.top > svg.top && box.bottom < svg.bottom &&
                    box.left > svg.left && box.right < svg.right &&
                    Math.abs(box.height - box.width) < 1
            }""", arg=title)
    page.set_viewport_size({"width": 1440, "height": 950})
    button("Set monthly budget").click()
    calendar("Month").get_by_role("button",name="This month",exact=True).click()
    field("amount").fill('500')
    submit()
    expect(page.locator('.gauge b')).to_have_text("50%")
    button('Budgets').click()
    popup = calendar('Budget month')
    popup.get_by_role("button",name="Next year").click()
    popup.locator(".months-grid button").first.click()
    expect(button("Budget month")).to_contain_text("January")
    button("Transactions").click()
    calendar('From date').get_by_role('button',name='Today',exact=True).click()
    calendar('From date').get_by_role('button',name='Clear',exact=True).click()
    expect(button('From date')).to_have_text('From date')
    choose("Type","Expense")
    choose("Category","Groceries (expense)")
    choose("Account","Cash")
    choose("Sort by","Highest amount")
    button("Edit").first.click()
    field("amount").fill("255")
    button("Remove receipt").click()
    confirm_deletion('Save changes')
    expect(page.get_by_text('−₱255.00', exact=True)).to_be_visible()
    button("Add transaction").click()
    dialog.get_by_text("transfer",exact=True).click()
    field('amount').fill('100')
    choose('To account','GCash')
    submit()
    button("Dashboard").click()
    expect(page.locator(".balance-number")).to_have_text("₱12,245.50")
    button("Savings goals").click()
    button("Add goal").click()
    field('name').fill('Travel')
    field('amount').fill('20000')
    popup = calendar('Target date')
    popup.locator('.calendar-caption').click()
    popup.get_by_role('button',name='Next year').click()
    popup.locator('.months-grid button').nth(4).click()
    popup.locator('td:not([data-outside]) button').first.click()
    expect(button("Target date")).to_contain_text("May 1,")
    submit()
    button("Add savings").click()
    field("amount").fill("2500")
    submit()
    expect(page.get_by_text('12%',exact=True)).to_be_visible()
    button('Reports').click()
    choose("Group expenses by","Weekly")
    choose("Report account","Cash")
    choose("Report account","All accounts")
    for label in ['CSV','Excel']:
        with page.expect_download() as info:
            button(label).click()
        assert "Market" in info.value.path().read_text(encoding="utf8")
    button("Settings").click()
    with page.expect_download() as info:
        button("Export JSON").click()
    backup = info.value.path()
    original = json.loads(backup.read_text(encoding="utf8"))
    assert len(original["data"]["transactions"]) == 3
    assert any(t["date"].endswith("T13:05") and t["description"]=="Pay day" for t in original["data"]["transactions"])
    page.locator('input[type=file]').set_input_files(backup)
    choose("Restore method","Replace all data")
    dialog.get_by_role('checkbox').check()
    confirm_deletion('Restore data')
    expect(page.get_by_text("Automatic backups are paused",exact=False).first).to_be_visible()
    expect(page.get_by_text("Restore safety snapshot",exact=False)).to_be_visible()

    # Replace the picker only. Chromium supplies a real, isolated directory and writable stream.
    page.evaluate("""window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('daily', {create: true})""")
    button("Choose Backup Folder").click()
    enable = page.get_by_role("dialog", name="Enable daily backups?")
    expect(enable).to_contain_text("daily")
    expect(enable).to_have_css("border-radius", "18px")
    expect(enable.get_by_role("button", name="Cancel")).to_be_focused()
    page.keyboard.press("Escape")
    expect(page.locator('dd').get_by_text("None selected")).to_be_visible()
    button("Choose Backup Folder").click()
    button("Enable backups").click()
    expect(page.locator('dd').get_by_text("Backup Successful")).to_be_visible()
    async_read="""async () => {
        const dir = await window.showDirectoryPicker()
        const names = []
        for await (const name of dir.keys()) names.push(name)
        if (names.length!==1) throw Error("unexpected file count")
        return JSON.parse(await (await (await dir.getFileHandle(names[0])).getFile()).text())
    }"""
    assert page.evaluate(async_read)['data']==original['data']
    # Restore with a configured folder to check the resume confirmation.
    page.locator('input[type=file]').set_input_files(backup)
    choose("Restore method","Replace all data")
    dialog.get_by_role('checkbox').check()
    confirm_deletion('Restore data')
    automatic = page.get_by_role("checkbox", name="Enable Automatic Backup")
    expect(automatic).not_to_be_checked()
    automatic.click()
    expect(dialog).to_contain_text("Resume automatic backups?")
    button("Cancel").click()
    expect(automatic).not_to_be_checked()
    automatic.click()
    button("Resume backups").click()
    expect(automatic).to_be_checked()
    expect(page.locator('dd').get_by_text("Backup Successful")).to_be_visible()
    choose("Appearance","Dark")
    page.wait_for_function("document.documentElement.classList.contains('dark')")
    page.wait_for_function("async () => (await ("+async_read+")()).data.settings[0].theme==='dark'")
    button("Dashboard").click()
    choose("Chart view","Monthly spending")
    expect(page.get_by_text("Expenses · Last 12 months")).to_be_visible()
    for width in [1440,1024,768,390,320]:
        page.set_viewport_size({"width":width,"height":900})
        page.wait_for_timeout(150)
        check_logo(page, dark=True)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
        check_dropdown_spacing(page)
    button("Add transaction").click()
    expect(field('amount')).to_be_visible()
    assert page.evaluate(
        """() => [...document.querySelectorAll(
          "input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=color])"
        )].every(el => parseFloat(getComputedStyle(el).fontSize) >= 16)"""
    )
    check_dropdown_spacing(page)
    popup = calendar("Date and time")
    assert page.evaluate(
        """() => [...document.querySelectorAll(
          "input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=color])"
        )].every(el => parseFloat(getComputedStyle(el).fontSize) >= 16)"""
    )
    assert popup.evaluate("el => el.getBoundingClientRect().right <= innerWidth && el.getBoundingClientRect().left >= 0")
    page.keyboard.press('Escape')
    expect(button('Date and time')).to_be_focused()
    combo('Category').click()
    page.keyboard.press('Escape')
    expect(dialog).to_be_visible()
    expect(combo('Category')).to_be_focused()
    dialog.get_by_role("button",name="Close").click()
    button("More").click()
    button("Settings").click()
    expect(page.locator("dd").get_by_text("Backup Successful")).to_be_visible()
    choose("Appearance","Light")
    check_logo(page)
    expect(page.locator("html")).not_to_have_class('dark')
    page.set_viewport_size({"width":1280,"height":800})
    button("Categories").click()
    page.locator(".row").filter(has_text="Groceries").get_by_role("button",name="Delete").click()
    expect(button("Reassign and delete")).to_be_disabled()
    choose('Replacement category','Food & Drinks')
    confirm_deletion('Reassign and delete')
    expect(page.locator(".row").filter(has_text="Groceries")).to_have_count(0)
    page.locator(".row").filter(has_text="Rent").get_by_role("button",name="Delete").click()
    confirm_deletion('Delete category')
    button("Accounts").click()
    button("Add account").click()
    choose("Icon","Landmark")
    field("name").fill("Reserve")
    field("amount").fill("100")
    submit()
    expect(page.get_by_text("Reserve",exact=True)).to_be_visible()
    button("Delete account Cash").click()
    expect(dialog).to_contain_text("linked to")
    expect(dialog.get_by_role("textbox")).to_have_count(0)
    page.keyboard.press('Escape')
    reserve = page.locator(".account-row").filter(has_text="Reserve")
    archive = reserve.get_by_role("button", name="Archive", exact=True)
    archive.click()
    expect(dialog).to_contain_text("Archive Reserve?")
    expect(dialog.locator(".modal-close")).to_have_css("width", "32px")
    button("Cancel").click()
    expect(archive).to_be_focused()
    expect(reserve).not_to_contain_text("(archived)")
    archive.click()
    button("Archive account").click()
    expect(reserve).to_contain_text("(archived)")
    page.set_viewport_size({"width":320,"height":740})
    button("Delete account Reserve").click()
    expect(dialog).to_contain_text("₱100.00")
    confirm = dialog.get_by_role("textbox", name="Type delete to confirm")
    delete = button("Delete account")
    expect(delete).to_be_disabled()
    for text in ["delet", "Delete", "delete ", " delete"]:
        confirm.fill(text)
        expect(delete).to_be_disabled()
        confirm.press("Enter")
        expect(dialog).to_be_visible()
    confirm.fill("delete")
    expect(delete).to_be_enabled()
    button("Cancel").click()
    button("Delete account Reserve").click()
    expect(confirm).to_have_value("")
    expect(delete).to_be_disabled()
    confirm.fill("delete")
    delete.click()
    expect(reserve).to_have_count(0)
    page.set_viewport_size({"width":1280,"height":800})
    button("Delete account Maya").click()
    confirm.fill("delete")
    delete.click()
    expect(dialog).not_to_be_visible()
    expect(page.locator(".account-row").filter(has_text="Maya")).to_have_count(0)
    page.reload(wait_until="networkidle")
    button("Accounts").click()
    expect(button("Delete account Cash")).to_be_visible()
    expect(button("Delete account Maya")).to_have_count(0)
    expect(reserve).to_have_count(0)
    button("Upcoming bills").click()
    button("Add bill").click()
    calendar("Due date").get_by_role("button",name="Today",exact=True).click()
    field("name").fill("Mobile plan")
    field("amount").fill("299")
    choose("Category","Subscriptions")
    choose("Account","Cash")
    choose("Repeat","Weekly")
    submit()
    button("Record payment").click()
    submit()
    button("Delete").click()
    confirm_deletion('Delete bill')
    button("Transactions").click()
    expect(page.get_by_text('Mobile plan',exact=True)).to_be_visible()
    page.get_by_label("Search transactions").fill("Mobile plan")
    page.get_by_label("Select all results").check()
    button("Delete selected (1)").click()
    button("Cancel").click()
    button("Delete selected (1)").click()
    confirm_deletion('Delete selected')
    expect(page.get_by_text('Mobile plan',exact=True)).to_have_count(0)
    page.get_by_label("Search transactions").fill("Market")
    button("Duplicate").click()
    submit()
    duplicate = page.get_by_role("dialog", name="Possible duplicate transaction")
    expect(duplicate).to_contain_text("₱255.00")
    page.keyboard.press("Escape")
    expect(field("amount")).to_have_value("255")
    submit()
    duplicate.get_by_role("button", name="Save anyway").click()
    expect(page.get_by_text("Market",exact=True)).to_have_count(2)
    for _ in range(2):
        button('Delete').first.click()
        confirm_deletion('Delete transaction')
    expect(page.get_by_text("Market",exact=True)).to_have_count(0)
    button('Budgets').click()
    button('Delete').click()
    confirm_deletion('Delete budget')
    button('Savings goals').click()
    button('Delete').click()
    confirm_deletion('Delete goal')
    # Exercise the fallback in a new profile without a picker.
    fallback = page.context.browser.new_page()
    fallback.add_init_script("delete window.showDirectoryPicker")
    fallback.add_init_script(
        "try { localStorage.setItem('saldo.onboarding.seen', '1') } catch (e) {}"
    )
    fallback.goto("http://127.0.0.1:4173/", wait_until="networkidle")
    fallback.get_by_role("button", name="Settings", exact=True).click()
    expect(fallback.get_by_text("This browser cannot overwrite",exact=False)).to_be_visible()
    expect(fallback.get_by_role("button",name="Choose Backup Folder")).to_have_count(0)
    expect(fallback.get_by_role("button",name="Export JSON")).to_be_visible()
    fallback.close()
    print("Offline CRUD, balances, budget, goals, reports, JSON restore, daily writes and responsive layouts passed.")


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        page=browser.new_page(viewport={"width":1440,"height":950})
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.on("dialog", lambda d: (errors.append("Unexpected browser dialog: " + d.message), d.dismiss()))
        try:
            exercise(page)
            assert not errors,errors
        except Exception:
            print(page.locator("body").inner_text()[-1100:].encode('ascii','replace'),errors)
            raise
        finally:
            browser.close()
