import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import requests

from . import market_news as wire


class MarketNewsTests(unittest.TestCase):
    def test_only_dated_gold_items_on_publisher_domain(self):
        def item(title="Gold rises", host="www.fxstreet.com", zone="GMT"):
            return f"""<item><title>{title}</title><link>https://{host}/news</link>
                <description>&lt;b&gt;Extract&lt;/b&gt;</description>
                <pubDate>Wed, 16 Dec 2026 23:00:00 {zone}</pubDate></item>"""

        items = [item(), item("Oil"), item(host="invalid.test"), item(zone=""),
                 item(zone="-0300")]
        xml = ("<rss><channel>" + "".join(items) + "</channel></rss>").encode()
        news = list(wire.parse(xml, wire.SOURCES["FXStreet"],
                              datetime(2026, 12, 17, tzinfo=timezone.utc)))
        self.assertEqual(len(news), 1)
        self.assertEqual(news[0]["excerpt"], "Extract")

    def test_cached_items_survive_a_feed_outage(self):
        sample = dict(url="https://www.fxstreet.com/news",
                      published=datetime.now(timezone.utc).isoformat())
        with patch.object(wire, "_cache", {}), patch.object(wire, "_next", 0), \
                patch.object(wire, "retrieve", return_value=[sample, sample]) as read:
            self.assertEqual(len(wire.headlines()["FXStreet"]["items"]), 1)
            wire.headlines()
            self.assertEqual(read.call_count, len(wire.SOURCES))
            wire._next = 0
            read.side_effect = requests.Timeout()
            cached = wire.headlines()["FXStreet"]
            self.assertTrue(cached["stale"])
            self.assertEqual(cached["items"], [sample])
