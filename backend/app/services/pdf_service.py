import io
from typing import List
import qrcode
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from app.models import Profile, Voucher


def _make_qr_image(url: str) -> ImageReader:
    qr = qrcode.QRCode(version=1, box_size=6, border=1)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return ImageReader(buf)


def generate_vouchers_pdf(
    vouchers: List[Voucher],
    profile: Profile,
    network_name: str = "WiFi Network",
    hotspot_login_url: str = "http://hotspot.local/login",
    layout: str = "a4",
) -> bytes:
    """
    Generate printable PDF with QR codes for Hotspot auto-login.
    Supports 'a4' (grid) and 'thermal' (80mm POS roll).
    """
    buf = io.BytesIO()

    if layout == "thermal":
        page_w = 80 * mm
        page_h = 65 * mm
        c = canvas.Canvas(buf, pagesize=(page_w, page_h))
        for v in vouchers:
            login_link = f"{hotspot_login_url}?username={v.username}&password={v.password}"
            qr_img = _make_qr_image(login_link)

            c.setLineWidth(1)
            c.rect(3 * mm, 3 * mm, page_w - 6 * mm, page_h - 6 * mm)
            c.setFont("Helvetica-Bold", 11)
            c.drawCentredString(page_w / 2, page_h - 10 * mm, network_name[:28])

            c.setFont("Helvetica", 9)
            c.drawString(6 * mm, page_h - 18 * mm, f"Plan: {profile.name[:20]}")
            c.drawString(6 * mm, page_h - 24 * mm, f"Speed: {profile.rate_limit}")
            c.drawString(6 * mm, page_h - 30 * mm, f"Price: {profile.price}")

            c.setFont("Helvetica-Bold", 12)
            c.drawString(6 * mm, page_h - 40 * mm, f"PIN: {v.username}")
            if v.password != v.username:
                c.setFont("Helvetica", 10)
                c.drawString(6 * mm, page_h - 47 * mm, f"PASS: {v.password}")

            c.drawImage(qr_img, page_w - 28 * mm, 8 * mm, width=22 * mm, height=22 * mm)
            c.showPage()
        c.save()
        buf.seek(0)
        return buf.getvalue()

    # A4 Grid Layout (3 columns x 8 rows = 24 cards per page)
    page_w, page_h = A4
    c = canvas.Canvas(buf, pagesize=A4)
    cols, rows = 3, 8
    margin_x = 10 * mm
    margin_y = 10 * mm
    card_w = (page_w - 2 * margin_x) / cols
    card_h = (page_h - 2 * margin_y) / rows

    for idx, v in enumerate(vouchers):
        pos = idx % (cols * rows)
        if idx > 0 and pos == 0:
            c.showPage()

        col = pos % cols
        row = pos // cols
        x = margin_x + col * card_w
        y = page_h - margin_y - (row + 1) * card_h

        # Dashed border
        c.setDash(3, 2)
        c.setLineWidth(0.7)
        c.rect(x + 1.5 * mm, y + 1.5 * mm, card_w - 3 * mm, card_h - 3 * mm)
        c.setDash()

        login_link = f"{hotspot_login_url}?username={v.username}&password={v.password}"
        qr_img = _make_qr_image(login_link)

        c.setFont("Helvetica-Bold", 8.5)
        c.drawString(x + 4 * mm, y + card_h - 6.5 * mm, network_name[:22])

        c.setFont("Helvetica-Bold", 11)
        c.drawString(x + 4 * mm, y + card_h - 14 * mm, f"{v.username}")
        if v.password != v.username:
            c.setFont("Helvetica", 8)
            c.drawString(x + 4 * mm, y + card_h - 19 * mm, f"Pass: {v.password}")

        c.setFont("Helvetica", 7.5)
        c.drawString(x + 4 * mm, y + 5 * mm, f"{profile.rate_limit} | {profile.price}")

        qr_size = 18 * mm
        c.drawImage(
            qr_img,
            x + card_w - qr_size - 3.5 * mm,
            y + 4 * mm,
            width=qr_size,
            height=qr_size,
        )

    c.save()
    buf.seek(0)
    return buf.getvalue()
