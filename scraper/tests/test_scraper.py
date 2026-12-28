import pytest
from fastapi.testclient import TestClient

from app.config import ScraperSettings, get_settings
from app.extractor import extract_page_data
from app.main import app
from app.robots import is_path_allowed_by_robots
from app.ssrf import SSRFError, is_forbidden_ip, validate_public_url


@pytest.fixture()
def client() -> TestClient:
    app.dependency_overrides[get_settings] = lambda: ScraperSettings(
        scraper_internal_secret="test-secret-123"
    )
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_internal_endpoints_require_secret(client: TestClient) -> None:
    no_secret = client.post(
        "/internal/scrape/leads",
        json={"target_urls": ["https://example.com"]},
    )
    assert no_secret.status_code == 401

    wrong_secret = client.post(
        "/internal/scrape/leads",
        headers={"X-Internal-Secret": "wrong"},
        json={"target_urls": ["https://example.com"]},
    )
    assert wrong_secret.status_code == 401


@pytest.mark.parametrize(
    "ip",
    [
        "127.0.0.1",
        "10.0.0.1",
        "172.16.0.5",
        "192.168.1.10",
        "169.254.169.254",
        "100.64.0.1",
        "::1",
        "fc00::1",
        "::ffff:127.0.0.1",
    ],
)
def test_ssrf_blocks_private_and_metadata_ips(ip: str) -> None:
    assert is_forbidden_ip(ip) is True


def test_ssrf_allows_public_ip() -> None:
    assert is_forbidden_ip("93.184.216.34") is False


@pytest.mark.parametrize(
    "bad_url",
    [
        "file:///etc/passwd",
        "http://localhost:3000/admin",
        "http://169.254.169.254/latest/meta-data",
        "https://user:pass@example.com",
        "http://service.internal/secret",
    ],
)
def test_validate_public_url_rejects_unsafe_urls(bad_url: str) -> None:
    with pytest.raises(SSRFError):
        validate_public_url(bad_url, resolve_dns=False)


def test_robots_txt_compliance() -> None:
    robots = """
User-agent: *
Disallow: /private/
Allow: /public/
"""
    assert is_path_allowed_by_robots(robots, "/private/contacts") is False
    assert is_path_allowed_by_robots(robots, "/public/about") is True


def test_extract_page_data_finds_contacts_and_excerpts() -> None:
    html = """
    <html>
      <head>
        <title>PT Logistik Andalan | Distribusi Jawa</title>
        <meta name="description" content="Jasa kargo pallet B2B antar-kota Pulau Jawa." />
      </head>
      <body>
        <script>console.log('ignored@script.com')</script>
        <h1>Layanan Distribusi Kargo Pallet</h1>
        <p>Hubungi tim kami untuk pengiriman kargo rutin antarkota dengan SLA terukur.</p>
        <a href="mailto:sales@logistikandalan.co.id">Email Kami</a>
        <p>Telepon operasional: +62 21 5000 8899</p>
      </body>
    </html>
    """
    extracted = extract_page_data(html, "logistikandalan.co.id")
    assert extracted.company_name == "PT Logistik Andalan"
    assert extracted.contact_email == "sales@logistikandalan.co.id"
    assert extracted.contact_phone == "+62 21 5000 8899"
    assert extracted.description == "Jasa kargo pallet B2B antar-kota Pulau Jawa."
    assert len(extracted.page_excerpts) >= 1


def test_scrape_leads_endpoint_skips_ssrf_url(client: TestClient) -> None:
    response = client.post(
        "/internal/scrape/leads",
        headers={
            "X-Internal-Secret": "test-secret-123",
            "X-Request-Id": "req-1",
            "X-Brand-Id": "brand-1",
        },
        json={"target_urls": ["http://127.0.0.1:8080/internal"]},
    )
    assert response.status_code == 200
    assert response.headers["X-Request-Id"] == "req-1"
    body = response.json()
    assert body["results"] == []
    assert len(body["skipped"]) == 1
    assert "anti-SSRF" in body["skipped"][0]["reason"]


def test_vercel_entrypoint_exports_fastapi_app() -> None:
    from api.index import app as vercel_app

    with TestClient(vercel_app) as test_client:
        response = test_client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


