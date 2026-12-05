import os
import smtplib
import ssl

from dotenv import load_dotenv
from email.message import EmailMessage
from email.utils import parseaddr

load_dotenv()


def enviar_factura_correo(
    destinatario: str,
    factura,
    pdf_bytes: bytes,
    xml: str | bytes
):
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")
    smtp_from = os.getenv("SMTP_FROM", smtp_user)
    timeout = int(os.getenv("SMTP_TIMEOUT", "30"))

    # Validar configuración
    if not smtp_user or not smtp_password or not smtp_from:
        raise RuntimeError("Configuración SMTP incompleta")

    correo = parseaddr(destinatario or "")[1]

    if not correo or "@" not in correo:
        raise ValueError("Correo destinatario inválido")

    if not pdf_bytes or not xml:
        raise ValueError("Falta el PDF o XML de la factura")

    # Preparar archivos
    identificador = factura.uuid_fiscal or str(factura.id)

    xml_bytes = xml.encode("utf-8") if isinstance(xml, str) else xml

    # Crear correo
    mensaje = EmailMessage()

    mensaje["Subject"] = (
        f"Factura electrónica {factura.serie or ''}-{factura.folio}"
    )
    mensaje["From"] = smtp_from
    mensaje["To"] = correo

    mensaje.set_content(
        f"""
Estimado cliente:

Adjuntamos su factura electrónica.

Folio: {factura.serie or ''}-{factura.folio}
UUID: {factura.uuid_fiscal or 'No disponible'}
Total: ${factura.total:,.2f}

Se incluyen los siguientes archivos:
- Factura PDF
- CFDI XML

Atentamente,
Factura Inteligente
"""
    )

    mensaje.add_attachment(
        pdf_bytes,
        maintype="application",
        subtype="pdf",
        filename=f"Factura_{identificador}.pdf"
    )

    mensaje.add_attachment(
        xml_bytes,
        maintype="application",
        subtype="xml",
        filename=f"Factura_{identificador}.xml"
    )

    contexto = ssl.create_default_context()

    try:
        # Gmail: puerto 587 con STARTTLS
        with smtplib.SMTP(
            smtp_host,
            smtp_port,
            timeout=timeout
        ) as servidor:

            servidor.ehlo()
            servidor.starttls(context=contexto)
            servidor.ehlo()

            servidor.login(smtp_user, smtp_password)

            servidor.send_message(mensaje)

        return {
            "status": "ok",
            "message": f"Factura enviada correctamente a {correo}"
        }

    except smtplib.SMTPAuthenticationError as error:
        raise RuntimeError(
            "Gmail rechazó la autenticación. "
            "Verifica el usuario y la contraseña de aplicación."
        ) from error

    except smtplib.SMTPException as error:
        raise RuntimeError(
            f"Error SMTP de Gmail: {error}"
        ) from error

    except (OSError, TimeoutError) as error:
        raise RuntimeError(
            f"No fue posible conectar con Gmail: {error}"
        ) from error