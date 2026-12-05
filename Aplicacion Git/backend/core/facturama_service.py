import os
import base64
import requests

from decimal import Decimal, ROUND_HALF_UP
from requests.auth import HTTPBasicAuth
from dotenv import load_dotenv

load_dotenv()


class FacturamaService:

    def __init__(self):

        self.base_url = os.getenv(
            "FACTURAMA_BASE_URL",
            "https://apisandbox.facturama.mx"
        ).rstrip("/")

        self.user = os.getenv("FACTURAMA_USER")
        self.password = os.getenv("FACTURAMA_PASSWORD")

        if not self.user or not self.password:
            raise ValueError(
                "Faltan las credenciales de Facturama"
            )

        self.auth = HTTPBasicAuth(
            self.user,
            self.password
        )

        self.headers = {
            "User-Agent": self.user,
            "Accept": "application/json",
            "Content-Type": "application/json"
        }

    def request(self, method, endpoint, data=None):

        response = requests.request(
            method=method,
            url=f"{self.base_url}/{endpoint.lstrip('/')}",
            json=data,
            auth=self.auth,
            headers=self.headers,
            timeout=60
        )

        if not response.ok:
            raise RuntimeError(
                f"Facturama HTTP {response.status_code}: "
                f"{response.text}"
            )

        if not response.content:
            return None

        return response.json()

    @staticmethod
    def money(value):

        return float(
            Decimal(str(value)).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )
        )

    def construir_cfdi(self, factura):

        cliente = factura.cliente

        if not cliente:
            raise ValueError("La factura no tiene cliente")

        if not factura.conceptos:
            raise ValueError("La factura no tiene conceptos")

        items = []

        for concepto in factura.conceptos:

            importe = Decimal(str(concepto.importe))
            cantidad = Decimal(str(concepto.cantidad))
            valor_unitario = Decimal(str(concepto.valor_unitario))

            item_total = importe

            item = {
                "ProductCode": concepto.clave_prod_serv,
                "UnitCode": concepto.clave_unidad,
                "Unit": (
                    "Servicio"
                    if concepto.clave_unidad == "E48"
                    else "Unidad"
                ),
                "Description": concepto.descripcion,
                "Quantity": float(cantidad),
                "UnitPrice": self.money(valor_unitario),
                "Subtotal": self.money(importe),
                "TaxObject": concepto.objeto_imp,
                "Total": self.money(item_total)
            }

            if concepto.objeto_imp == "02":

                iva = (
                    importe * Decimal("0.16")
                ).quantize(
                    Decimal("0.01"),
                    rounding=ROUND_HALF_UP
                )

                item["Taxes"] = [
                    {
                        "Name": "IVA",
                        "Base": self.money(importe),
                        "Rate": 0.16,
                        "Total": self.money(iva),
                        "IsRetention": False,
                        "IsFederalTax": True
                    }
                ]

                item["Total"] = self.money(importe + iva)

            items.append(item)

        fecha = factura.fecha.strftime("%Y-%m-%dT%H:%M:%S")

        payload = {
            "NameId": 1,
            "Date": fecha,
            "Serie": factura.serie,
            "Folio": factura.folio,
            "Currency": factura.moneda,
            "CfdiType": "I",
            "PaymentForm": factura.forma_pago,
            "PaymentMethod": factura.metodo_pago,
            "ExpeditionPlace": factura.lugar_expedicion,
            "Exportation": factura.exportacion,

            "Receiver": {
                "Rfc": cliente.rfc.upper(),
                "Name": cliente.nombre,
                "CfdiUse": cliente.uso_cfdi,
                "FiscalRegime": cliente.regimen_fiscal,
                "TaxZipCode": cliente.codigo_postal
            },

            "Items": items
        }

        #Factura global para público en general
        if (
            cliente.rfc.upper() == "XAXX010101000"
            and cliente.nombre.strip().upper() == "PUBLICO EN GENERAL"
        ):
            payload["GlobalInformation"] = {
                "Periodicity": "04",  # Mensual
                "Months": factura.fecha.strftime("%m"),
                "Year": factura.fecha.strftime("%Y")
            }

        return payload

    def timbrar(self, factura):

        payload = self.construir_cfdi(factura)

        return self.request(
            "POST",
            "/3/cfdis",
            payload
        )

    def descargar_xml(self, facturama_id):

        resultado = self.request(
            "GET",
            f"/cfdi/xml/issued/{facturama_id}"
        )

        if not resultado or not resultado.get("Content"):
            raise RuntimeError(
                "Facturama no devolvió el XML"
            )

        return base64.b64decode(
            resultado["Content"]
        ).decode("utf-8")

    def descargar_pdf(self, facturama_id):

        resultado = self.request(
            "GET",
            f"/cfdi/pdf/issued/{facturama_id}"
        )

        if not resultado or not resultado.get("Content"):
            raise RuntimeError(
                "Facturama no devolvió el PDF"
            )

        return base64.b64decode(
            resultado["Content"]
        )

    def obtener_lugares_expedicion(self):
        return self.request(
            "GET",
            "/BranchOffice"
        )

    def obtener_series(self, id_sucursal):
        return self.request(
            "GET",
            f"/serie/{id_sucursal}"
        )