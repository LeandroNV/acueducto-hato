import unittest

from scripts.conciliar_padron import ErrorConciliacion, conciliar


class ConciliacionTest(unittest.TestCase):
    def reglas(self):
        return {
            "primer_anio": 2024,
            "corte": 2026,
            "tarifa_vigente": 70000,
            "tarifas_liquidacion": {"2024": [65000], "2025": [70000], "2026": [70000]},
            "periodos": {
                "1": [{"desde": 2024}, {"desde": 2024, "hasta": 2024}, {"desde": 2027}]
            },
            "abonos_parciales": {"1:2025": [30000]},
        }

    def fila(self):
        return {
            "numero": 1,
            "nombre": "Titular ficticio",
            "puntos": 2,
            "documento": None,
            "pagos": {2024: 130000, 2025: 30000, 2026: None, 2027: None},
        }

    def test_apertura_prepara_puntos_retirados_y_parciales(self):
        paquete = conciliar([self.fila()], self.reglas())
        resumen = paquete["resumen"]
        self.assertEqual(resumen["puntos_vigentes"], 2)
        self.assertEqual(resumen["puntos_historicos"], 3)
        self.assertEqual(resumen["pagos_historicos"], 160000)
        self.assertEqual(resumen["saldo_pendiente"], 110000)
        self.assertEqual(resumen["cuotas_liquidadas"], 2)
        self.assertEqual(resumen["cuotas"], 4)
        self.assertEqual(paquete, conciliar([self.fila()], self.reglas()))

    def test_rechaza_un_pago_sin_asignacion_confirmada(self):
        reglas = self.reglas()
        del reglas["abonos_parciales"]
        with self.assertRaises(ErrorConciliacion):
            conciliar([self.fila()], reglas)


if __name__ == "__main__":
    unittest.main()
