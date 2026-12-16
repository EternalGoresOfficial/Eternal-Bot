import argparse
import base64
import re
from pathlib import Path

from playwright.sync_api import Browser, Page, sync_playwright


ROOT = Path(__file__).resolve().parent
PNG = ROOT / 'png'
WITH_BUTTONS = ROOT / 'with-buttons'


def new_page(browser: Browser, width: int, dpr: int) -> tuple[Page, list[str]]:
    page = browser.new_page(
        viewport={'width': width, 'height': 900},
        device_scale_factor=dpr,
    )
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on(
        'console',
        lambda message: errors.append(message.text) if message.type == 'error' else None,
    )
    page.route('http://**/*', lambda route: route.abort())
    page.route('https://**/*', lambda route: route.abort())
    return page, errors


def open_gallery(page: Page) -> None:
    page.goto((ROOT / 'index.html').as_uri())
    page.evaluate('document.fonts.ready.then(() => undefined)')
    page.wait_for_function('window.readyView === "profile"')


def show_view(page: Page, view_id: str) -> None:
    page.evaluate('async id => { await window.showView(id); }', view_id)
    page.wait_for_function('id => window.readyView === id', arg=view_id)


def capture_sheet(browser: Browser, cards: list[Path], target: Path) -> None:
    page, errors = new_page(browser, 1440, 1)
    images = ''.join(
        '<img alt="" src="data:image/png;base64,'
        + base64.b64encode(card.read_bytes()).decode('ascii')
        + '">'
        for card in cards
    )
    page.set_content(
        '<!doctype html><meta charset="utf-8"><style>'
        'html { background: #101014; }'
        'body { margin: 0; }'
        'main { box-sizing: border-box; display: grid; width: 1440px;'
        '       grid-template-columns: repeat(6, minmax(0, 1fr));'
        '       gap: 14px; padding: 20px; align-items: start; }'
        'img { display: block; width: 100%; height: auto; grid-column: span 2; }'
        'img:nth-child(-n+4) { grid-column: span 3; }'
        '</style><main>' + images + '</main>',
        wait_until='load',
    )
    page.evaluate('Promise.all(Array.from(document.images, image => image.decode()))')
    page.locator('main').screenshot(path=target, scale='css')
    assert not errors, '\n'.join(errors)
    page.close()


def check_view(page: Page, view_id: str, width: int, views: set[str]) -> None:
    targets = page.locator('[data-to]').evaluate_all(
        'elements => elements.map(element => element.dataset.to)'
    )
    unknown = sorted(set(targets) - views)
    assert not unknown, f'{view_id}: unknown navigation targets {unknown}'

    actions = page.locator('#actions').locator('button, a[href]')
    assert actions.count(), f'{view_id}: missing action buttons'
    for action in actions.all():
        assert action.is_visible(), f'{view_id}: action button is hidden'
    if view_id in ('profile', 'profile-solo'):
        clan_button = page.locator('#actions [data-to="clan"]')
        has_clan = view_id == 'profile' and page.evaluate('Boolean(data.players.one.clan)')
        assert clan_button.count() == int(has_clan), f'{view_id}: wrong clan action'
        assert page.locator('#card [data-clan-membership]').count() == int(has_clan)

    overflow = page.locator('#card').evaluate(
        'element => [element.scrollWidth - element.clientWidth,'
        '            element.scrollHeight - element.clientHeight]'
    )
    assert max(overflow) <= 0, f'{view_id} at {width}px: card overflow {overflow}'
    document_width = page.evaluate(
        'Math.max(document.body.scrollWidth, document.documentElement.scrollWidth)'
    )
    assert document_width <= width, f'{view_id} at {width}px: page extends to {document_width}px'


def main() -> None:
    parser = argparse.ArgumentParser(description='Export mockup cards as PNGs.')
    parser.add_argument('views', nargs='*', help='View IDs to export. Default: all views.')
    args = parser.parse_args()
    PNG.mkdir(exist_ok=True)
    WITH_BUTTONS.mkdir(exist_ok=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel='chrome',
            args=['--disable-lcd-text'],
            headless=True,
        )
        desktop, desktop_errors = new_page(browser, 1020, 2)
        open_gallery(desktop)
        views = desktop.evaluate('window.exportsList')
        assert isinstance(views, list) and len(views) == 13, 'Expected exactly 13 views'
        assert views[:2] == ['profile', 'profile-solo'], 'Show both profiles side by side'
        for view_id in views:
            assert isinstance(view_id, str) and re.fullmatch(r'[A-Za-z0-9_-]+', view_id), (
                f'Invalid view name: {view_id!r}'
            )
        view_set = set(views)
        assert len(view_set) == len(views), 'View names must be distinct'
        unknown = set(args.views) - view_set
        if unknown:
            parser.error(f'Unknown view IDs: {", ".join(sorted(unknown))}')
        selected = list(dict.fromkeys(args.views)) if args.views else views

        for view_id in selected:
            show_view(desktop, view_id)
            check_view(desktop, view_id, 1020, view_set)
            desktop.locator('#card').screenshot(path=PNG / f'{view_id}.png', scale='device')
            desktop.locator('#preview').screenshot(
                path=WITH_BUTTONS / f'{view_id}.png', scale='css'
            )
        desktop.close()

        narrow = [view_id for view_id in ('profile', 'profile-solo', 'compare', 'clan') if view_id in selected]
        mobile_errors = []
        if narrow:
            mobile, mobile_errors = new_page(browser, 390, 2)
            open_gallery(mobile)
            for view_id in narrow:
                show_view(mobile, view_id)
                check_view(mobile, view_id, 390, view_set)
            mobile.close()

        errors = desktop_errors + mobile_errors
        assert not errors, '\n'.join(errors)
        if set(selected) == view_set:
            cards = [PNG / f'{view_id}.png' for view_id in views]
            capture_sheet(browser, cards, ROOT / 'overview.png')
        browser.close()


if __name__ == '__main__':
    main()
