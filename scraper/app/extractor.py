import re
from dataclasses import dataclass

from bs4 import BeautifulSoup

EMAIL_REGEX = re.compile(
    r"\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b"
)
PHONE_REGEX = re.compile(r"(?:\+62|62|08)[\d\s()-]{7,16}\d")
NOISE_EMAIL_SUFFIXES = (".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif")


@dataclass
class ExtractedPageData:
    company_name: str
    title: str
    description: str | None
    contact_email: str | None
    contact_phone: str | None
    excerpt: str
    page_excerpts: list[str]


class HtmlPageExtractor:
    """Extracts sanitized business metadata, contacts, and text excerpts from HTML."""

    @staticmethod
    def pick_first_email(candidates: list[str]) -> str | None:
        for raw in candidates:
            email = raw.strip().lower()
            if any(email.endswith(suffix) for suffix in NOISE_EMAIL_SUFFIXES):
                continue
            if "sentry" in email or "example.com" in email:
                continue
            return email
        return None

    def extract(self, html: str, hostname: str) -> ExtractedPageData:
        soup = BeautifulSoup(html, "html.parser")

        raw_title = soup.title.get_text(" ", strip=True) if soup.title else ""
        cleaned_title = (
            re.split(r"\s+[|\-–]\s+", raw_title)[0].strip() if raw_title else ""
        )

        meta_desc = None
        desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.I)})
        if desc_tag and desc_tag.get("content"):
            meta_desc = str(desc_tag["content"]).strip()[:400]

        mailto_emails: list[str] = []
        for anchor in soup.find_all("a", href=True):
            href = str(anchor["href"]).strip()
            if href.lower().startswith("mailto:"):
                addr = href[7:].split("?")[0].strip()
                if addr:
                    mailto_emails.append(addr)

        for tag in soup(["script", "style", "noscript", "svg"]):
            tag.decompose()

        excerpts: list[str] = []
        for block in soup.find_all(["h1", "h2", "h3", "p", "li"]):
            text = re.sub(r"\s+", " ", block.get_text(" ", strip=True)).strip()
            if 20 <= len(text) <= 400 and text not in excerpts:
                excerpts.append(text)
            if len(excerpts) >= 10:
                break

        plain_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True)).strip()[:6000]
        inline_emails = EMAIL_REGEX.findall(plain_text)
        contact_email = self.pick_first_email(mailto_emails + inline_emails)

        phone_match = PHONE_REGEX.search(plain_text)
        contact_phone = (
            re.sub(r"\s+", " ", phone_match.group(0)).strip() if phone_match else None
        )

        fallback_name = hostname.removeprefix("www.").split(".")[0].upper() or hostname
        company_name = (
            cleaned_title if 2 <= len(cleaned_title) <= 100 else fallback_name
        )

        return ExtractedPageData(
            company_name=company_name,
            title=company_name,
            description=meta_desc,
            contact_email=contact_email,
            contact_phone=contact_phone,
            excerpt=plain_text[:600],
            page_excerpts=excerpts,
        )


default_html_extractor = HtmlPageExtractor()


def extract_page_data(html: str, hostname: str) -> ExtractedPageData:
    return default_html_extractor.extract(html, hostname)
