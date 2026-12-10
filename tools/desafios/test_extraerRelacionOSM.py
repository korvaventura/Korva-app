import unittest
from extraerRelacionOSM import cadena_geografica

XML = b"""<osm>
<node id="1" lat="-49" lon="-72" /><node id="2" lat="-49.001" lon="-72.001" />
<node id="3" lat="-49.002" lon="-72.002" /><node id="4" lat="-49.003" lon="-72.003" />
<way id="10"><nd ref="1"/><nd ref="2"/><nd ref="3"/></way>
<way id="11"><nd ref="4"/><nd ref="3"/></way>
<relation id="42"><member type="way" ref="10" role=""/>
<member type="way" ref="11" role=""/><tag k="type" v="route"/>
<tag k="route" v="hiking"/><tag k="name" v="Test"/></relation>
</osm>"""


class RelationTests(unittest.TestCase):
    def test_stitches_with_reverse_way(self):
        result = cadena_geografica(XML, 42)
        coords = result["geometry"]["coordinates"]
        self.assertEqual(len(coords), 4)
        self.assertEqual(result["properties"]["ways"], 2)
        self.assertEqual(result["properties"]["license"], "ODbL 1.0")
        self.assertTrue(all(len(p) == 2 for p in coords))

    def test_discontinuous_relation_is_rejected(self):
        content = XML.replace(b'<nd ref="4"/><nd ref="3"/>', b'<nd ref="4"/><nd ref="5"/>').replace(b'<relation id="42">', b'<node id="5" lat="-49.004" lon="-72.004"/><relation id="42">')
        with self.assertRaisesRegex(ValueError, "cadena abierta|desconectada"):
            cadena_geografica(content, 42)

    def test_missing_relation(self):
        with self.assertRaisesRegex(ValueError, "no encontrada"):
            cadena_geografica(XML, 999)


if __name__ == "__main__":
    unittest.main()
