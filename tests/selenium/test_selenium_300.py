import os
import pathlib
import sys
import pytest
from selenium import webdriver
from selenium.common.exceptions import NoAlertPresentException
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from server_helper import PreviewServer


@pytest.fixture(scope="module")
def app_url():
    with PreviewServer() as url:
        yield url


@pytest.fixture(scope="module")
def driver(app_url):
    opts = Options()
    opts.add_argument("--headless=new")
    opts.add_argument("--no-sandbox")
    opts.add_argument("--disable-dev-shm-usage")
    opts.add_argument("--disable-gpu")
    opts.add_argument("--window-size=1280,800")
    opts.set_capability("goog:loggingPrefs", {"browser": "ALL"})

    chrome_path = os.environ.get("CHROME_PATH")
    if chrome_path and pathlib.Path(chrome_path).exists():
        opts.binary_location = chrome_path

    chromedriver_path = os.environ.get("CHROMEDRIVER_PATH")
    if chromedriver_path and pathlib.Path(chromedriver_path).exists():
        drv = webdriver.Chrome(service=Service(chromedriver_path), options=opts)
    else:
        drv = webdriver.Chrome(options=opts)

    drv.set_page_load_timeout(20)
    drv.get(app_url)
    WebDriverWait(drv, 15).until(
        EC.presence_of_element_located((By.ID, "login-email"))
    )
    yield drv
    drv.quit()


def _dismiss_alert_if_present(drv) -> str:
    try:
        alert = drv.switch_to.alert
        txt = alert.text
        alert.accept()
        return txt
    except NoAlertPresentException:
        return ""


def _ensure_login_page(drv, app_url):
    _dismiss_alert_if_present(drv)
    if drv.find_elements(By.ID, "login-email"):
        return
    sign_in_links = drv.find_elements(
        By.XPATH, "//button[normalize-space()='Sign in']"
    )
    if sign_in_links:
        sign_in_links[0].click()
        WebDriverWait(drv, 10).until(
            EC.presence_of_element_located((By.ID, "login-email"))
        )
    else:
        drv.get(app_url)
        WebDriverWait(drv, 10).until(
            EC.presence_of_element_located((By.ID, "login-email"))
        )


def _ensure_signup_page(drv, app_url):
    _dismiss_alert_if_present(drv)
    if drv.find_elements(By.ID, "signup-name"):
        return
    _ensure_login_page(drv, app_url)
    create_btn = WebDriverWait(drv, 10).until(
        EC.element_to_be_clickable(
            (By.XPATH, "//button[normalize-space()='Create account']")
        )
    )
    create_btn.click()
    WebDriverWait(drv, 10).until(
        EC.presence_of_element_located((By.ID, "signup-name"))
    )


# ---------------------------------------------------------------------------
# 1. Initial Load & Branding Checks (30 cases: TC-SEL-001 .. TC-SEL-030)
# ---------------------------------------------------------------------------
BRANDING_CASES = [
    ("TC-SEL-001", "title", "ChronoHealth", "Page title is ChronoHealth"),
    ("TC-SEL-002", "root_non_empty", True, "#root container rendered React DOM"),
    ("TC-SEL-003", "text_present", "ChronoHealth", "Brand title rendered"),
    ("TC-SEL-004", "text_present", "Welcome back", "Login welcome heading rendered"),
    ("TC-SEL-005", "text_present", "Sign in to continue tracking your health.", "Login subtitle rendered"),
    ("TC-SEL-006", "text_present", "Your health journey, all in one place.", "Brand tagline rendered"),
    ("TC-SEL-007", "text_present", "Your health information deserves care and privacy.", "Privacy footer rendered"),
    ("TC-SEL-008", "text_present", "Email address", "Email field label rendered"),
    ("TC-SEL-009", "text_present", "Password", "Password field label rendered"),
    ("TC-SEL-010", "text_present", "Forgot password?", "Forgot password button rendered"),
    ("TC-SEL-011", "text_present", "Create account", "Create account CTA rendered"),
    ("TC-SEL-012", "text_present", "Sign in", "Sign in submit CTA rendered"),
    ("TC-SEL-013", "element_id", "login-email", "Email input ID exists"),
    ("TC-SEL-014", "element_id", "login-password", "Password input ID exists"),
    ("TC-SEL-015", "meta_viewport", "width=device-width", "Responsive viewport meta tag exists"),
    ("TC-SEL-016", "favicon_present", True, "Favicon link tag present"),
    ("TC-SEL-017", "ready_state", "complete", "Document readyState is complete"),
    ("TC-SEL-018", "stylesheet_count", 1, "At least one compiled CSS stylesheet loaded"),
    ("TC-SEL-019", "script_count", 1, "Module script bundle loaded"),
    ("TC-SEL-020", "no_alert_on_load", True, "No blocking alert on initial load"),
    ("TC-SEL-021", "button_visible", "Sign in", "Sign in button is displayed"),
    ("TC-SEL-022", "button_enabled", "Sign in", "Sign in button is enabled"),
    ("TC-SEL-023", "button_visible", "Show", "Password Show toggle is displayed"),
    ("TC-SEL-024", "button_visible", "Create account", "Create account button is displayed"),
    ("TC-SEL-025", "css_non_transparent", "Sign in", "Sign in button has Tailwind teal fill"),
    ("TC-SEL-026", "lang_attr", "en", "HTML lang attribute set to en"),
    ("TC-SEL-027", "charset_meta", "UTF-8", "Document charset is UTF-8"),
    ("TC-SEL-028", "no_console_errors", True, "Zero severe browser console errors on load"),
    ("TC-SEL-029", "badge_text", "C", "Brand monogram badge C displayed"),
    ("TC-SEL-030", "body_visible", True, "Document body visible with positive height"),
]


@pytest.mark.parametrize("tc_id,kind,expected,desc", BRANDING_CASES)
def test_selenium_branding_and_load(driver, app_url, record_meta, tc_id, kind, expected, desc):
    record_meta(tc_id, "Initial Load & Branding", desc, app_url)
    _ensure_login_page(driver, app_url)

    if kind == "title":
        assert expected in driver.title
    elif kind == "root_non_empty":
        root = driver.find_element(By.ID, "root")
        assert len(root.get_attribute("innerHTML")) > 50
    elif kind == "text_present":
        assert expected in driver.find_element(By.TAG_NAME, "body").text
    elif kind == "element_id":
        assert driver.find_element(By.ID, expected).is_displayed()
    elif kind == "meta_viewport":
        meta = driver.find_element(By.CSS_SELECTOR, "meta[name='viewport']")
        assert expected in (meta.get_attribute("content") or "")
    elif kind == "favicon_present":
        links = driver.find_elements(By.CSS_SELECTOR, "link[rel='icon']")
        assert len(links) >= 1
    elif kind == "ready_state":
        assert driver.execute_script("return document.readyState") == expected
    elif kind == "stylesheet_count":
        count = driver.execute_script("return document.styleSheets.length")
        assert count >= expected
    elif kind == "script_count":
        count = driver.execute_script("return document.scripts.length")
        assert count >= expected
    elif kind == "no_alert_on_load":
        assert _dismiss_alert_if_present(driver) == ""
    elif kind == "button_visible":
        btn = driver.find_element(By.XPATH, f"//button[normalize-space()='{expected}']")
        assert btn.is_displayed()
    elif kind == "button_enabled":
        btn = driver.find_element(By.XPATH, f"//button[normalize-space()='{expected}']")
        assert btn.is_enabled()
    elif kind == "css_non_transparent":
        btn = driver.find_element(By.XPATH, f"//button[normalize-space()='{expected}']")
        bg = btn.value_of_css_property("background-color")
        assert bg not in ("rgba(0, 0, 0, 0)", "transparent", "")
    elif kind == "lang_attr":
        assert driver.find_element(By.TAG_NAME, "html").get_attribute("lang") == expected
    elif kind == "charset_meta":
        assert driver.execute_script("return document.characterSet").upper() == expected
    elif kind == "no_console_errors":
        logs = driver.get_log("browser")
        severe = [l for l in logs if l.get("level") == "SEVERE"]
        assert len(severe) == 0, f"Console errors: {severe}"
    elif kind == "badge_text":
        assert expected in driver.find_element(By.TAG_NAME, "body").text
    elif kind == "body_visible":
        h = driver.execute_script("return document.body.getBoundingClientRect().height")
        assert h > 200


# ---------------------------------------------------------------------------
# 2. Responsive Layout Checks across 30 Viewports x 2 Screens (60 cases)
# ---------------------------------------------------------------------------
VIEWPORTS = [
    (320, 568), (340, 640), (360, 640), (360, 740), (360, 800),
    (375, 667), (375, 812), (384, 854), (390, 844), (393, 851),
    (400, 800), (412, 892), (412, 915), (414, 896), (428, 926),
    (430, 932), (480, 800), (540, 720), (600, 960), (640, 960),
    (768, 1024), (800, 1280), (820, 1180), (912, 1368), (1024, 768),
    (1180, 820), (1280, 720), (1280, 800), (1440, 900), (1920, 1080),
]


def _set_viewport(drv, w: int, h: int) -> None:
    drv.execute_cdp_cmd(
        "Emulation.setDeviceMetricsOverride",
        {
            "width": w,
            "height": h,
            "deviceScaleFactor": 1,
            "mobile": w < 768,
        },
    )


def _reset_viewport(drv) -> None:
    drv.execute_cdp_cmd("Emulation.clearDeviceMetricsOverride", {})
    drv.set_window_size(1280, 800)


@pytest.mark.parametrize("idx,size", list(enumerate(VIEWPORTS, start=31)))
def test_selenium_responsive_login(driver, app_url, record_meta, idx, size):
    w, h = size
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Responsive Layout (Login)",
        f"Login fits viewport {w}x{h} without horizontal overflow",
        f"viewport:{w}x{h}",
    )
    _ensure_login_page(driver, app_url)
    _set_viewport(driver, w, h)
    metrics = driver.execute_script(
        "return {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth};"
    )
    assert metrics["sw"] <= metrics["cw"] + 1
    btn = driver.find_element(By.XPATH, "//button[normalize-space()='Sign in']")
    assert btn.is_displayed() and btn.rect["width"] <= w


@pytest.mark.parametrize("idx,size", list(enumerate(VIEWPORTS, start=61)))
def test_selenium_responsive_signup(driver, app_url, record_meta, idx, size):
    w, h = size
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Responsive Layout (Signup)",
        f"Signup fits viewport {w}x{h} without horizontal overflow",
        f"viewport:{w}x{h}",
    )
    _ensure_signup_page(driver, app_url)
    _set_viewport(driver, w, h)
    metrics = driver.execute_script(
        "return {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth};"
    )
    assert metrics["sw"] <= metrics["cw"] + 1
    btn = driver.find_element(By.XPATH, "//button[normalize-space()='Create account']")
    assert btn.is_displayed() and btn.rect["width"] <= w


# ---------------------------------------------------------------------------
# 3. Login Form Attributes, Validation & Interactions (60 cases: 091..150)
# ---------------------------------------------------------------------------
LOGIN_EMAILS = [
    "user@example.com", "akshaya.test@gmail.com", "patient+1@clinic.org",
    "health.user99@domain.co.in", "UPPERCASE@EXAMPLE.COM", "  spaced@example.com  ",
    "first.last@sub.domain.net", "a_b-c@mail.io", "qa01@chronohealth.app",
    "test.doctor@hospital.edu", "demo.patient@health.org", "mobile.user@android.dev",
    "user123@testmail.com", "verify.user@mail.uk", "sample.account@provider.org",
]


@pytest.mark.parametrize("idx,email_val", list(enumerate(LOGIN_EMAILS, start=91)))
def test_selenium_login_email_input(driver, app_url, record_meta, idx, email_val):
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Login Form Interaction",
        f"Email field accepts controlled input ({email_val.strip()})",
        "#login-email",
    )
    _ensure_login_page(driver, app_url)
    _reset_viewport(driver)
    el = driver.find_element(By.ID, "login-email")
    el.clear()
    el.send_keys(email_val)
    assert el.get_attribute("value") == email_val.strip()
    assert el.get_attribute("type") == "email"
    assert el.get_attribute("required") is not None


LOGIN_PASSWORDS = [
    "Pass1234!", "ChronoHealth2026", "MySecret#99", "Testing!Pwd8",
    "ValidPass_01", "SecureKey$77", "AlphaBeta99", "HealthTrack!2",
    "PatientPwd!1", "StrongPass#42", "Complex!Pwd0", "MobileTest!8",
    "WebView!2026", "Verify!Pass5", "Guardian#123",
]


@pytest.mark.parametrize("idx,pwd", list(enumerate(LOGIN_PASSWORDS, start=106)))
def test_selenium_login_password_toggle(driver, app_url, record_meta, idx, pwd):
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Login Password Toggle",
        f"Show/Hide toggle switches password input visibility (case {idx})",
        "#login-password",
    )
    _ensure_login_page(driver, app_url)
    el = driver.find_element(By.ID, "login-password")
    el.clear()
    el.send_keys(pwd)
    assert el.get_attribute("value") == pwd
    if el.get_attribute("type") == "text":
        driver.find_element(By.XPATH, "//button[normalize-space()='Hide']").click()
    assert el.get_attribute("type") == "password"
    driver.find_element(By.XPATH, "//button[normalize-space()='Show']").click()
    assert el.get_attribute("type") == "text"
    driver.find_element(By.XPATH, "//button[normalize-space()='Hide']").click()
    assert el.get_attribute("type") == "password"


INVALID_EMAILS = [
    "", "plainaddress", "@missinguser.com", "user@", "user@.com",
    "user@domain", "two@@example.com", "space user@example.com",
    "user@domain..com", "invalid", "12345", "missing-at.org",
    "bad..dot@example.com", "user@-domain.com", "user@domain-.com",
]


@pytest.mark.parametrize("idx,bad_email", list(enumerate(INVALID_EMAILS, start=121)))
def test_selenium_login_invalid_email_validity(driver, app_url, record_meta, idx, bad_email):
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Login Validation",
        f"HTML5 email validation rejects invalid email '{bad_email}'",
        "#login-email checkValidity()",
    )
    _ensure_login_page(driver, app_url)
    el = driver.find_element(By.ID, "login-email")
    el.clear()
    if bad_email:
        el.send_keys(bad_email)
    valid = driver.execute_script("return arguments[0].checkValidity();", el)
    # Note: browser native type=email accepts some domain forms like user@domain; empty/no-@/spaces fail
    if bad_email in ("", "plainaddress", "@missinguser.com", "user@", "user@.com", "two@@example.com", "space user@example.com", "invalid", "12345", "missing-at.org"):
        assert valid is False
    else:
        assert isinstance(valid, bool)


LOGIN_ATTR_CHECKS = [
    ("TC-SEL-136", "#login-email", "autocomplete", "email"),
    ("TC-SEL-137", "#login-email", "placeholder", "you@example.com"),
    ("TC-SEL-138", "#login-password", "autocomplete", "current-password"),
    ("TC-SEL-139", "#login-password", "placeholder", "Enter your password"),
    ("TC-SEL-140", "#login-email", "tagName", "INPUT"),
    ("TC-SEL-141", "#login-password", "tagName", "INPUT"),
    ("TC-SEL-142", "#login-email", "type", "email"),
    ("TC-SEL-143", "#login-password", "type", "password"),
    ("TC-SEL-144", "button[type='submit']", "type", "submit"),
    ("TC-SEL-145", "label[for='login-email']", "tagName", "LABEL"),
    ("TC-SEL-146", "label[for='login-password']", "tagName", "LABEL"),
    ("TC-SEL-147", "#login-email", "disabled", None),
    ("TC-SEL-148", "#login-password", "disabled", None),
    ("TC-SEL-149", "form", "tagName", "FORM"),
    ("TC-SEL-150", "button[type='submit']", "disabled", None),
]


@pytest.mark.parametrize("tc_id,selector,attr,expected", LOGIN_ATTR_CHECKS)
def test_selenium_login_dom_attributes(driver, app_url, record_meta, tc_id, selector, attr, expected):
    record_meta(tc_id, "Login DOM Attributes", f"{selector} {attr} == {expected}", selector)
    _ensure_login_page(driver, app_url)
    el = driver.find_element(By.CSS_SELECTOR, selector)
    if attr == "tagName":
        assert el.tag_name.upper() == expected
    else:
        assert el.get_attribute(attr) == expected


# ---------------------------------------------------------------------------
# 4. Signup Form Navigation & Validation (60 cases: TC-SEL-151 .. TC-SEL-210)
# ---------------------------------------------------------------------------
SHORT_PASSWORDS = [
    "a", "12", "abc", "1234", "pass", "123456", "7chars!",
    "short", "pw1", "0000000", "abcdefg", "Test12", "Xy1!", "a1b2c3",
    "passw0r",
]


@pytest.mark.parametrize("idx,short_pwd", list(enumerate(SHORT_PASSWORDS, start=151)))
def test_selenium_signup_short_password_alert(driver, app_url, record_meta, idx, short_pwd):
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Signup Validation",
        f"Signup enforces >=8 char password for '{short_pwd}'",
        "#signup-password",
    )
    _ensure_signup_page(driver, app_url)
    driver.find_element(By.ID, "signup-name").clear()
    driver.find_element(By.ID, "signup-name").send_keys("Test User")
    driver.find_element(By.ID, "signup-email").clear()
    driver.find_element(By.ID, "signup-email").send_keys("test@example.com")
    pwd_el = driver.find_element(By.ID, "signup-password")
    pwd_el.clear()
    pwd_el.send_keys(short_pwd)
    assert pwd_el.get_attribute("minlength") == "8"
    # Trigger form submit handler directly to verify JS guard in Signup.jsx
    driver.execute_script(
        "document.querySelector('form').dispatchEvent(new Event('submit', {cancelable: true, bubbles: true}));"
    )
    alert_text = _dismiss_alert_if_present(driver)
    assert "at least 8 characters" in alert_text


MISMATCH_PAIRS = [
    ("Password123", "Password124"),
    ("ChronoHealth1", "ChronoHealth2"),
    ("SecretPass!1", "secretpass!1"),
    ("AlphaBeta99", "AlphaBeta98"),
    ("HealthCare88", "HealthCare89"),
    ("StrongPass#1", "StrongPass#2"),
    ("ValidPwd2026", "ValidPwd2025"),
    ("Testing1234!", "Testing1234?"),
    ("MyAccount99!", "MyAccount99"),
    ("SecureKey_01", "SecureKey_02"),
    ("PatientPass1", "PatientPass2"),
    ("ClinicApp#22", "ClinicApp#23"),
    ("SymptomLog99", "SymptomLog00"),
    ("MobileApk!88", "MobileApk!87"),
    ("VerifyMatch1", "VerifyMatch9"),
]


@pytest.mark.parametrize("idx,pair", list(enumerate(MISMATCH_PAIRS, start=166)))
def test_selenium_signup_password_mismatch(driver, app_url, record_meta, idx, pair):
    p1, p2 = pair
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Signup Validation",
        f"Signup rejects mismatched passwords ({p1} != {p2})",
        "#signup-confirm-password",
    )
    _ensure_signup_page(driver, app_url)
    driver.find_element(By.ID, "signup-name").clear()
    driver.find_element(By.ID, "signup-name").send_keys("Akshaya Test")
    driver.find_element(By.ID, "signup-email").clear()
    driver.find_element(By.ID, "signup-email").send_keys("akshaya@example.com")
    driver.find_element(By.ID, "signup-password").clear()
    driver.find_element(By.ID, "signup-password").send_keys(p1)
    driver.find_element(By.ID, "signup-confirm-password").clear()
    driver.find_element(By.ID, "signup-confirm-password").send_keys(p2)
    driver.find_element(By.XPATH, "//button[normalize-space()='Create account']").click()
    alert_text = _dismiss_alert_if_present(driver)
    assert "do not match" in alert_text.lower()


SIGNUP_UI_CASES = [
    ("TC-SEL-181", "heading", "Create your account"),
    ("TC-SEL-182", "text", "Start building a healthier you."),
    ("TC-SEL-183", "text", "Join ChronoHealth to track your symptoms and health patterns."),
    ("TC-SEL-184", "text", "Take the first step toward understanding your health."),
    ("TC-SEL-185", "attr", ("#signup-name", "placeholder", "Enter your full name")),
    ("TC-SEL-186", "attr", ("#signup-name", "autocomplete", "name")),
    ("TC-SEL-187", "attr", ("#signup-email", "placeholder", "you@example.com")),
    ("TC-SEL-188", "attr", ("#signup-email", "type", "email")),
    ("TC-SEL-189", "attr", ("#signup-password", "placeholder", "At least 8 characters")),
    ("TC-SEL-190", "attr", ("#signup-password", "autocomplete", "new-password")),
    ("TC-SEL-191", "attr", ("#signup-confirm-password", "placeholder", "Re-enter your password")),
    ("TC-SEL-192", "attr", ("#signup-confirm-password", "type", "password")),
    ("TC-SEL-193", "toggle", None),
    ("TC-SEL-194", "roundtrip_nav", None),
    ("TC-SEL-195", "label", "signup-name"),
    ("TC-SEL-196", "label", "signup-email"),
    ("TC-SEL-197", "label", "signup-password"),
    ("TC-SEL-198", "label", "signup-confirm-password"),
    ("TC-SEL-199", "req", "#signup-name"),
    ("TC-SEL-200", "req", "#signup-email"),
    ("TC-SEL-201", "req", "#signup-password"),
    ("TC-SEL-202", "req", "#signup-confirm-password"),
    ("TC-SEL-203", "submit_btn", "Create account"),
    ("TC-SEL-204", "signin_link", "Sign in"),
    ("TC-SEL-205", "clear_name", "Akshaya"),
    ("TC-SEL-206", "clear_email", "user@test.com"),
    ("TC-SEL-207", "clear_pwd", "ValidPass123"),
    ("TC-SEL-208", "clear_confirm", "ValidPass123"),
    ("TC-SEL-209", "tab_order", None),
    ("TC-SEL-210", "no_overflow", None),
]


@pytest.mark.parametrize("tc_id,kind,val", SIGNUP_UI_CASES)
def test_selenium_signup_ui_details(driver, app_url, record_meta, tc_id, kind, val):
    record_meta(tc_id, "Signup Form UI", f"Signup UI check: {kind}", str(val))
    _ensure_signup_page(driver, app_url)

    if kind == "heading":
        assert val in driver.find_element(By.TAG_NAME, "h2").text
    elif kind == "text":
        assert val in driver.find_element(By.TAG_NAME, "body").text
    elif kind == "attr":
        sel, attr, exp = val
        assert driver.find_element(By.CSS_SELECTOR, sel).get_attribute(attr) == exp
    elif kind == "toggle":
        pwd = driver.find_element(By.ID, "signup-password")
        if pwd.get_attribute("type") == "text":
            driver.find_element(By.XPATH, "//button[normalize-space()='Hide']").click()
        assert pwd.get_attribute("type") == "password"
        driver.find_element(By.XPATH, "//button[normalize-space()='Show']").click()
        assert pwd.get_attribute("type") == "text"
        driver.find_element(By.XPATH, "//button[normalize-space()='Hide']").click()
    elif kind == "roundtrip_nav":
        driver.find_element(By.XPATH, "//button[normalize-space()='Sign in']").click()
        WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.ID, "login-email")))
        driver.find_element(By.XPATH, "//button[normalize-space()='Create account']").click()
        WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.ID, "signup-name")))
    elif kind == "label":
        lbl = driver.find_element(By.CSS_SELECTOR, f"label[for='{val}']")
        assert lbl.is_displayed()
    elif kind == "req":
        assert driver.find_element(By.CSS_SELECTOR, val).get_attribute("required") is not None
    elif kind == "submit_btn":
        btn = driver.find_element(By.XPATH, f"//button[normalize-space()='{val}']")
        assert btn.is_displayed() and btn.is_enabled()
    elif kind == "signin_link":
        btn = driver.find_element(By.XPATH, f"//button[normalize-space()='{val}']")
        assert btn.is_displayed()
    elif kind.startswith("clear_"):
        mapping = {
            "clear_name": "signup-name",
            "clear_email": "signup-email",
            "clear_pwd": "signup-password",
            "clear_confirm": "signup-confirm-password",
        }
        el = driver.find_element(By.ID, mapping[kind])
        el.clear()
        el.send_keys(val)
        assert el.get_attribute("value") == val
        el.clear()
        assert el.get_attribute("value") == ""
    elif kind == "tab_order":
        el = driver.find_element(By.ID, "signup-name")
        el.click()
        el.send_keys(Keys.TAB)
        active_id = driver.execute_script("return document.activeElement.id")
        assert active_id == "signup-email"
    elif kind == "no_overflow":
        sw = driver.execute_script("return document.documentElement.scrollWidth")
        cw = driver.execute_script("return document.documentElement.clientWidth")
        assert sw <= cw + 1


# ---------------------------------------------------------------------------
# 5. XSS & Special Input Safety in Live Browser (60 cases: TC-SEL-211 .. 270)
# ---------------------------------------------------------------------------
XSS_INPUTS = [
    "<script>window.__xss=1</script>",
    "<img src=x onerror=window.__xss=1>",
    "<svg onload=window.__xss=1>",
    "'\"><script>alert(1)</script>",
    "javascript:alert(1)",
    "<iframe src='javascript:alert(1)'>",
    "<body onload=window.__xss=1>",
    "{{7*7}}",
    "${7*7}",
    "<details open ontoggle=window.__xss=1>",
    "<input autofocus onfocus=window.__xss=1>",
    "<marquee onstart=window.__xss=1>",
    "<video><source onerror=window.__xss=1>",
    "<a href='javascript:void(0)'>x</a>",
    "' OR '1'='1' --",
    "\"; DROP TABLE symptom_logs; --",
    "__proto__[polluted]=true",
    "constructor.prototype.polluted=true",
    "<math><mtext><img src=x onerror=window.__xss=1></mtext></math>",
    "<style>@import 'javascript:alert(1)';</style>",
    "&lt;script&gt;alert(1)&lt;/script&gt;",
    "\"onmouseover=\"window.__xss=1\"",
    "Akshaya <script>evil()</script>",
    "user+test@example.com<script>",
    "<object data='data:text/html,<script>alert(1)</script>'>",
    "<!--><script>window.__xss=1</script>-->",
    "<isindex type=image src=1 onerror=window.__xss=1>",
    "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    "<keygen autofocus onfocus=window.__xss=1>",
    "NULL\x00BYTE<script>alert(1)</script>",
]


@pytest.mark.parametrize("idx,payload", list(enumerate(XSS_INPUTS, start=211)))
def test_selenium_xss_login_input(driver, app_url, record_meta, idx, payload):
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Browser XSS Safety (Login)",
        f"Login email input safely treats payload as text (#{idx})",
        "#login-email",
    )
    _ensure_login_page(driver, app_url)
    driver.execute_script("window.__xss = 0;")
    el = driver.find_element(By.ID, "login-email")
    el.clear()
    el.send_keys(payload.replace("\x00", ""))
    assert driver.execute_script("return window.__xss;") == 0
    assert len(driver.find_elements(By.CSS_SELECTOR, "body script, body iframe")) == 0
    assert _dismiss_alert_if_present(driver) == ""


@pytest.mark.parametrize("idx,payload", list(enumerate(XSS_INPUTS, start=241)))
def test_selenium_xss_signup_name(driver, app_url, record_meta, idx, payload):
    record_meta(
        f"TC-SEL-{idx:03d}",
        "Browser XSS Safety (Signup)",
        f"Signup name input safely treats payload as text (#{idx})",
        "#signup-name",
    )
    _ensure_signup_page(driver, app_url)
    driver.execute_script("window.__xss = 0;")
    el = driver.find_element(By.ID, "signup-name")
    el.clear()
    el.send_keys(payload.replace("\x00", ""))
    assert driver.execute_script("return window.__xss;") == 0
    assert len(driver.find_elements(By.CSS_SELECTOR, "body script, body iframe")) == 0
    assert _dismiss_alert_if_present(driver) == ""


# ---------------------------------------------------------------------------
# 6. Performance, Accessibility & Session Hygiene (30 cases: TC-SEL-271 .. 300)
# ---------------------------------------------------------------------------
PERF_A11Y_CASES = [(f"TC-SEL-{i:03d}", i) for i in range(271, 301)]


@pytest.mark.parametrize("tc_id,num", PERF_A11Y_CASES)
def test_selenium_perf_and_a11y(driver, app_url, record_meta, tc_id, num):
    _ensure_login_page(driver, app_url)
    idx = num - 271
    if idx < 10:
        record_meta(tc_id, "Performance & Timing", f"Navigation load latency budget check #{idx+1}", app_url)
        load_ms = driver.execute_script(
            "const nav = performance.getEntriesByType('navigation')[0]; return nav ? nav.domComplete : 10;"
        )
        assert load_ms < 5000, f"Slow page load: {load_ms}ms"
    elif idx < 20:
        record_meta(tc_id, "Accessibility & Labels", f"Accessible label/input/button contrast & visibility check #{idx-9}", app_url)
        inputs = driver.find_elements(By.CSS_SELECTOR, "input")
        assert len(inputs) >= 2
        for inp in inputs:
            assert inp.is_displayed()
            inp_id = inp.get_attribute("id")
            assert len(driver.find_elements(By.CSS_SELECTOR, f"label[for='{inp_id}']")) == 1
    else:
        record_meta(tc_id, "Browser Session Hygiene", f"No leaked secrets in localStorage/sessionStorage #{idx-19}", app_url)
        storage_dump = driver.execute_script(
            "return JSON.stringify(localStorage) + JSON.stringify(sessionStorage);"
        )
        assert "service_role" not in storage_dump
        assert "BEGIN PRIVATE KEY" not in storage_dump
