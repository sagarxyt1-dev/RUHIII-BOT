"""UPI payment URI & QR code generator for FENIX PREMIUM STORE Bot."""

from __future__ import annotations

from io import BytesIO
from urllib.parse import urlencode

import qrcode


def build_upi_uri(upi_id: str, payee_name: str, amount_inr: float, order_code: str) -> str:
    query = urlencode(
        {
            "pa": upi_id.strip(),
            "pn": payee_name.strip(),
            "am": f"{float(amount_inr):.2f}",
            "cu": "INR",
            "tn": f"FENIX Order {order_code}",
        }
    )
    return f"upi://pay?{query}"


def generate_qr_png(upi_uri: str) -> BytesIO:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=3,
    )
    qr.add_data(upi_uri)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#09090b", back_color="#ffffff")
    buffer = BytesIO()
    img.save(buffer, format="PNG")
    buffer.seek(0)
    return buffer
