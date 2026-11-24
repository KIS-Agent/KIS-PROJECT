import sys
from PIL import Image

img_path = r"C:\Users\Faizan Mehdi\.gemini\antigravity\brain\77e86c56-d81e-4a6e-8a08-21504e8acd15\.user_uploaded\media_1795386972515_8f961a3d.jpg"
im = Image.open(img_path).convert('RGB')
w, h = im.size
print(f"Image size: {w}x{h}")

def hex_code(rgb):
    return '#{:02X}{:02X}{:02X}'.format(rgb[0], rgb[1], rgb[2])

def sample(x, y, desc=""):
    # sample 3x3 average
    r, g, b = 0, 0, 0
    count = 0
    for dx in range(-1, 2):
        for dy in range(-1, 2):
            nx, ny = min(max(0, x + dx), w - 1), min(max(0, y + dy), h - 1)
            p = im.getpixel((nx, ny))
            r += p[0]
            g += p[1]
            b += p[2]
            count += 1
    avg = (r // count, g // count, b // count)
    print(f"{desc} at ({x}, {y}): {hex_code(avg)} (RGB: {avg})")
    return avg

# Let's inspect known coordinate areas:
# 1. Sidebar background: top left x=50, y=300
sample(50, 300, "Sidebar Background")
sample(50, 200, "Sidebar Background alternate")
sample(50, 80, "Sidebar Active Item (Dashboard)")

# 2. Outer App Background: top right area or gap between sidebar and content
sample(240, 20, "App Header Background")
sample(245, 100, "App Content Background Gap")
sample(600, 20, "Top Navbar Background")
sample(990, 200, "Outer Page Right Margin")

# 3. Card Backgrounds:
# Business Overview Card (white background)
sample(350, 150, "Business Overview Container Background")
# Cash in Hand card (soft peach/light salmon)
sample(320, 350, "Cash in Hand Card Background")
# Today's Sales card (soft pastel green)
sample(500, 350, "Today's Sales Card Background")
# Customer Receivables card (white / light grey)
sample(700, 350, "Customer Receivables Card Background")
# Supplier Payables card (soft pastel yellow/cream)
sample(880, 350, "Supplier Payables Card Background")
# Total Inventory Valuation card (light maize yellow)
sample(400, 580, "Total Inventory Valuation Card Background")
# Low Stock Warnings card (soft light orange)
sample(850, 580, "Low Stock Warnings Card Background")
# Recent Purchases Card (white)
sample(350, 800, "Recent Purchases Card Background")

# 4. Action Buttons:
# "+ New Purchase" button (Primary Green)
sample(835, 185, "New Purchase Button Green")
# "+ New Sale" button (Maize Accent Yellow/Gold)
sample(935, 185, "New Sale Button Gold/Yellow")

# 5. Text colors:
# Business Overview heading (Dark Slate / Charcoal Black)
sample(320, 168, "Main Heading Text")
# Sub-text: "Real-time trade position..."
sample(320, 205, "Sub-Text Label")
# Negative amount "-Rs. 10,000.00"
sample(310, 410, "Negative / Expense Red Text")
# Low Stock number "0 Items"
sample(790, 620, "Warning / Alert Orange Text")
# Greep figures "Rs. 75,005.00" in recent sales
sample(850, 888, "Sale Amount Green Text")
# Status Badge "UNPAID" / "PARTIALLY_PAID"
sample(580, 888, "UNPAID Badge Background")
sample(580, 888, "UNPAID Badge Text")
sample(565, 940, "PARTIALLY_PAID Badge Background")

# 6. Logo & Header:
# Urdu text "خالد ارشاد کمیشن ایجنٹس"
sample(340, 45, "Header Urdu Text Green")
sample(140, 35, "Sidebar Logo Urdu Text")
# Gold text "غلہ منڈی و کمیشن شاپ" in header
sample(475, 50, "Header Urdu Subtitle Gold/Yellow")
# Gold text "Khalid Irshad Commission Agents" in sidebar
sample(105, 80, "Sidebar English Subtitle")

# Status chip "Online & Synced"
sample(910, 40, "Online & Synced Chip Background")
sample(870, 40, "Online & Synced Dot Green")
