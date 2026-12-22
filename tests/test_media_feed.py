import importlib.util
import json
from pathlib import Path
import unittest
import urllib.error
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("media_feed", Path(__file__).resolve().parents[1] / "scripts/refresh-media-news.py")
feed = importlib.util.module_from_spec(spec)
spec.loader.exec_module(feed)


class FeedTests(unittest.TestCase):
    def test_rss_metadata_without_article_body(self):
        xml = b'''<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Medio de prueba</title><item><title>Una &amp; otra noticia</title><link>https://example.com/nota</link><description><![CDATA[<p>Un resumen <b>breve</b>.</p><script>no ejecutar</script>]]></description><content:encoded><![CDATA[<p>Articulo completo que no se debe copiar</p><img src="https://example.com/foto.jpg">]]></content:encoded><pubDate>Tue, 10 Nov 2026 12:00:00 GMT</pubDate></item><item><title>Enlace invalido</title><link>javascript:alert(1)</link></item></channel></rss>'''
        name, items = feed.parse_feed(xml, "https://example.com/")
        self.assertEqual(name, "Medio de prueba")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["title"], "Una & otra noticia")
        self.assertEqual(items[0]["image"], "https://example.com/foto.jpg")
        self.assertNotIn("completo", items[0]["excerpt"])
        self.assertNotIn("ejecutar", items[0]["excerpt"])
        self.assertEqual(items[0]["publishedAt"], "2026-11-10T12:00:00Z")

    def test_atom_and_missing_photo(self):
        xml = b'''<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom</title><entry><title>Otra nota</title><link rel="alternate" href="https://example.com/otra"/><summary>Resumen</summary><updated>2026-11-10T10:00:00-06:00</updated></entry></feed>'''
        _, items = feed.parse_feed(xml, "https://example.com/")
        self.assertEqual(items[0]["image"], "")
        self.assertEqual(items[0]["publishedAt"], "2026-11-10T16:00:00Z")

    def test_wordpress_uses_publisher_links_and_featured_images(self):
        payload = [{"title": {"rendered": "Nota <em>original</em>"}, "link": "https://example.com/noticia", "excerpt": {"rendered": "<p>Resumen</p>"}, "date_gmt": "2026-11-10T18:00:00", "_embedded": {"wp:featuredmedia": [{"source_url": "https://example.com/imagen.jpg"}]}}]
        _, items = feed.parse_wordpress(json.dumps(payload).encode())
        self.assertEqual(items[0]["title"], "Nota original")
        self.assertEqual(items[0]["url"], payload[0]["link"])
        self.assertEqual(items[0]["image"], "https://example.com/imagen.jpg")

    def test_empty_and_local_urls_are_rejected(self):
        for value in ("", "javascript:alert(1)", "http://example.com/", "https://127.0.0.1/", "https://localhost/", "https://user:pass@example.com/"):
            self.assertEqual(feed.https_url(value, "https://example.com/"), "")

    def test_fallback_from_rss_to_wordpress(self):
        payload = [{"title": {"rendered": "Una nota"}, "link": "https://example.com/noticia"}]
        def fetch(url):
            if "/wp-json/" in url:
                return json.dumps(payload).encode(), url
            raise OSError("RSS no disponible")
        with patch.object(feed, "fetch", side_effect=fetch):
            items, errors = feed.read_items(SOURCE)
        self.assertEqual(items[0]["title"], "Una nota")
        self.assertEqual(len(errors), 1)

    def test_front_page_without_feed(self):
        pages = {
            "https://example.com/gastronomia": b'<a href="/gastronomia/tips/como-guardar-pan-duro">x</a><a href="/gastronomia/tips">seccion</a><a href="/politica/una-nota-de-otra-seccion">x</a><a href="https://otro.com/gastronomia/a-b-c-d-e">x</a>',
            "https://example.com/gastronomia/tips/como-guardar-pan-duro": b'<meta property="og:title" content="Pan duro | Revista de prueba"><meta property="og:image" content="https://example.com/pan.jpg"><meta property="article:published_time" content="2026-12-20T10:00:00Z">',
        }
        def fetch(url):
            if url in pages:
                return pages[url], url
            raise urllib.error.HTTPError(url, 404, "no", {}, None)
        with patch.object(feed, "fetch", side_effect=fetch):
            items, _ = feed.read_items({**SOURCE, "home": "https://example.com/gastronomia"})
        self.assertEqual([entry["title"] for entry in items], ["Pan duro"])
        self.assertEqual(items[0]["image"], "https://example.com/pan.jpg")

    def test_dead_site_keeps_copy_and_is_marked(self):
        previous = {"status": "ok", "lastOkAt": "2026-12-01T00:00:00Z", "items": [NOTE]}
        with patch.object(feed, "fetch", side_effect=TimeoutError()):
            result = feed.refresh_source(SOURCE, previous, NOW)
        self.assertEqual((result["status"], result["items"], result["lastOkAt"]), ("sin_respuesta", [NOTE], "2026-12-01T00:00:00Z"))

    def test_saved_copies_are_offered_only_while_the_site_is_down(self):
        source = {**SOURCE, "archive": {SOURCE["home"]: "https://web.archive.org/web/2026/" + SOURCE["home"]}}
        with patch.object(feed, "fetch", side_effect=TimeoutError()):
            self.assertEqual(feed.refresh_source(source, {"items": [NOTE]}, NOW)["archive"], source["archive"])
        with patch.object(feed, "read_items", return_value=([NOTE], [])), patch.object(feed, "visit", return_value=(True, None)):
            self.assertNotIn("archive", feed.refresh_source(source, {}, NOW))

    def test_bot_filter_is_not_an_outage(self):
        with patch.object(feed, "fetch", side_effect=urllib.error.HTTPError("https://example.com", 403, "no", {}, None)):
            self.assertEqual(feed.refresh_source(SOURCE, {"items": [NOTE]}, NOW)["status"], "ok")

    def test_removed_article_is_not_linked(self):
        other = {**NOTE, "url": "https://example.com/borrada"}
        with patch.object(feed, "read_items", return_value=([NOTE, other], [])), patch.object(feed, "visit", side_effect=lambda url: ("borrada" not in url, None)):
            result = feed.refresh_source(SOURCE, {}, NOW)
        self.assertEqual(result["items"], [NOTE])
        self.assertEqual(result["status"], "ok")

    def test_photo_comes_from_the_article_when_the_feed_has_none(self):
        pages = {
            "compartir": b'<img src="/logo.png"><meta property="og:image" content="/wp-content/uploads/cafe.jpg">',
            "subida": b'<img src="/logo.png"><img src="data:image/gif;base64,x" data-lazy-src="/wp-content/uploads/plato.jpg">',
        }
        for name, photo in (("compartir", "cafe.jpg"), ("subida", "plato.jpg")):
            with self.subTest(name), patch.object(feed, "read_items", return_value=([NOTE], [])), patch.object(feed, "fetch", side_effect=lambda url: (pages[name], url)):
                self.assertEqual(feed.refresh_source(SOURCE, {}, NOW)["items"][0]["image"], "https://example.com/wp-content/uploads/" + photo)

    def test_known_photo_survives_a_blocked_article(self):
        previous = {"items": [{**NOTE, "image": "https://example.com/antes.jpg"}]}
        with patch.object(feed, "read_items", return_value=([NOTE], [])), patch.object(feed, "visit", return_value=(True, None)):
            self.assertEqual(feed.refresh_source(SOURCE, previous, NOW)["items"][0]["image"], "https://example.com/antes.jpg")

    def test_dripping_server_is_cut_off(self):
        class Dripping:
            def read1(self, _):
                return b"x"
        with self.assertRaises(TimeoutError):
            feed.read_within(Dripping(), 0)

    def test_copy_is_renewed_at_least_every_twelve_hours(self):
        self.assertTrue(feed.is_recent("2026-12-21T14:00:00Z", NOW))
        self.assertFalse(feed.is_recent("2026-12-21T12:30:00Z", NOW))
        self.assertFalse(feed.is_recent(None, NOW))


SOURCE = {"id": "ejemplo", "name": "Ejemplo", "home": "https://example.com/"}
NOTE = {"id": "external-1", "title": "Una nota", "url": "https://example.com/nota", "excerpt": "", "image": "", "publishedAt": "2026-12-01T00:00:00Z"}
NOW = "2026-12-22T00:00:00Z"
feed.ESPERAS_REINTENTO = (0,)

if __name__ == "__main__":
    unittest.main()
