from io import BytesIO
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle
)
from reportlab.lib.units import cm


def generar_pdf_factura(factura):
    buffer = BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=1.5 * cm,
        leftMargin=1.5 * cm,
        topMargin=1.5 * cm,
        bottomMargin=1.5 * cm
    )

    styles = getSampleStyleSheet()
    elementos = []

    elementos.append(
        Paragraph("FACTURA ELECTRÓNICA", styles["Title"])
    )

    elementos.append(Spacer(1, 15))

    cliente = factura.cliente

    datos = [
        ["Serie:", factura.serie or ""],
        ["Folio:", factura.folio or ""],
        ["UUID:", factura.uuid_fiscal or "Pendiente"],
        ["Fecha:", str(factura.fecha)],
        ["RFC receptor:", cliente.rfc if cliente else ""],
        ["Nombre receptor:", cliente.nombre if cliente else ""],
        ["Subtotal:", f"${factura.subtotal:,.2f}"],
        ["IVA:", f"${factura.total_iva:,.2f}"],
        ["Total:", f"${factura.total:,.2f}"],
        ["Estado:", factura.estado or ""]
    ]

    tabla = Table(datos, colWidths=[4 * cm, 13 * cm])

    tabla.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.lightgrey),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("PADDING", (0, 0), (-1, -1), 7),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE")
    ]))

    elementos.append(tabla)

    elementos.append(Spacer(1, 20))

    elementos.append(
        Paragraph("Conceptos", styles["Heading2"])
    )

    conceptos = [
        ["Descripción", "Cantidad", "Precio unitario", "Importe"]
    ]

    for concepto in factura.conceptos:
        conceptos.append([
            concepto.descripcion,
            str(concepto.cantidad),
            f"${concepto.valor_unitario:,.2f}",
            f"${concepto.importe:,.2f}"
        ])

    tabla_conceptos = Table(
        conceptos,
        colWidths=[8 * cm, 2 * cm, 3.5 * cm, 3.5 * cm]
    )

    tabla_conceptos.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("PADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE")
    ]))

    elementos.append(tabla_conceptos)

    doc.build(elementos)

    buffer.seek(0)

    return buffer.getvalue()