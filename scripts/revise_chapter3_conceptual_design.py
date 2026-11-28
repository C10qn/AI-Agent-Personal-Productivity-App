from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont


REPORT = Path("Final_Report.docx")
FIGURE = Path("assets") / "chapter3_conceptual_design.png"


def font(size, bold=False):
    candidates = [
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/calibrib.ttf" if bold else "C:/Windows/Fonts/calibri.ttf",
    ]
    for candidate in candidates:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def draw_centered(draw, box, text, text_font, fill, outline, text_fill):
    left, top, right, bottom = box
    draw.rounded_rectangle(box, radius=18, fill=fill, outline=outline, width=3)
    max_width = right - left - 32
    words = text.split()
    lines, current = [], ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if draw.textbbox((0, 0), candidate, font=text_font)[2] <= max_width:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    heights = [draw.textbbox((0, 0), line, font=text_font)[3] for line in lines]
    total = sum(heights) + 10 * (len(lines) - 1)
    y = top + ((bottom - top) - total) / 2
    for line, height in zip(lines, heights):
        width = draw.textbbox((0, 0), line, font=text_font)[2]
        draw.text((left + ((right - left) - width) / 2, y), line, font=text_font, fill=text_fill)
        y += height + 10


def arrow(draw, start, end, color="#4A6174"):
    draw.line([start, end], fill=color, width=5)
    x1, y1 = start
    x2, y2 = end
    if abs(x2 - x1) >= abs(y2 - y1):
        sign = 1 if x2 > x1 else -1
        head = [(x2, y2), (x2 - 16 * sign, y2 - 9), (x2 - 16 * sign, y2 + 9)]
    else:
        sign = 1 if y2 > y1 else -1
        head = [(x2, y2), (x2 - 9, y2 - 16 * sign), (x2 + 9, y2 - 16 * sign)]
    draw.polygon(head, fill=color)


def create_figure():
    FIGURE.parent.mkdir(exist_ok=True)
    image = Image.new("RGB", (1800, 1120), "#FFFFFF")
    draw = ImageDraw.Draw(image)
    heading_font = font(42, bold=True)
    node_font = font(31, bold=True)
    storage_font = font(30, bold=True)
    draw.text((80, 44), "Conceptual Design of the Final System", font=heading_font, fill="#102A43")

    central = (550, 170, 1250, 340)
    draw_centered(draw, central, "AI Assisted Personal Management Application", node_font, "#1F4E78", "#1F4E78", "#FFFFFF")
    modules = [
        ((90, 470, 570, 660), "Authentication and User Protection", "#E8F1F8"),
        ((660, 470, 1140, 660), "Short Term Activities and Calendar Sync", "#E8F1F8"),
        ((1230, 470, 1710, 660), "Recurring Plans and Automations", "#E8F1F8"),
        ((375, 760, 855, 950), "Finance and Savings Goals", "#E8F1F8"),
        ((945, 760, 1425, 950), "AI Agent and Explicit Web Search", "#E8F1F8"),
    ]
    for box, label, fill in modules:
        draw_centered(draw, box, label, node_font, fill, "#6F8FA6", "#102A43")
    for start, end in [
        ((730, 340), (330, 470)), ((900, 340), (900, 470)), ((1070, 340), (1470, 470)),
        ((730, 340), (615, 760)), ((1070, 340), (1185, 760)),
    ]:
        arrow(draw, start, end)
    storage = (505, 1000, 1295, 1080)
    draw_centered(draw, storage, "Supabase Authentication and PostgreSQL User Owned Data", storage_font, "#DCE9F2", "#6F8FA6", "#102A43")
    arrow(draw, (900, 950), (900, 1000))
    image.save(FIGURE, quality=95)


def insert_after(paragraph, text="", style=None):
    new_element = OxmlElement("w:p")
    paragraph._p.addnext(new_element)
    new_paragraph = paragraph._parent.add_paragraph()
    new_paragraph._p.getparent().remove(new_paragraph._p)
    new_element.getparent().replace(new_element, new_paragraph._p)
    if style:
        new_paragraph.style = style
    if text:
        new_paragraph.add_run(text)
    return new_paragraph


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), fill)
    tc_pr.append(shading)


def add_table_after(document, paragraph):
    table = document.add_table(rows=1, cols=3)
    paragraph._p.addnext(table._tbl)
    table.autofit = True
    headers = ["Module", "Final responsibility", "Main implementation"]
    for cell, text in zip(table.rows[0].cells, headers):
        cell.text = text
        set_cell_shading(cell, "1F4E78")
        for run in cell.paragraphs[0].runs:
            run.font.bold = True
            run.font.color.rgb = RGBColor(255, 255, 255)
    rows = [
        ("Authentication and user protection", "Authenticates users and restricts records to their owners.", "Supabase Auth, access tokens, and Row Level Security."),
        ("Short-term activities and calendar sync", "Manages one-time tasks, appointments, payments, reminders, and device-calendar records.", "React Native schedule interface, Express schedule module, and Expo Calendar."),
        ("Recurring plans and automations", "Manages repeating activities, payments, occurrences, and scheduled agent-task settings.", "Recurring-plan module, occurrence generation, and scheduled-task API."),
        ("Finance and savings goals", "Records income and expenses, produces summaries, and manages savings contributions.", "Finance module and Supabase PostgreSQL records."),
        ("AI agent and explicit web search", "Handles natural-language requests, constrained tools, action traces, and source-grounded external search.", "OpenAI Responses API, Zod validation, tool registry, Firecrawl, and pending-action state."),
    ]
    for row in rows:
        cells = table.add_row().cells
        for cell, text in zip(cells, row):
            cell.text = text
    return table


create_figure()
document = Document(REPORT)
paragraphs = document.paragraphs
heading_index = next(i for i, p in enumerate(paragraphs) if p.text.strip() == "3.1 Development Methodology")
heading = paragraphs[heading_index]
heading.text = "3.1 Conceptual Design"
heading.style = "Heading 2"

first = paragraphs[heading_index + 1]
second = paragraphs[heading_index + 2]
first.text = (
    "The final system was conceptually designed as an AI-assisted personal-management application for university students. "
    "It integrates short-term activities, recurring long-term plans, personal finance, savings goals, native phone-calendar support, "
    "and natural-language interaction in a single mobile-first environment. The conceptual design retains the original aim of reducing "
    "fragmentation between a student's daily commitments and financial decisions, while refining the final modules to match the completed implementation."
)
second.text = (
    "Five interconnected modules form the system. Authentication and user protection manage secure access to user-owned information. "
    "Short-term activities manage one-time tasks, appointments, payments, reminders, and synchronisation with the device calendar. "
    "Recurring plans and automations manage repeating activities, payments, and scheduled information tasks. The finance module manages income, expenses, summaries, savings goals, and contributions. "
    "The AI-agent module supports natural-language interaction, retrieves user-scoped information through validated tools, and performs complete requested actions after the required details have been collected."
)
cursor = insert_after(second, "Figure 3.1 presents the relationship between the five final modules and the underlying Supabase data services.")
picture_paragraph = insert_after(cursor)
picture_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
picture_paragraph.add_run().add_picture(str(FIGURE), width=Inches(6.25))
caption = insert_after(picture_paragraph, "Figure 3.1 Conceptual design of the final system")
caption.alignment = WD_ALIGN_PARAGRAPH.CENTER
for run in caption.runs:
    run.italic = True
    run.font.size = Pt(10)
cursor = insert_after(caption, "Table 3.1 summarises the responsibilities and principal implementation of each module.")
table = add_table_after(document, cursor)

document.save(REPORT)
