"""Draw the evaluation documents: 12 synthetic invoices and receipts, each in 4 image conditions.

uv run --with pillow==12.1.1 python evaluation/generate.py
Needs the DejaVu and Liberation fonts. The committed images are the ones that were measured.
"""

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).parent
SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"


def doc(kind, vendor, date, printed_date, reference, currency, subtotal, tax, total, items, **extra):
    fields = dict(vendor=vendor, date=date, reference=reference, currency=currency, subtotal=subtotal, tax=tax, total=total)
    return dict(kind=kind, printed_date=printed_date, items=items, fields=fields, **extra)


# Empty strings and nulls are fields the document does not show.
DOCS = [
    doc("invoice", "Northline Studio Ltd", "2026-03-14", "2026-03-14", "INV-3104", "USD", 480.00, 38.40, 518.40, [("Logo refresh", 300.00), ("Icon set", 180.00)]),
    doc("invoice", "Harbor Works", "2026-05-27", "27 May 2026", "HW/2026/118", "GBP", 1250.00, 250.00, 1500.00, [("Dock inspection", 950.00), ("Written report", 300.00)]),
    doc("invoice", "Juniper House GmbH", "2026-07-19", "19/07/2026", "2026-0077", "EUR", 1840.50, 349.70, 2190.20, [("Oak table", 1490.50), ("Delivery", 350.00)], comma=True),
    doc("invoice", "Cedar & Finch", "2025-11-30", "November 30, 2025", "CF-90812", "USD", 96.25, 7.94, 104.19, [("Letterpress cards", 72.25), ("Envelopes", 24.00)]),
    doc("invoice", "Atlas Print Co.", "2026-01-22", "2026-01-22", "", "USD", 310.00, 24.80, 334.80, [("Poster run", 310.00)]),
    doc("invoice", "Bellweather Design", "2026-02-16", "16/02/2026", "BD-441", "GBP", None, None, 640.00, [("Consulting day", 640.00)]),
    doc("receipt", "Corner Street Coffee", "2026-04-18", "04/18/2026", "004518", "USD", 13.50, 1.18, 14.68, [("Flat white", 4.75), ("Bagel", 5.25), ("Juice", 3.50)]),
    doc("receipt", "Mercado Azul", "2026-06-21", "21/06/2026", "88120", "EUR", 27.40, 5.75, 33.15, [("Olives", 6.90), ("Cheese", 12.50), ("Bread", 8.00)]),
    doc("receipt", "Pine Hardware", "2026-08-29", "2026-08-29", "T-20931", "USD", 58.97, 4.87, 63.84, [("Hammer", 21.99), ("Screws", 8.49), ("Paint", 28.49)]),
    doc("receipt", "Kestrel Books", "2026-09-13", "13 Sep 2026", "7731", "GBP", None, None, 42.97, [("Atlas", 24.99), ("Notebook", 8.99), ("Pens", 8.99)]),
    doc("receipt", "Riverside Pharmacy", "", None, "R-55092", "USD", 31.20, 0.00, 31.20, [("Bandages", 11.20), ("Vitamins", 20.00)]),
    doc("receipt", "Luna Bakery", "2026-10-25", "10/25/2026", "", "USD", 18.00, 1.49, 19.49, [("Sourdough", 9.00), ("Croissant x3", 9.00)]),
]
SYMBOL = {"USD": "$", "EUR": "€", "GBP": "£"}


def money(value, item):
    text = f"{value:,.2f}"
    if item.get("comma"):
        text = text.translate(str.maketrans(",.", ".,"))
    return SYMBOL[item["fields"]["currency"]] + text


def draw_invoice(item):
    image = Image.new("RGB", (1000, 1100), "white")
    pen, fields, lines = ImageDraw.Draw(image), item["fields"], []

    def text(x, y, value, size=24, right=False):
        font = ImageFont.truetype(SANS, size)
        pen.text((x - pen.textlength(value, font) if right else x, y), value, font=font, fill="#1c1c1c")
        return value

    lines.append(text(70, 60, fields["vendor"], 40))
    lines.append(text(70, 118, "14 Example Quay, Sampletown", 20))
    lines.append(text(930, 66, "INVOICE", 32, True))
    y = 200
    if fields["reference"]:
        lines.append(text(70, y, "Invoice no.") + " " + text(260, y, fields["reference"]))
        y += 38
    lines.append(text(70, y, "Invoice date") + " " + text(260, y, item["printed_date"]))
    lines.append(text(70, y + 70, "Bill to", 20))
    lines.append(text(70, y + 98, "Marlow Trading Company"))
    y += 190
    lines.append(text(70, y, "Description", 20) + " " + text(930, y, "Amount", 20, True))
    pen.line((70, y + 34, 930, y + 34), fill="#777777", width=2)
    y += 54
    for name, price in item["items"]:
        lines.append(text(70, y, name) + " " + text(930, y, money(price, item), right=True))
        y += 46
    y += 40
    for label, key, size in (("Subtotal", "subtotal", 24), ("VAT" if fields["currency"] != "USD" else "Sales tax", "tax", 24), ("Total due", "total", 30)):
        if fields[key] is not None:
            lines.append(text(600, y, label, size) + " " + text(930, y, money(fields[key], item), size, True))
            y += 50
    lines.append(text(70, 1020, "Payment within 30 days. Thank you.", 20))
    return image, "\n".join(lines)


def draw_receipt(item):
    fields, width = item["fields"], 34
    row = lambda left, right: left + right.rjust(width - len(left))
    lines = [fields["vendor"].upper().center(width), "22 Sample Road".center(width), ""]
    if fields["reference"]:
        lines.append(f"Receipt #{fields['reference']}")
    if item["printed_date"]:
        lines.append(f"{item['printed_date']}  10:42")
    lines += ["-" * width, *(row(name, money(price, item)) for name, price in item["items"]), "-" * width]
    for label, key in (("SUBTOTAL", "subtotal"), ("TAX", "tax"), ("TOTAL", "total")):
        if fields[key] is not None:
            lines.append(row(label, money(fields[key], item)))
    lines += ["", row("CARD", money(fields["total"], item)), "", "THANK YOU".center(width)]
    font = ImageFont.truetype(MONO, 26)
    image = Image.new("RGB", (640, 60 + 40 * len(lines)), "#fbfaf6")
    pen = ImageDraw.Draw(image)
    for index, line in enumerate(lines):
        pen.text((50, 30 + 40 * index), line, font=font, fill="#2a2a2a")
    return image, "\n".join(" ".join(line.split()) for line in lines if line)


def degrade(image, condition, rng):
    if condition == "noisy":
        image = image.filter(ImageFilter.GaussianBlur(1.1))
        pixels = image.load()
        for _ in range(image.width * image.height // 25):
            shade = rng.randrange(60, 230)
            pixels[rng.randrange(image.width), rng.randrange(image.height)] = (shade,) * 3
    elif condition == "rotated":
        image = image.rotate(rng.choice((-1, 1)) * rng.uniform(3, 6), expand=True, fillcolor="#d8d4ca", resample=Image.Resampling.BICUBIC)
    elif condition == "low_resolution":
        image = image.resize((image.width * 2 // 5, image.height * 2 // 5), Image.Resampling.BILINEAR)
    return image


def main():
    rng = random.Random(20261230)
    manifest = []
    for number, item in enumerate(DOCS, 1):
        image, transcript = (draw_invoice if item["kind"] == "invoice" else draw_receipt)(item)
        for condition in ("clean", "noisy", "rotated", "low_resolution"):
            name = f"{number:02}-{condition}.jpg"
            degrade(image, condition, rng).save(HERE / "images" / name, quality=85)
            manifest.append({"image": name, "document": number, "kind": item["kind"], "condition": condition, "fields": item["fields"], "transcript": transcript})
    (HERE / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
