"""CSV export of items: auth, content, filters, escaping and query count."""

import csv
import io

from django.urls import reverse
from rest_framework import status

from catalog.tests.factories import make_item
from common.testing import BaseAPITestCase


class ItemExportTests(BaseAPITestCase):
    def rows(self, response):
        return list(csv.reader(io.StringIO(response.content.decode())))

    def test_anonymous_requests_are_rejected(self):
        response = self.client.get(reverse("item-export"))
        self.assertIn(
            response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)
        )

    def test_returns_csv_attachment_with_header_and_rows(self):
        self.login()
        make_item(sku="A-1", name="Widget", price="2.50")
        response = self.client.get(reverse("item-export"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "text/csv")
        self.assertEqual(response["Content-Disposition"], 'attachment; filename="items.csv"')
        rows = self.rows(response)
        self.assertEqual(rows[0], ["id", "sku", "name", "category", "price", "stock", "is_active"])
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[1][1:], ["A-1", "Widget", "General", "2.50", "0", "True"])

    def test_export_is_not_paginated(self):
        self.login()
        for n in range(30):
            make_item(sku=f"P-{n:02d}")
        self.assertEqual(len(self.rows(self.client.get(reverse("item-export")))), 31)

    def test_filters_and_ordering_apply(self):
        self.login()
        make_item(sku="CHEAP", price=1)
        make_item(sku="MID", price=50)
        make_item(sku="DEAR", price=500)
        response = self.client.get(reverse("item-export"), {"min_price": 10, "ordering": "-price"})
        skus = [row[1] for row in self.rows(response)[1:]]
        self.assertEqual(skus, ["DEAR", "MID"])

    def test_is_active_filter_applies(self):
        self.login()
        make_item(sku="LIVE")
        make_item(sku="GONE", is_active=False)
        response = self.client.get(reverse("item-export"), {"is_active": "false"})
        self.assertEqual([row[1] for row in self.rows(response)[1:]], ["GONE"])

    def test_formula_prefixed_values_are_escaped(self):
        self.login()
        make_item(sku="EVIL", name='=HYPERLINK("http://x","x")')
        make_item(sku="PLUS", name="+1 cmd")
        make_item(sku="DASH", name="-2+3")
        make_item(sku="AT", name="@SUM(A1)")
        response = self.client.get(reverse("item-export"))
        names = {row[1]: row[2] for row in self.rows(response)[1:]}
        self.assertEqual(names["EVIL"], '\'=HYPERLINK("http://x","x")')
        self.assertEqual(names["PLUS"], "'+1 cmd")
        self.assertEqual(names["DASH"], "'-2+3")
        self.assertEqual(names["AT"], "'@SUM(A1)")

    def test_query_count_does_not_grow_with_rows(self):
        self.login()
        make_item(sku="ONE")
        with self.assertNumQueries(1):  # one SELECT with the category JOIN, no pagination COUNT
            self.client.get(reverse("item-export"))
        for n in range(10):
            make_item(sku=f"N-{n}")
        with self.assertNumQueries(1):
            self.client.get(reverse("item-export"))
