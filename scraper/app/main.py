import asyncio
import hmac
from urllib.parse import ParseResult

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.config import ScraperSettings, get_settings
from app.extractor import extract_page_data
from app.robots import is_path_allowed_by_robots
from app.ssrf import SSRFError, validate_public_url

app = FastAPI(
    title="BrandOps Safe Scraper Service",
    version="0.1.0",
    docs_url=None,
    redoc_url=None,
)


class ScrapeLeadsRequest(BaseModel):
    target_urls: list[str] = Field(min_length=1, max_length=5)
    respect_robots: bool = True


class ScrapedLeadResult(BaseModel):
    source_url: str
    company_name: str
    contact_email: str | None = None
    contact_phone: str | None = None
    excerpt: str = ""


class SkippedUrl(BaseModel):
    url: str
    reason: str


class ScrapeLeadsResponse(BaseModel):
    results: list[ScrapedLeadResult]
    skipped: list[SkippedUrl]


class ScrapeBrandUrlRequest(BaseModel):
    website_url: str = Field(min_length=8, max_length=300)


class ScrapeBrandUrlResponse(BaseModel):
    ok: bool
    source_url: str
    title: str | None = None
    description: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    page_excerpts: list[str] = Field(default_factory=list)
    skip_reason: str | None = None


def verify_internal_secret(
    x_internal_secret: str | None = Header(default=None),
    settings: ScraperSettings = Depends(get_settings),
) -> None:
    expected = settings.scraper_internal_secret.strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SCRAPER_INTERNAL_SECRET belum dikonfigurasi.",
        )
    if not x_internal_secret or not hmac.compare_digest(
        x_internal_secret.strip(), expected
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Header X-Internal-Secret tidak valid.",
        )


async def _fetch_bounded_text(
    client: httpx.AsyncClient,
    url: str,
    timeout_seconds: float,
    max_bytes: int,
) -> tuple[int, str]:
    response = await client.get(
        url,
        follow_redirects=False,
        timeout=timeout_seconds,
    )
    if 300 <= response.status_code < 400:
        raise SSRFError(
            f"Redirect ({response.status_code}) ditolak demi mencegah pengalihan ke host internal."
        )
    raw = response.content[:max_bytes]
    return response.status_code, raw.decode("utf-8", errors="replace")


async def _scrape_single_url(
    raw_url: str,
    respect_robots: bool,
    settings: ScraperSettings,
) -> tuple[ParseResult | None, str | None, str | None]:
    try:
        parsed = validate_public_url(raw_url, resolve_dns=True)
    except SSRFError as exc:
        return None, None, str(exc)

    origin = f"{parsed.scheme}://{parsed.netloc}"
    target_path = parsed.path or "/"
    if parsed.query:
        target_path = f"{target_path}?{parsed.query}"

    headers = {
        "User-Agent": settings.user_agent,
        "Accept": "text/html,text/plain;q=0.8",
    }

    async with httpx.AsyncClient(headers=headers) as client:
        if respect_robots:
            try:
                robots_status, robots_text = await _fetch_bounded_text(
                    client,
                    f"{origin}/robots.txt",
                    settings.robots_timeout_seconds,
                    settings.max_robots_bytes,
                )
                if 200 <= robots_status < 300 and not is_path_allowed_by_robots(
                    robots_text, target_path
                ):
                    return (
                        None,
                        None,
                        "Dilewati: akses dilarang oleh robots.txt situs tujuan.",
                    )
            except Exception:
                # Missing or unreachable robots.txt is treated neutrally.
                pass

        try:
            page_status, html = await _fetch_bounded_text(
                client,
                parsed.geturl(),
                settings.request_timeout_seconds,
                settings.max_response_bytes,
            )
            if page_status < 200 or page_status >= 400:
                return None, None, f"Situs mengembalikan status HTTP {page_status}."
            return parsed, html, None
        except SSRFError as exc:
            return None, None, str(exc)
        except Exception as exc:
            return None, None, f"Gagal mengambil halaman: {exc}"


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "brandops-scraper"}


@app.post(
    "/internal/scrape/leads",
    response_model=ScrapeLeadsResponse,
    dependencies=[Depends(verify_internal_secret)],
)
async def scrape_leads(
    payload: ScrapeLeadsRequest,
    response: Response,
    x_request_id: str | None = Header(default=None),
    x_brand_id: str | None = Header(default=None),
    settings: ScraperSettings = Depends(get_settings),
) -> ScrapeLeadsResponse:
    if x_request_id:
        response.headers["X-Request-Id"] = x_request_id
    if x_brand_id:
        response.headers["X-Brand-Id"] = x_brand_id

    urls = payload.target_urls[: settings.max_target_urls]
    outcomes = await asyncio.gather(
        *[
            _scrape_single_url(url, payload.respect_robots, settings)
            for url in urls
        ]
    )

    results: list[ScrapedLeadResult] = []
    skipped: list[SkippedUrl] = []

    for raw_url, (parsed, html, skip_reason) in zip(urls, outcomes):
        if not parsed or html is None or skip_reason:
            skipped.append(
                SkippedUrl(
                    url=raw_url,
                    reason=skip_reason or "Gagal mengambil halaman situs.",
                )
            )
            continue

        extracted = extract_page_data(html, parsed.hostname or raw_url)
        results.append(
            ScrapedLeadResult(
                source_url=parsed.geturl(),
                company_name=extracted.company_name,
                contact_email=extracted.contact_email,
                contact_phone=extracted.contact_phone,
                excerpt=extracted.excerpt,
            )
        )

    return ScrapeLeadsResponse(results=results, skipped=skipped)


@app.post(
    "/internal/scrape/brand-url",
    response_model=ScrapeBrandUrlResponse,
    dependencies=[Depends(verify_internal_secret)],
)
async def scrape_brand_url(
    payload: ScrapeBrandUrlRequest,
    response: Response,
    x_request_id: str | None = Header(default=None),
    x_brand_id: str | None = Header(default=None),
    settings: ScraperSettings = Depends(get_settings),
) -> ScrapeBrandUrlResponse:
    if x_request_id:
        response.headers["X-Request-Id"] = x_request_id
    if x_brand_id:
        response.headers["X-Brand-Id"] = x_brand_id

    parsed, html, skip_reason = await _scrape_single_url(
        payload.website_url,
        respect_robots=True,
        settings=settings,
    )

    if not parsed or html is None or skip_reason:
        return ScrapeBrandUrlResponse(
            ok=False,
            source_url=payload.website_url,
            skip_reason=skip_reason or "Situs tidak dapat diambil.",
        )

    extracted = extract_page_data(html, parsed.hostname or payload.website_url)
    return ScrapeBrandUrlResponse(
        ok=True,
        source_url=parsed.geturl(),
        title=extracted.title,
        description=extracted.description,
        contact_email=extracted.contact_email,
        contact_phone=extracted.contact_phone,
        page_excerpts=extracted.page_excerpts,
    )

