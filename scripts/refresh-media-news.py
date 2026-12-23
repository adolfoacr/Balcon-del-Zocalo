"""Actualiza la copia de titulares de las revistas de «En el medio», sin copiar artículos.

Cada revista se lee por separado: si una falla, las demás se actualizan igual y la que falló queda marcada
para que la app no mande a nadie a una página caída.
"""
import concurrent.futures
import datetime as dt
import hashlib
import html
from html.parser import HTMLParser
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 4_000_000
AGENT = "Mozilla/5.0 (compatible; BalconNews/2.0)"
ESPERAS_REINTENTO = (20,)  # segundos antes del segundo intento de cada dirección
TIEMPO_LECTURA = 15  # segundos sin recibir nada
TIEMPO_TOTAL = 30  # segundos para una página completa: una revista lenta no debe detener a las demás
NOTAS_POR_REVISTA = 6
HORAS_ENTRE_COPIAS = 11  # aunque no haya notas nuevas, la fecha de revisión se guarda al menos cada 12 horas
DIAS_PARA_AVISAR = 3


def es_transitorio(error):
    """True si el fallo suele ser pasajero: el servidor del medio respondió 408, 429 o 5xx, o la red falló o tardó de más."""
    if isinstance(error, urllib.error.HTTPError):
        return error.code in (408, 429) or 500 <= error.code < 600
    return isinstance(error, OSError)


def describe(error):
    return f"HTTP {error.code}" if isinstance(error, urllib.error.HTTPError) else type(error).__name__


def https_url(value, base=""):
    if not str(value or "").strip():
        return ""
    url = urllib.parse.urlsplit(urllib.parse.urljoin(base, html.unescape(str(value or "")).strip()))
    if url.scheme != "https" or not url.hostname or url.username or url.password:
        return ""
    if url.hostname in ("localhost", "localhost.localdomain") or url.hostname.endswith((".local", ".internal")):
        return ""
    try:
        if not ipaddress.ip_address(url.hostname).is_global:
            return ""
    except ValueError:
        pass
    return urllib.parse.urlunsplit(url._replace(fragment=""))


def public_url(value):
    url = https_url(value)
    if not url:
        raise ValueError("La fuente debe ser una dirección HTTPS pública.")
    host = urllib.parse.urlsplit(url).hostname
    addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    if not addresses or any(not ipaddress.ip_address(address[4][0]).is_global for address in addresses):
        raise ValueError("La fuente no resuelve a una dirección pública.")
    return url


class PublicRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, newurl):
        newurl = public_url(urllib.parse.urljoin(request.full_url, newurl))
        result = super().redirect_request(request, fp, code, message, headers, newurl)
        if result and urllib.parse.urlsplit(newurl).netloc != urllib.parse.urlsplit(request.full_url).netloc:
            for key in ("Authorization", "Apikey"):
                result.remove_header(key)
        return result


def fetch(url, headers=None):
    request = urllib.request.Request(public_url(url), headers={"User-Agent": AGENT, "Accept": "application/rss+xml,application/atom+xml,application/json,text/xml,text/html;q=0.8", **(headers or {})})
    with urllib.request.build_opener(PublicRedirect()).open(request, timeout=TIEMPO_LECTURA) as response:
        return read_within(response, time.monotonic() + TIEMPO_TOTAL), response.geturl()


def read_within(response, deadline):
    """Lee por partes. El límite de urllib solo cuenta silencios, y un servidor que gotea datos podría tardar horas."""
    data = b""
    while chunk := response.read1(65536):
        data += chunk
        if len(data) > MAX_BYTES:
            raise ValueError("La respuesta del medio supera el límite de lectura.")
        if time.monotonic() > deadline:
            raise TimeoutError("La respuesta del medio tardó demasiado.")
    return data


class TextAndImages(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text, self.images, self.feeds = [], [], []
        self.meta, self.links = {}, []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("script", "style"):
            self.skip += 1
        elif tag == "img":
            self.images.append(attrs.get("data-src") or attrs.get("data-lazy-src") or attrs.get("src") or "")
        elif tag == "link" and "alternate" in attrs.get("rel", "") and attrs.get("type") in ("application/rss+xml", "application/atom+xml"):
            self.feeds.append(attrs.get("href", ""))
        elif tag == "meta" and attrs.get("content"):
            self.meta.setdefault(attrs.get("property") or attrs.get("name") or "", attrs["content"])
        elif tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = max(0, self.skip - 1)
        elif tag in ("p", "div", "br", "li"):
            self.text.append(" ")

    def handle_data(self, data):
        if not self.skip:
            self.text.append(data)


def clean_text(value, length=260):
    parser = TextAndImages()
    parser.feed(str(value or ""))
    text = re.sub(r"\s+", " ", html.unescape(" ".join(parser.text))).strip()
    text = re.sub(r"\s*\[?\u2026\]?\s*$", "", text)
    return text if len(text) <= length else text[:length].rsplit(" ", 1)[0] + "…"


def image_in(value, base):
    parser = TextAndImages()
    parser.feed(str(value or ""))
    return next((url for item in parser.images if (url := https_url(item, base))), "")


def iso_date(value):
    if not isinstance(value, str) or not value:
        return ""
    try:
        date = parsedate_to_datetime(value)
    except (ValueError, TypeError):
        try:
            date = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        except (ValueError, TypeError):
            return ""
    return date.replace(tzinfo=date.tzinfo or dt.timezone.utc).astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def tag(node):
    return node.tag.rsplit("}", 1)[-1]


def child_text(node, *names):
    return next((child.text or "" for child in node if tag(child) in names), "")


def item(title, url, excerpt="", image="", published=""):
    url = https_url(url)
    title = clean_text(title, 240)
    if not title or not url:
        return None
    return {"id": "external-" + hashlib.sha256(url.encode()).hexdigest()[:16], "title": title, "url": url, "excerpt": clean_text(excerpt), "image": https_url(image, url), "publishedAt": iso_date(published)}


def parse_feed(data, base):
    if b"<!ENTITY" in data.upper() or b"<!DOCTYPE" in data.upper():
        raise ValueError("El documento no es un feed admitido.")
    document = ET.fromstring(data)
    entries = [node for node in document.iter() if tag(node) in ("item", "entry")]
    if not entries:
        raise ValueError("El feed no contiene publicaciones.")
    items = []
    for entry in entries:
        links = [node for node in entry if tag(node) == "link"]
        link = next((node.attrib["href"] for node in links if node.attrib.get("href") and node.attrib.get("rel", "alternate") == "alternate"), child_text(entry, "link"))
        link = https_url(link, base)
        description = child_text(entry, "description", "summary")
        image = ""
        for node in entry.iter():
            if tag(node) == "thumbnail" or tag(node) in ("content", "enclosure") and node.attrib.get("type", "image/").startswith("image/"):
                image = https_url(node.attrib.get("url", ""), link)
                if image:
                    break
        image = image or image_in(description, link) or image_in(child_text(entry, "encoded", "content"), link)
        parsed = item(child_text(entry, "title"), link, description, image, child_text(entry, "pubDate", "published", "updated"))
        if parsed:
            items.append(parsed)
    channel = next((node for node in document if tag(node) == "channel"), document)
    return clean_text(child_text(channel, "title"), 120), items


def parse_wordpress(data):
    posts = json.loads(data)
    if not isinstance(posts, list):
        raise ValueError("El medio no devolvió publicaciones.")
    items = []
    for post in posts:
        media = post.get("_embedded", {}).get("wp:featuredmedia", [])
        photo = media[0].get("source_url", "") if media and isinstance(media[0], dict) else ""
        parsed = item(post.get("title", {}).get("rendered", ""), post.get("link", ""), post.get("excerpt", {}).get("rendered", ""), photo, post.get("date_gmt") or post.get("date"))
        if parsed:
            items.append(parsed)
    return "", items


def article_links(page, base):
    """Direcciones de notas en una portada sin feed: rutas con un título largo dentro de la misma sección."""
    section = urllib.parse.urlsplit(base)
    links = []
    for href in page.links:
        url = https_url(href, base)
        parts = urllib.parse.urlsplit(url)
        slug = parts.path.rstrip("/").rsplit("/", 1)[-1]
        if parts.netloc == section.netloc and parts.path.startswith(section.path.rstrip("/") + "/") and slug.count("-") >= 3 and url not in links:
            links.append(url)
    return links


def read_page(url):
    data, final = fetch(url)
    page = TextAndImages()
    page.feed(data.decode("utf-8", errors="replace"))
    return page, final


def photo_of(page, url):
    """Foto de una nota: la que la revista ofrece para compartirla o, si no hay, la primera que subió a la nota."""
    shared = (page.meta.get(name, "") for name in ("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"))
    uploaded = (image for image in page.images if "/uploads/" in image)
    return next((photo for value in (*shared, *uploaded) if (photo := https_url(value, url))), "")


def without_site_name(title):
    """«Título | Nombre del sitio» sin el nombre, que la app ya muestra aparte."""
    return re.sub(r"\s+\|\s+[^|]{2,40}$", "", title)


def parse_article(url):
    page = read_page(url)[0]
    return item(without_site_name(page.meta.get("og:title", "")), url, page.meta.get("og:description", ""), photo_of(page, url), page.meta.get("article:published_time", ""))


def read_front_page(home):
    """Último recurso para revistas sin feed: portada y datos públicos de vista previa de cada nota."""
    page, final = read_page(home)
    items = []
    for url in article_links(page, final)[:NOTAS_POR_REVISTA]:
        try:
            parsed = parse_article(url)
        except (OSError, ValueError):
            continue
        if parsed:
            items.append(parsed)
    return items


def feed_candidates(source):
    home = source["home"].rstrip("/")
    known = [source.get("feed"), home + "/feed/", home + "/wp-json/wp/v2/posts?per_page=10&_embed=1"]
    return list(dict.fromkeys(filter(None, known)))


def read_items(source):
    """Prueba el feed, la API pública y la portada, en ese orden. Devuelve (notas, errores)."""
    pending, errors = feed_candidates(source), []
    for wait in (0, *ESPERAS_REINTENTO):
        time.sleep(wait)
        retry = []
        for url in pending:
            try:
                data, _ = fetch(url)
                items = parse_wordpress(data)[1] if data.lstrip().startswith(b"[") else parse_feed(data, source["home"])[1]
                if items:
                    return items, errors
            except (OSError, ValueError, ET.ParseError, KeyError, TypeError) as error:
                errors.append(f"{describe(error)} en {url}")
                if es_transitorio(error):
                    retry.append(url)
        pending = retry
        if not pending:
            break
    try:
        return read_front_page(source["home"]), errors
    except (OSError, ValueError) as error:
        return [], [*errors, f"{describe(error)} en la portada"]


def visit(url):
    """(contesta, página). Un 401, 403 o 429 es un filtro contra programas, no una caída."""
    try:
        return True, read_page(url)[0]
    except urllib.error.HTTPError as error:
        return error.code in (401, 403, 429), None
    except ValueError:
        return True, None  # contestó, pero la página pesa más que el límite de lectura
    except OSError:
        return False, None


def checked(entry):
    """La nota si su página abre, con su foto completada cuando el feed no la trae. None si no abre."""
    is_up, page = visit(entry["url"])
    if not is_up:
        return None
    return {**entry, "image": entry["image"] or (photo_of(page, entry["url"]) if page else "")}


def refresh_source(source, previous, now):
    """Une lo recién leído con la última copia. `status` decide si la app enlaza directo o abre un resumen."""
    items, errors = read_items(source)
    newest = sorted({entry["url"]: entry for entry in items}.values(), key=lambda entry: entry["publishedAt"], reverse=True)[:NOTAS_POR_REVISTA]
    known_photos = {entry["url"]: entry["image"] for entry in previous.get("items", [])}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        alive = [entry for entry in pool.map(checked, newest) if entry]  # cada nota se comprueba en cada corrida
    alive = [{**entry, "image": entry["image"] or known_photos.get(entry["url"], "")} for entry in alive]
    is_up = bool(alive) or visit(source["home"])[0]
    result = {"id": source["id"], "name": source["name"], "home": source["home"], "status": "ok" if is_up else "sin_respuesta", "lastOkAt": now if alive else previous.get("lastOkAt", ""), "items": alive or previous.get("items", [])}
    if not is_up and source.get("archive"):
        result["archive"] = source["archive"]  # copias en Internet Archive ya comprobadas; se retiran solas cuando el sitio vuelve
    if errors and not alive:
        print(f"{source['name']}: " + "; ".join(errors))
    return result


def elapsed(since, now):
    parse = lambda value: dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parse(now) - parse(since)


def days_without_news(source, now):
    return elapsed(source["lastOkAt"], now).days if source["lastOkAt"] else DIAS_PARA_AVISAR


def is_recent(updated_at, now):
    return bool(updated_at) and elapsed(updated_at, now) < dt.timedelta(hours=HORAS_ENTRE_COPIAS)


def report(sources, now):
    """Deja a la vista en GitHub qué revista falla: una corrida verde no debe esconder una fuente caída."""
    rows = ["| Revista | Estado | Notas | Con foto | Última lectura |", "|---|---|---|---|---|"]
    for source in sources:
        rows.append(f"| {source['name']} | {source['status']} | {len(source['items'])} | {sum(bool(entry['image']) for entry in source['items'])} | {source['lastOkAt'] or 'nunca'} |")
        if days_without_news(source, now) >= DIAS_PARA_AVISAR:
            print(f"::warning title=Revista sin actualizar::{source['name']} lleva {DIAS_PARA_AVISAR} días o más sin poder leerse.")
    print("\n".join(rows))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            summary.write("\n".join(rows) + "\n")


def visible_part(sources):
    return [{key: value for key, value in source.items() if key != "lastOkAt"} for source in sources]


def main():
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    configured = json.loads((ROOT / "data/media-sources.json").read_text())["sources"]
    path = ROOT / "data/media-news.json"
    copy = json.loads(path.read_text()) if path.exists() else {}
    stored = copy.get("sources", [])
    previous = {source["id"]: source for source in stored}
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(configured)) as pool:
        sources = list(pool.map(lambda source: refresh_source(source, previous.get(source["id"], {}), now), configured))
    report(sources, now)
    if all(source["status"] != "ok" for source in sources):
        raise ValueError("Ninguna revista respondió; se conserva la última copia.")
    if visible_part(sources) == visible_part(stored) and is_recent(copy.get("updatedAt"), now):
        print("Sin notas nuevas; no hace falta publicar de nuevo.")
        return
    path.write_text(json.dumps({"version": 2, "updatedAt": now, "sources": sources}, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
