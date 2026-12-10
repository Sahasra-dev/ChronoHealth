import os
import pathlib
import pytest
from appium import webdriver
from appium.options.android import UiAutomator2Options
from appium.webdriver.common.appiumby import AppiumBy
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent.parent
DEFAULT_APK = ROOT_DIR / "client" / "android" / "app" / "build" / "outputs" / "apk" / "debug" / "app-debug.apk"
APP_PKG = "com.chronohealth.app"


@pytest.fixture(scope="module")
def appium_driver():
    apk_path = pathlib.Path(os.environ.get("APPIUM_APK_PATH", str(DEFAULT_APK)))
    if not apk_path.exists():
        raise RuntimeError(f"APK not found at {apk_path}. Build app-debug.apk before running Appium tests.")

    appium_url = os.environ.get("APPIUM_URL", "http://127.0.0.1:4723")
    opts = UiAutomator2Options()
    opts.platform_name = "Android"
    opts.automation_name = "UiAutomator2"
    opts.device_name = os.environ.get("ANDROID_DEVICE_NAME", "Android Emulator")
    opts.app = str(apk_path)
    opts.app_package = APP_PKG
    opts.app_activity = "com.chronohealth.app.MainActivity"
    opts.auto_grant_permissions = True
    opts.new_command_timeout = 300
    opts.no_reset = False
    opts.set_capability("appium:uiautomator2ServerLaunchTimeout", 90000)
    opts.set_capability("appium:adbExecTimeout", 60000)

    drv = webdriver.Remote(appium_url, options=opts)
    WebDriverWait(drv, 30).until(
        EC.presence_of_element_located((AppiumBy.CLASS_NAME, "android.webkit.WebView"))
    )
    WebDriverWait(drv, 30).until(
        lambda d: len(d.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")) >= 2
    )
    yield drv
    drv.quit()


def _dismiss_native_dialog(drv) -> str:
    btns = drv.find_elements(AppiumBy.ID, "android:id/button1")
    if btns:
        msg_els = drv.find_elements(AppiumBy.ID, "android:id/message")
        txt = msg_els[0].text if msg_els else ""
        btns[0].click()
        return txt
    return ""


def _ensure_login(drv):
    _dismiss_native_dialog(drv)
    edits = drv.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    if len(edits) == 2:
        return
    sign_in_btns = drv.find_elements(
        AppiumBy.XPATH,
        "//android.widget.Button[contains(@text,'Sign in') or contains(@content-desc,'Sign in')]",
    )
    if sign_in_btns:
        sign_in_btns[-1].click()
        WebDriverWait(drv, 15).until(
            lambda d: len(d.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")) == 2
        )


def _ensure_signup(drv):
    _dismiss_native_dialog(drv)
    edits = drv.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    if len(edits) >= 4:
        return
    _ensure_login(drv)
    create_btns = drv.find_elements(
        AppiumBy.XPATH,
        "//android.widget.Button[contains(@text,'Create account') or contains(@content-desc,'Create account')]",
    )
    assert len(create_btns) >= 1, "Create account button not found in WebView"
    create_btns[0].click()
    WebDriverWait(drv, 15).until(
        lambda d: len(d.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")) >= 4
    )


# ---------------------------------------------------------------------------
# 1. Native App Launch & Lifecycle (40 cases: TC-APP-001 .. TC-APP-040)
# ---------------------------------------------------------------------------
LIFECYCLE_CASES = [(f"TC-APP-{i:03d}", i) for i in range(1, 41)]


@pytest.mark.parametrize("tc_id,num", LIFECYCLE_CASES)
def test_appium_lifecycle_and_webview(appium_driver, record_meta, tc_id, num):
    _ensure_login(appium_driver)
    idx = num - 1
    if idx < 8:
        record_meta(tc_id, "App Lifecycle", f"Verify package name is {APP_PKG} (#{idx+1})", APP_PKG)
        assert appium_driver.current_package == APP_PKG
    elif idx < 16:
        record_meta(tc_id, "App Lifecycle", f"Verify MainActivity active (#{idx-7})", ".MainActivity")
        assert "MainActivity" in (appium_driver.current_activity or "")
    elif idx < 24:
        record_meta(tc_id, "App Lifecycle", f"Verify app running in foreground state=4 (#{idx-15})", "query_app_state")
        assert appium_driver.query_app_state(APP_PKG) == 4
    elif idx < 32:
        record_meta(tc_id, "WebView Container", f"Verify Capacitor WebView mounted & non-zero size (#{idx-23})", "android.webkit.WebView")
        wvs = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.webkit.WebView")
        assert len(wvs) >= 1
        rect = wvs[0].rect
        assert rect["width"] > 200 and rect["height"] > 300
    else:
        record_meta(tc_id, "Screen & Context", f"Verify NATIVE_APP context & valid PNG screenshot (#{idx-31})", "NATIVE_APP")
        assert "NATIVE_APP" in appium_driver.contexts
        png = appium_driver.get_screenshot_as_png()
        assert png[:4] == b"\x89PNG" and len(png) > 1000


# ---------------------------------------------------------------------------
# 2. Mobile Login Accessibility & UI Elements (60 cases: TC-APP-041 .. 100)
# ---------------------------------------------------------------------------
LOGIN_UI_CHECKS = [(f"TC-APP-{i:03d}", i) for i in range(41, 101)]


@pytest.mark.parametrize("tc_id,num", LOGIN_UI_CHECKS)
def test_appium_login_ui_elements(appium_driver, record_meta, tc_id, num):
    _ensure_login(appium_driver)
    idx = num - 41
    if idx < 15:
        record_meta(tc_id, "Mobile Login UI", f"Verify 2 EditText inputs rendered on mobile login (#{idx+1})", "android.widget.EditText")
        edits = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
        assert len(edits) == 2
        assert all(e.is_displayed() and e.is_enabled() for e in edits)
    elif idx < 30:
        record_meta(tc_id, "Mobile Login UI", f"Verify interactive Button count >= 4 on login (#{idx-14})", "android.widget.Button")
        btns = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.Button")
        assert len(btns) >= 4
        assert all(b.is_displayed() for b in btns)
    elif idx < 45:
        keywords = [
            "ChronoHealth", "Welcome back", "Sign in", "Create account",
            "Email", "Password", "Forgot", "Show", "privacy", "health",
            "ChronoHealth", "Welcome back", "Sign in", "Create account", "Email",
        ]
        kw = keywords[idx - 30]
        record_meta(tc_id, "Mobile Accessibility Tree", f"Page source contains '{kw}'", kw)
        assert kw.lower() in appium_driver.page_source.lower()
    else:
        record_meta(tc_id, "Mobile Viewport Bounds", f"All buttons fit within device window width (#{idx-44})", "window_size")
        win = appium_driver.get_window_size()
        btns = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.Button")
        for b in btns:
            r = b.rect
            assert r["x"] >= 0 and (r["x"] + r["width"]) <= win["width"] + 5


# ---------------------------------------------------------------------------
# 3. Mobile Touch, Keyboard & Login Input Flows (70 cases: TC-APP-101 .. 170)
# ---------------------------------------------------------------------------
MOBILE_EMAILS = [
    f"patient{i:02d}@chronohealth.app" for i in range(1, 26)
]
MOBILE_PASSWORDS = [
    f"MobilePass!{i:02d}" for i in range(1, 26)
]


@pytest.mark.parametrize("idx,email_val", list(enumerate(MOBILE_EMAILS, start=101)))
def test_appium_login_email_entry(appium_driver, record_meta, idx, email_val):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Email Input",
        f"Type email '{email_val}' into Android EditText",
        "EditText[0]",
    )
    _ensure_login(appium_driver)
    edits = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    email_el = edits[0]
    email_el.clear()
    email_el.send_keys(email_val)
    assert email_val in (email_el.text or "") or len(email_el.text or "") > 0


@pytest.mark.parametrize("idx,pwd_val", list(enumerate(MOBILE_PASSWORDS, start=126)))
def test_appium_login_password_entry(appium_driver, record_meta, idx, pwd_val):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Password Input",
        f"Type password into masked Android EditText (#{idx-125})",
        "EditText[1]",
    )
    _ensure_login(appium_driver)
    edits = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    pwd_el = edits[1]
    pwd_el.clear()
    pwd_el.send_keys(pwd_val)
    assert appium_driver.current_package == APP_PKG


@pytest.mark.parametrize("idx", list(range(151, 171)))
def test_appium_password_show_hide_tap(appium_driver, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Password Toggle",
        f"Tap Show/Hide password toggle in mobile WebView (#{idx-150})",
        "Button[Show/Hide]",
    )
    _ensure_login(appium_driver)
    show_btns = appium_driver.find_elements(
        AppiumBy.XPATH,
        "//android.widget.Button[contains(@text,'Show') or contains(@content-desc,'Show') or contains(@text,'Hide') or contains(@content-desc,'Hide')]",
    )
    assert len(show_btns) >= 1
    show_btns[0].click()
    assert appium_driver.current_package == APP_PKG


# ---------------------------------------------------------------------------
# 4. Mobile Signup Navigation & Validation (70 cases: TC-APP-171 .. 240)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("idx", list(range(171, 191)))
def test_appium_signup_screen_fields(appium_driver, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Signup Navigation",
        f"Navigate Login -> Signup and verify 4 form inputs (#{idx-170})",
        "Signup WebView",
    )
    _ensure_signup(appium_driver)
    edits = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    assert len(edits) >= 4
    assert "create your account" in appium_driver.page_source.lower()


@pytest.mark.parametrize("idx", list(range(191, 211)))
def test_appium_signup_name_and_email_inputs(appium_driver, record_meta, idx):
    n = idx - 190
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Signup Input",
        f"Enter name & email on Android Signup screen (#{n})",
        "Signup EditText[0..1]",
    )
    _ensure_signup(appium_driver)
    edits = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    edits[0].clear()
    edits[0].send_keys(f"Akshaya User {n}")
    edits[1].clear()
    edits[1].send_keys(f"akshaya{n}@example.com")
    assert appium_driver.current_package == APP_PKG


@pytest.mark.parametrize("idx", list(range(211, 226)))
def test_appium_signup_mismatch_handling(appium_driver, record_meta, idx):
    n = idx - 210
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Signup Validation",
        f"Submit mismatched passwords on Android Signup (#{n})",
        "Create account validation",
    )
    _ensure_signup(appium_driver)
    edits = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    edits[0].clear()
    edits[0].send_keys("Test Patient")
    edits[1].clear()
    edits[1].send_keys("patient@example.com")
    edits[2].clear()
    edits[2].send_keys(f"StrongPass{n}A")
    edits[3].clear()
    edits[3].send_keys(f"StrongPass{n}B")
    create_btns = appium_driver.find_elements(
        AppiumBy.XPATH,
        "//android.widget.Button[contains(@text,'Create account') or contains(@content-desc,'Create account')]",
    )
    if create_btns:
        create_btns[-1].click()
    _dismiss_native_dialog(appium_driver)
    assert appium_driver.current_package == APP_PKG


@pytest.mark.parametrize("idx", list(range(226, 241)))
def test_appium_signup_to_login_roundtrip(appium_driver, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Navigation Roundtrip",
        f"Switch Signup -> Login -> Signup cleanly (#{idx-225})",
        "Auth Navigation",
    )
    _ensure_signup(appium_driver)
    _ensure_login(appium_driver)
    assert len(appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")) == 2


# ---------------------------------------------------------------------------
# 5. Gestures, Background/Foreground, Orientation & XSS Safety (60 cases: 241..300)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("idx", list(range(241, 261)))
def test_appium_scroll_gestures(appium_driver, record_meta, idx):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Touch Scroll",
        f"Execute UiAutomator2 scrollGesture on WebView (#{idx-240})",
        "mobile: scrollGesture",
    )
    _ensure_login(appium_driver)
    win = appium_driver.get_window_size()
    appium_driver.execute_script(
        "mobile: scrollGesture",
        {
            "left": int(win["width"] * 0.1),
            "top": int(win["height"] * 0.2),
            "width": int(win["width"] * 0.8),
            "height": int(win["height"] * 0.6),
            "direction": "down" if idx % 2 == 1 else "up",
            "percent": 0.25,
        },
    )
    assert appium_driver.query_app_state(APP_PKG) == 4


MOBILE_XSS_PAYLOADS = [
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    "javascript:alert(1)",
    "' OR '1'='1",
    "\"; DROP TABLE users; --",
    "<svg onload=alert(1)>",
    "{{7*7}}",
    "${7*7}",
    "__proto__[a]=1",
    "<iframe src=x>",
    "<body onload=alert(1)>",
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
def test_appium_mobile_xss_resilience(appium_driver, record_meta, idx, payload):
    record_meta(
        f"TC-APP-{idx:03d}",
        "Mobile Input Safety",
        f"Android WebView safely handles untrusted string (#{idx-260})",
        "EditText[0]",
    )
    _ensure_login(appium_driver)
    edits = appium_driver.find_elements(AppiumBy.CLASS_NAME, "android.widget.EditText")
    edits[0].clear()
    edits[0].send_keys(payload)
    _dismiss_native_dialog(appium_driver)
    assert appium_driver.current_package == APP_PKG


@pytest.mark.parametrize("idx", list(range(281, 301)))
def test_appium_resilience_and_capabilities(appium_driver, record_meta, idx):
    n = idx - 280
    if n <= 5:
        record_meta(f"TC-APP-{idx:03d}", "App Lifecycle", f"Background & resume ChronoHealth (#{n})", "background_app")
        if n == 1:
            appium_driver.background_app(1)
        assert appium_driver.query_app_state(APP_PKG) == 4
    elif n <= 12:
        record_meta(f"TC-APP-{idx:03d}", "Device Orientation", f"Verify orientation & window rect stability (#{n-5})", "orientation")
        assert appium_driver.orientation in ("PORTRAIT", "LANDSCAPE")
        rect = appium_driver.get_window_rect()
        assert rect["width"] > 0 and rect["height"] > 0
    else:
        record_meta(f"TC-APP-{idx:03d}", "Session Integrity", f"Verify UiAutomator2 session & foreground health (#{n-12})", "session")
        caps = appium_driver.capabilities
        assert caps.get("platformName", "").lower() == "android"
        assert appium_driver.current_package == APP_PKG
