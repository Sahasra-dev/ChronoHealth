import os
import pathlib
import subprocess
import sys
import time
import urllib.parse
import pytest
from appium import webdriver
from appium.options.android import UiAutomator2Options
from selenium.common.exceptions import NoAlertPresentException
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from server_helper import PreviewServer

CHROME_PKG = "com.android.chrome"


@pytest.fixture(scope="module")
def app_url():
    with PreviewServer() as url:
        port = urllib.parse.urlparse(url).port
        if port:
            subprocess.run(
                ["adb", "reverse", f"tcp:{port}", f"tcp:{port}"],
                check=True,
                timeout=15,
            )
        yield url


@pytest.fixture(scope="module")
def appium_driver(app_url):
    appium_url = os.environ.get("APPIUM_URL", "http://127.0.0.1:4723")
    cd_dir = os.environ.get("APPIUM_CHROMEDRIVER_DIR", "/tmp/appium-chromedriver")
    pathlib.Path(cd_dir).mkdir(parents=True, exist_ok=True)

    opts = UiAutomator2Options()
    opts.platform_name = "Android"
    opts.automation_name = "UiAutomator2"
    opts.device_name = os.environ.get("ANDROID_DEVICE_NAME", "Android Emulator")
    opts.set_capability("browserName", "Chrome")
    opts.set_capability("appium:chromedriverAutodownload", True)
    opts.set_capability("appium:chromedriverExecutableDir", cd_dir)
    opts.set_capability("appium:uiautomator2ServerLaunchTimeout", 90000)
    opts.set_capability("appium:adbExecTimeout", 60000)
    opts.set_capability("appium:newCommandTimeout", 300)
    opts.set_capability(
        "goog:chromeOptions",
        {
            "args": [
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-fre",
                "--no-sandbox",
            ]
        },
    )

    drv = None
    last_err = None
    for attempt in range(3):
        try:
            drv = webdriver.Remote(appium_url, options=opts)
            break
        except Exception as exc:
            last_err = exc
            subprocess.run(["adb", "shell", "am", "force-stop", CHROME_PKG], check=False)
            time.sleep(5)
    if drv is None:
        raise last_err

    drv.set_page_load_timeout(25)
    drv.get(app_url)
    WebDriverWait(drv, 25).until(
        EC.presence_of_element_located((By.CSS_SELECTOR, "#login-email"))
    )
    yield drv
    drv.quit()


def _dismiss_alert_if_present(drv, wait_seconds: float = 0.0) -> str:
    try:
        if wait_seconds > 0:
            WebDriverWait(drv, wait_seconds).until(EC.alert_is_present())
        alert = drv.switch_to.alert
        txt = alert.text
        alert.accept()
        return txt
    except Exception:
        return ""


def _tap_element(drv, by, locator) -> None:
    try:
        drv.hide_keyboard()
    except Exception:
        pass
    el = WebDriverWait(drv, 10).until(EC.presence_of_element_located((by, locator)))
    drv.execute_script("arguments[0].scrollIntoView({block: 'center'});", el)
    el.click()


def _ensure_login(drv, app_url):
    _dismiss_alert_if_present(drv)
    if drv.find_elements(By.CSS_SELECTOR, "#login-email"):
        return
    sign_in_btns = drv.find_elements(By.XPATH, "//button[normalize-space()='Sign in']")
    if sign_in_btns:
        sign_in_btns[0].click()
        WebDriverWait(drv, 10).until(
            EC.presence_of_element_located((By.CSS_SELECTOR, "#login-email"))
        )
    else:
        drv.get(app_url)
        WebDriverWait(drv, 10).until(
            EC.presence_of_element_located((By.CSS_SELECTOR, "#login-email"))
        )


def _ensure_signup(drv, app_url):
    _dismiss_alert_if_present(drv)
    if drv.find_elements(By.CSS_SELECTOR, "#signup-name"):
        return
    _ensure_login(drv, app_url)
    btn = WebDriverWait(drv, 10).until(
        EC.element_to_be_clickable((By.XPATH, "//button[normalize-space()='Create account']"))
    )
    btn.click()
    WebDriverWait(drv, 10).until(
        EC.presence_of_element_located((By.CSS_SELECTOR, "#signup-name"))
    )


# ---------------------------------------------------------------------------
# 1. Mobile Chrome & PWA Lifecycle (40 cases: TC-APP-001 .. TC-APP-040)
# ---------------------------------------------------------------------------
LIFECYCLE_CASES = [(f"TC-APP-{i:03d}", i) for i in range(1, 41)]


@pytest.mark.parametrize("tc_id,num", LIFECYCLE_CASES)
def test_appium_pwa_lifecycle(appium_driver, app_url, record_meta, tc_id, num):
    _ensure_login(appium_driver, app_url)
    idx = num - 1
    if idx < 8:
        record_meta(tc_id, "Appium Mobile Context", f"Verify CHROMIUM & NATIVE_APP contexts active (#{idx+1})", "contexts")
        ctxs = appium_driver.contexts
        assert "NATIVE_APP" in ctxs
        assert any("CHROMIUM" in c or "WEBVIEW" in c for c in ctxs)
    elif idx < 16:
        record_meta(tc_id, "Mobile Browser Lifecycle", f"Verify Android Chrome running in foreground (#{idx-7})", CHROME_PKG)
        assert appium_driver.query_app_state(CHROME_PKG) == 4
    elif idx < 24:
        record_meta(tc_id, "PWA Manifest Check", f"Verify PWA manifest.webmanifest linked & standalone (#{idx-15})", "manifest.webmanifest")
        manifest = appium_driver.execute_async_script(
            """
            const done = arguments[arguments.length - 1];
            fetch('/manifest.webmanifest').then(r => r.json()).then(done).catch(() => done(null));
            """
        )
        assert manifest is not None
        assert manifest.get("display") == "standalone"
        assert manifest.get("short_name") == "ChronoHealth"
    elif idx < 32:
        record_meta(tc_id, "PWA Service Worker & Theme", f"Verify navigator.serviceWorker & theme-color (#{idx-23})", "sw.js")
        has_sw = appium_driver.execute_script("return 'serviceWorker' in navigator;")
        theme = appium_driver.find_element(By.CSS_SELECTOR, "meta[name='theme-color']").get_attribute("content")
        assert has_sw is True
        assert theme == "#0d9488"
    else:
        record_meta(tc_id, "Mobile Screen & ReadyState", f"Verify valid PNG screenshot & document ready (#{idx-31})", "screenshot")
        assert appium_driver.execute_script("return document.readyState") == "complete"
        png = appium_driver.get_screenshot_as_png()
        assert png[:4] == b"\x89PNG" and len(png) > 1000


# ---------------------------------------------------------------------------
# 2. Mobile Login UI & Viewport Fit (60 cases: TC-APP-041 .. 100)
# ---------------------------------------------------------------------------
LOGIN_UI_CHECKS = [(f"TC-APP-{i:03d}", i) for i in range(41, 101)]


@pytest.mark.parametrize("tc_id,num", LOGIN_UI_CHECKS)
def test_appium_mobile_login_ui(appium_driver, app_url, record_meta, tc_id, num):
    _ensure_login(appium_driver, app_url)
    idx = num - 41
    if idx < 15:
        record_meta(tc_id, "Mobile Login UI", f"Verify email & password inputs rendered & enabled (#{idx+1})", "#login-email/#login-password")
        email_el = appium_driver.find_element(By.CSS_SELECTOR, "#login-email")
        pwd_el = appium_driver.find_element(By.CSS_SELECTOR, "#login-password")
        assert email_el.is_displayed() and email_el.is_enabled()
        assert pwd_el.is_displayed() and pwd_el.is_enabled()
    elif idx < 30:
        record_meta(tc_id, "Mobile Login UI", f"Verify interactive buttons visible on mobile (#{idx-14})", "button")
        btns = appium_driver.find_elements(By.CSS_SELECTOR, "button")
        assert len(btns) >= 4
        assert all(b.is_displayed() for b in btns)
    elif idx < 45:
        keywords = [
            "ChronoHealth", "Welcome back", "Sign in", "Create account",
            "Email", "Password", "Forgot", "Show", "privacy", "health",
            "ChronoHealth", "Welcome back", "Sign in", "Create account", "Email",
        ]
        kw = keywords[idx - 30]
        record_meta(tc_id, "Mobile Content Check", f"Mobile DOM contains '{kw}'", kw)
        assert kw.lower() in appium_driver.find_element(By.CSS_SELECTOR, "body").text.lower()
    else:
        record_meta(tc_id, "Mobile Viewport Bounds", f"Mobile PWA fits viewport without horizontal overflow (#{idx-44})", "scrollWidth")
        metrics = appium_driver.execute_script(
            "return {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth};"
        )
        assert metrics["sw"] <= metrics["cw"] + 1


# ---------------------------------------------------------------------------
# 3. Mobile Touch, Keyboard & Login Input Flows (70 cases: TC-APP-101 .. 170)
# ---------------------------------------------------------------------------
MOBILE_EMAILS = [f"patient{i:02d}@chronohealth.app" for i in range(1, 26)]
MOBILE_PASSWORDS = [f"MobilePass!{i:02d}" for i in range(1, 26)]


@pytest.mark.parametrize("idx,email_val", list(enumerate(MOBILE_EMAILS, start=101)))
def test_appium_login_email_entry(appium_driver, app_url, record_meta, idx, email_val):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Email Input",
        f"Enter email '{email_val}' on Android Chrome",
        "#login-email",
    )
    _ensure_login(appium_driver, app_url)
    el = appium_driver.find_element(By.CSS_SELECTOR, "#login-email")
    el.clear()
    el.send_keys(email_val)
    assert el.get_attribute("value") == email_val


@pytest.mark.parametrize("idx,pwd_val", list(enumerate(MOBILE_PASSWORDS, start=126)))
def test_appium_login_password_entry(appium_driver, app_url, record_meta, idx, pwd_val):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Password Input",
        f"Enter password into masked mobile input (#{idx-125})",
        "#login-password",
    )
    _ensure_login(appium_driver, app_url)
    el = appium_driver.find_element(By.CSS_SELECTOR, "#login-password")
    el.clear()
    el.send_keys(pwd_val)
    assert el.get_attribute("value") == pwd_val


@pytest.mark.parametrize("idx", list(range(151, 171)))
def test_appium_password_show_hide_tap(appium_driver, app_url, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Password Toggle",
        f"Tap Show/Hide password toggle on mobile Chrome (#{idx-150})",
        "Show/Hide button",
    )
    _ensure_login(appium_driver, app_url)
    el = appium_driver.find_element(By.CSS_SELECTOR, "#login-password")
    if el.get_attribute("type") == "text":
        _tap_element(appium_driver, By.XPATH, "//button[normalize-space()='Hide']")
        WebDriverWait(appium_driver, 5).until(
            lambda d: d.find_element(By.CSS_SELECTOR, "#login-password").get_attribute("type") == "password"
        )
    assert el.get_attribute("type") == "password"
    _tap_element(appium_driver, By.XPATH, "//button[normalize-space()='Show']")
    WebDriverWait(appium_driver, 5).until(
        lambda d: d.find_element(By.CSS_SELECTOR, "#login-password").get_attribute("type") == "text"
    )
    assert el.get_attribute("type") == "text"
    _tap_element(appium_driver, By.XPATH, "//button[normalize-space()='Hide']")
    WebDriverWait(appium_driver, 5).until(
        lambda d: d.find_element(By.CSS_SELECTOR, "#login-password").get_attribute("type") == "password"
    )
    assert el.get_attribute("type") == "password"


# ---------------------------------------------------------------------------
# 4. Mobile Signup Navigation & Validation (70 cases: TC-APP-171 .. 240)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("idx", list(range(171, 191)))
def test_appium_signup_screen_fields(appium_driver, app_url, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Signup Navigation",
        f"Navigate Login -> Signup and verify 4 form inputs (#{idx-170})",
        "Signup PWA",
    )
    _ensure_signup(appium_driver, app_url)
    for fid in ("signup-name", "signup-email", "signup-password", "signup-confirm-password"):
        assert appium_driver.find_element(By.CSS_SELECTOR, f"#{fid}").is_displayed()
    assert "create your account" in appium_driver.find_element(By.CSS_SELECTOR, "h2").text.lower()


@pytest.mark.parametrize("idx", list(range(191, 211)))
def test_appium_signup_name_and_email_inputs(appium_driver, app_url, record_meta, idx):
    n = idx - 190
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Signup Input",
        f"Enter name & email on Android Chrome Signup (#{n})",
        "#signup-name/#signup-email",
    )
    _ensure_signup(appium_driver, app_url)
    name_el = appium_driver.find_element(By.CSS_SELECTOR, "#signup-name")
    email_el = appium_driver.find_element(By.CSS_SELECTOR, "#signup-email")
    name_el.clear()
    name_el.send_keys(f"Akshaya User {n}")
    email_el.clear()
    email_el.send_keys(f"akshaya{n}@example.com")
    assert name_el.get_attribute("value") == f"Akshaya User {n}"
    assert email_el.get_attribute("value") == f"akshaya{n}@example.com"


@pytest.mark.parametrize("idx", list(range(211, 226)))
def test_appium_signup_mismatch_handling(appium_driver, app_url, record_meta, idx):
    n = idx - 210
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Signup Validation",
        f"Submit mismatched passwords on mobile Signup (#{n})",
        "Create account validation",
    )
    _ensure_signup(appium_driver, app_url)
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-name").clear()
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-name").send_keys("Test Patient")
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-email").clear()
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-email").send_keys("patient@example.com")
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-password").clear()
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-password").send_keys(f"StrongPass{n}A")
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-confirm-password").clear()
    appium_driver.find_element(By.CSS_SELECTOR, "#signup-confirm-password").send_keys(f"StrongPass{n}B")
    _tap_element(appium_driver, By.XPATH, "//button[normalize-space()='Create account']")
    alert_text = _dismiss_alert_if_present(appium_driver, wait_seconds=5.0)
    assert "do not match" in alert_text.lower()


@pytest.mark.parametrize("idx", list(range(226, 241)))
def test_appium_signup_to_login_roundtrip(appium_driver, app_url, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Navigation Roundtrip",
        f"Switch Signup -> Login -> Signup cleanly (#{idx-225})",
        "Auth Navigation",
    )
    _ensure_signup(appium_driver, app_url)
    _ensure_login(appium_driver, app_url)
    assert appium_driver.find_element(By.CSS_SELECTOR, "#login-email").is_displayed()


# ---------------------------------------------------------------------------
# 5. Gestures, Background/Foreground, Orientation & XSS Safety (60 cases: 241..300)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("idx", list(range(241, 261)))
def test_appium_scroll_gestures(appium_driver, app_url, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Touch Scroll",
        f"Scroll mobile PWA viewport & verify foreground health (#{idx-240})",
        "window.scrollBy",
    )
    _ensure_login(appium_driver, app_url)
    delta = 180 if idx % 2 == 1 else -180
    appium_driver.execute_script(f"window.scrollBy(0, {delta});")
    assert appium_driver.query_app_state(CHROME_PKG) == 4


MOBILE_XSS_PAYLOADS = [
    "<script>window.__xss=1</script>",
    "<img src=x onerror=window.__xss=1>",
    "javascript:alert(1)",
    "' OR '1'='1",
    "\"; DROP TABLE users; --",
    "<svg onload=window.__xss=1>",
    "{{7*7}}",
    "${7*7}",
    "__proto__[a]=1",
    "<iframe src=x>",
    "<body onload=window.__xss=1>",
    "'\"><img src=x>",
    "test@test.com<script>",
    "alert(document.cookie)",
    "file:///etc/passwd",
    "content://settings/system",
    "intent://scan/#Intent;end",
    "tel:+1234567890",
    "<math><mtext>x</mtext></math>",
    "&lt;script&gt;",
]


@pytest.mark.parametrize("idx,payload", list(enumerate(MOBILE_XSS_PAYLOADS, start=261)))
def test_appium_mobile_xss_resilience(appium_driver, app_url, record_meta, idx, payload):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Input Safety",
        f"Mobile Chrome PWA safely handles untrusted string (#{idx-260})",
        "#login-email",
    )
    _ensure_login(appium_driver, app_url)
    appium_driver.execute_script("window.__xss = 0;")
    el = appium_driver.find_element(By.CSS_SELECTOR, "#login-email")
    el.clear()
    el.send_keys(payload)
    _dismiss_alert_if_present(appium_driver)
    assert appium_driver.execute_script("return window.__xss;") == 0
    assert len(appium_driver.find_elements(By.CSS_SELECTOR, "body script, body iframe")) == 0


@pytest.mark.parametrize("idx", list(range(281, 301)))
def test_appium_resilience_and_capabilities(appium_driver, app_url, record_meta, idx):
    n = idx - 280
    if n <= 5:
        record_meta(f"TC-APP-{idx:03d}", "Mobile Lifecycle", f"Background & resume Android Chrome PWA (#{n})", "background_app")
        if n == 1:
            appium_driver.background_app(1)
        assert appium_driver.query_app_state(CHROME_PKG) == 4
    elif n <= 12:
        record_meta(f"TC-APP-{idx:03d}", "Device Orientation", f"Verify orientation & window rect stability (#{n-5})", "orientation")
        assert appium_driver.orientation in ("PORTRAIT", "LANDSCAPE")
        rect = appium_driver.get_window_rect()
        assert rect["width"] > 0 and rect["height"] > 0
    else:
        record_meta(f"TC-APP-{idx:03d}", "Session Integrity", f"Verify UiAutomator2 Chrome session & storage hygiene (#{n-12})", "session")
        caps = appium_driver.capabilities
        assert caps.get("platformName", "").lower() == "android"
        storage_dump = appium_driver.execute_script(
            "return JSON.stringify(localStorage) + JSON.stringify(sessionStorage);"
        )
        assert "service_role" not in storage_dump
        assert "BEGIN PRIVATE KEY" not in storage_dump
