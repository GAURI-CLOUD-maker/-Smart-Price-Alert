"""
Smart Price Alert - Python Product Price Extraction Engine
Extracts product title, image URL, and current price from Amazon, Flipkart,
Myntra, and Meesho (plus other public e-commerce pages) using BeautifulSoup.

Strictly never fabricates prices: when automated access is blocked (403/429/CAPTCHA)
or markup is dynamically rendered, returns extraction_available=False so the caller
falls back cleanly to manual price entry.
"""

from __future__ import annotations

import ipaddress
import json
import re
import socket
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

MAX_REDIRECTS = 4
REQUEST_TIMEOUT_SECONDS = 10
MAX_HTML_BYTES = 1_500_000
MAX_PRICE = 10_000_000.0

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/128.0.0.0 Safari/537.36"
)


@dataclass
class ScrapeResult:
    success: bool
    url: str
    platform: str
    extraction_available: bool
    fallback_to_manual: bool
    title: str
    image_url: str
    current_price: Optional[float]
    currency: str
    reason: str
    checked_at: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def detect_platform(hostname: str) -> str:
    host = hostname.lower()
    if "amazon." in host or "amzn." in host:
        return "amazon"
    if "flipkart." in host or "fkrt." in host:
        return "flipkart"
    if "meesho." in host:
        return "meesho"
    if "myntra." in host:
        return "myntra"
    return "other"


def _is_blocked_ip(ip_str: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def validate_public_url(raw_url: str) -> Tuple[str, str]:
    """Validate URL scheme, port, hostname, and resolved IPs against private ranges."""
    cleaned = (raw_url or "").strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only HTTP and HTTPS product URLs are supported.")
    if parsed.username or parsed.password:
        raise ValueError("URLs containing credentials are not permitted.")
    if parsed.port and parsed.port not in (80, 443):
        raise ValueError("Only standard web ports (80/443) are allowed.")

    hostname = (parsed.hostname or "").lower()
    if not hostname or hostname in ("localhost", "localhost.localdomain", "metadata.google.internal"):
        raise ValueError("Local or internal addresses cannot be scraped.")
    if hostname.endswith((".localhost", ".local", ".internal")):
        raise ValueError("Internal hostnames cannot be scraped.")

    try:
        infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname: {hostname}") from exc

    ips = {info[4][0] for info in infos if info and info[4]}
    if not ips or any(_is_blocked_ip(ip) for ip in ips):
        raise ValueError("URL resolves to a restricted or private network address.")

    return cleaned, detect_platform(hostname)


def parse_price(raw: Any) -> Optional[float]:
    if isinstance(raw, (int, float)) and not isinstance(raw, bool):
        val = float(raw)
        if 0 < val <= MAX_PRICE:
            return round(val, 2)
        return None
    if not isinstance(raw, str):
        return None
    cleaned = raw.replace(",", "")
    cleaned = re.sub(r"[^\d.]", " ", cleaned).strip()
    match = re.search(r"(\d+(?:\.\d{1,2})?)", cleaned)
    if not match:
        return None
    try:
        val = float(match.group(1))
    except ValueError:
        return None
    if 0 < val <= MAX_PRICE:
        return round(val, 2)
    return None


def _sanitize_image_url(candidate: Optional[str], base_url: str) -> str:
    if not candidate or not isinstance(candidate, str):
        return ""
    resolved = urljoin(base_url, candidate.strip())
    parsed = urlparse(resolved)
    if parsed.scheme not in ("http", "https"):
        return ""
    return resolved[:1000]


def _infer_title_from_url(url: str, platform: str) -> str:
    parsed = urlparse(url)
    for segment in parsed.path.split("/"):
        seg = segment.strip()
        if len(seg) > 3 and seg.lower() not in ("dp", "p", "buy", "product", "item", "gp"):
            if not re.fullmatch(r"[A-Z0-9]{8,}", seg):
                title = re.sub(r"[-_+]+", " ", seg).strip()
                if 3 <= len(title) <= 160:
                    return title.title()
    return f"{platform.capitalize()} Product" if platform != "other" else "Tracked Product"


def _extract_json_ld(soup: BeautifulSoup) -> Dict[str, Any]:
    extracted: Dict[str, Any] = {}

    def scan(node: Any) -> None:
        if isinstance(node, list):
            for item in node:
                scan(item)
            return
        if not isinstance(node, dict):
            return
        raw_type = node.get("@type", "")
        type_str = " ".join(raw_type) if isinstance(raw_type, list) else str(raw_type)
        if "product" in type_str.lower():
            if not extracted.get("title") and isinstance(node.get("name"), str):
                extracted["title"] = node["name"].strip()[:180]
            if not extracted.get("image"):
                img = node.get("image")
                if isinstance(img, str):
                    extracted["image"] = img
                elif isinstance(img, list) and img and isinstance(img[0], str):
                    extracted["image"] = img[0]
            offers = node.get("offers")
            offer_list = offers if isinstance(offers, list) else ([offers] if isinstance(offers, dict) else [])
            for offer in offer_list:
                if not isinstance(offer, dict):
                    continue
                price = parse_price(offer.get("price") or offer.get("lowPrice"))
                if price and not extracted.get("price"):
                    extracted["price"] = price
                    curr = offer.get("priceCurrency")
                    if isinstance(curr, str):
                        extracted["currency"] = curr.upper()
        if "@graph" in node:
            scan(node["@graph"])

    for script in soup.find_all("script", type="application/ld+json"):
        raw = script.string or script.get_text()
        if not raw:
            continue
        try:
            scan(json.loads(raw))
        except (ValueError, TypeError):
            continue
    return extracted


PLATFORM_PRICE_SELECTORS: Dict[str, List[str]] = {
    "amazon": [
        "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
        "#corePrice_desktop .a-offscreen",
        ".a-price .a-offscreen",
        "#priceblock_dealprice",
        "#priceblock_ourprice",
    ],
    "flipkart": [
        ".Nx9bqj.CxhGGd",
        "._30jeq3._16Jk6d",
        ".Nx9bqj",
        "._30jeq3",
    ],
    "myntra": [
        ".pdp-price strong",
        ".pdp-discount-container .pdp-price",
        "span.pdp-price",
    ],
    "meesho": [
        "[data-testid='product-price']",
        "h4[font-weight='bold']",
    ],
    "other": [
        "[itemprop='price']",
        "[data-testid='product-price']",
        ".price",
    ],
}

PLATFORM_TITLE_SELECTORS: Dict[str, List[str]] = {
    "amazon": ["#productTitle", "#title"],
    "flipkart": [".VU-ZEz", ".B_NuCI", "h1 span"],
    "myntra": [".pdp-name", ".pdp-title"],
    "meesho": ["h1", "span[font-size='20px']"],
    "other": ["h1"],
}


def _first_text(soup: BeautifulSoup, selectors: List[str]) -> str:
    for selector in selectors:
        el = soup.select_one(selector)
        if el:
            text = el.get_text(strip=True)
            if text:
                return text
    return ""


def _fetch_html_safely(url: str) -> Tuple[Optional[requests.Response], str, Optional[str]]:
    current_url = url
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-IN,en;q=0.9",
    }

    for _ in range(MAX_REDIRECTS + 1):
        try:
            validate_public_url(current_url)
            resp = requests.get(
                current_url,
                headers=headers,
                timeout=REQUEST_TIMEOUT_SECONDS,
                allow_redirects=False,
                stream=True,
            )
        except requests.Timeout:
            return None, current_url, "Store took too long to respond."
        except (requests.RequestException, ValueError) as exc:
            return None, current_url, str(exc)

        if 300 <= resp.status_code < 400:
            location = resp.headers.get("Location")
            resp.close()
            if not location:
                return None, current_url, "Store returned an invalid redirect."
            current_url = urljoin(current_url, location)
            continue

        return resp, current_url, None

    return None, current_url, "Too many redirects from store."


def scrape_product(raw_url: str) -> ScrapeResult:
    """
    Fetch and parse a product page from Amazon, Flipkart, Myntra, Meesho, or
    another supported public retail site. Always falls back honestly when
    automated scraping is unavailable.
    """
    checked_at = datetime.now(timezone.utc).isoformat()
    validated_url, platform = validate_public_url(raw_url)
    fallback_title = _infer_title_from_url(validated_url, platform)

    resp, final_url, fetch_err = _fetch_html_safely(validated_url)
    if fetch_err or resp is None:
        return ScrapeResult(
            success=True,
            url=validated_url,
            platform=platform,
            extraction_available=False,
            fallback_to_manual=True,
            title=fallback_title,
            image_url="",
            current_price=None,
            currency="INR",
            reason=f"{fetch_err or 'Network error'}. Please enter the current price manually.",
            checked_at=checked_at,
        )

    try:
        if resp.status_code != 200:
            return ScrapeResult(
                success=True,
                url=validated_url,
                platform=platform,
                extraction_available=False,
                fallback_to_manual=True,
                title=fallback_title,
                image_url="",
                current_price=None,
                currency="INR",
                reason=(
                    f"{platform.capitalize()} restricted automated access (HTTP {resp.status_code}). "
                    "Please enter the current price manually."
                ),
                checked_at=checked_at,
            )

        content_type = resp.headers.get("Content-Type", "").lower()
        if "html" not in content_type and "xml" not in content_type:
            return ScrapeResult(
                success=True,
                url=validated_url,
                platform=platform,
                extraction_available=False,
                fallback_to_manual=True,
                title=fallback_title,
                image_url="",
                current_price=None,
                currency="INR",
                reason="URL did not return a product webpage. Please enter details manually.",
                checked_at=checked_at,
            )

        raw_bytes = resp.raw.read(MAX_HTML_BYTES, decode_content=True)
        html = raw_bytes.decode(resp.encoding or "utf-8", errors="replace")
    finally:
        resp.close()

    soup = BeautifulSoup(html, "lxml")
    page_title = soup.title.get_text(strip=True) if soup.title else ""

    if re.search(r"robot check|captcha|access denied|attention required|verify you are human", page_title, re.I):
        return ScrapeResult(
            success=True,
            url=validated_url,
            platform=platform,
            extraction_available=False,
            fallback_to_manual=True,
            title=fallback_title,
            image_url="",
            current_price=None,
            currency="INR",
            reason="Store requested human verification (CAPTCHA). Use manual price entry to continue.",
            checked_at=checked_at,
        )

    json_ld = _extract_json_ld(soup)

    og_title_tag = soup.find("meta", property="og:title") or soup.find("meta", attrs={"name": "twitter:title"})
    og_title = og_title_tag.get("content", "").strip() if og_title_tag else ""

    title = (
        json_ld.get("title")
        or _first_text(soup, PLATFORM_TITLE_SELECTORS.get(platform, []))
        or og_title
        or re.sub(r"\s*[:|-]\s*(Amazon|Flipkart|Meesho|Myntra).*$", "", page_title, flags=re.I).strip()
        or fallback_title
    )[:200]

    og_image_tag = soup.find("meta", property="og:image") or soup.find("meta", attrs={"name": "twitter:image"})
    raw_image = (
        json_ld.get("image")
        or (og_image_tag.get("content") if og_image_tag else None)
        or (soup.select_one("#landingImage") or {}).get("src")
    )
    image_url = _sanitize_image_url(raw_image, final_url)

    meta_price_tag = (
        soup.find("meta", property="product:price:amount")
        or soup.find("meta", property="og:price:amount")
        or soup.find(attrs={"itemprop": "price"})
    )
    meta_price = None
    if meta_price_tag:
        meta_price = parse_price(meta_price_tag.get("content") or meta_price_tag.get_text(strip=True))

    current_price = json_ld.get("price") or meta_price
    if not current_price:
        for selector in PLATFORM_PRICE_SELECTORS.get(platform, []) + PLATFORM_PRICE_SELECTORS["other"]:
            price_text = _first_text(soup, [selector])
            parsed = parse_price(price_text)
            if parsed:
                current_price = parsed
                break

    if not current_price:
        m = re.search(
            r'"(?:finalPrice|sellingPrice|discountedPrice|specialPrice|min_catalog_price|min_product_price|offerPrice)"\s*:\s*\{?\s*(?:"value"\s*:\s*)?(\d+(?:\.\d{1,2})?)',
            html,
            re.I,
        )
        if m:
            current_price = parse_price(m.group(1))

    curr_tag = soup.find("meta", property="product:price:currency") or soup.find("meta", property="og:price:currency")
    raw_currency = (json_ld.get("currency") or (curr_tag.get("content") if curr_tag else "") or "").upper()
    if raw_currency == "USD" or (not raw_currency and "amazon.com" in final_url.lower()):
        currency = "USD"
    else:
        currency = "INR"

    return ScrapeResult(
        success=True,
        url=validated_url,
        platform=platform,
        extraction_available=current_price is not None,
        fallback_to_manual=current_price is None,
        title=title,
        image_url=image_url,
        current_price=current_price,
        currency=currency,
        reason=(
            "Product title, image, and price extracted from store page."
            if current_price is not None
            else "Store page loaded, but price is dynamically rendered or protected. Please enter the current price manually."
        ),
        checked_at=checked_at,
    )


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("Usage: python scraper.py <product_url>")
        raise SystemExit(1)
    result = scrape_product(sys.argv[1])
    print(json.dumps(result.to_dict(), indent=2, ensure_ascii=False))
