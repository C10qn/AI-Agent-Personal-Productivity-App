from docx import Document
from docx.enum.text import WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import RGBColor


SOURCE = "Final_Report.docx"


def insert_after(paragraph, text="", style=None):
    new_p = OxmlElement("w:p")
    paragraph._p.addnext(new_p)
    new_paragraph = paragraph._parent.add_paragraph()
    new_paragraph._p.getparent().remove(new_paragraph._p)
    new_p.getparent().replace(new_p, new_paragraph._p)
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


def replace_placeholder(document):
    target = next(
        p for p in document.paragraphs
        if p.text.strip() == "[Rewrite in past tense and document the implemented architecture, tools, requirements, workflow, and testing approach.]"
    )
    target.text = "3.1 Development Methodology"
    target.style = "Heading 2"
    cursor = target

    def add(text="", style=None):
        nonlocal cursor
        cursor = insert_after(cursor, text, style)
        return cursor

    add(
        "This project adopted an incremental software development approach. The implementation was divided into manageable functional increments so that the core personal-management features could be established before they were connected to the AI agent and external services. Each increment was developed, checked, and refined before the next dependent feature was added. This approach was suitable because the system integrates mobile interaction, authenticated cloud storage, native calendar functions, financial records, and AI tool calling."
    )
    add(
        "The development sequence began with the shared data models, Supabase authentication, and database migrations. The backend domain modules for short-term activities, recurring plans, and finance were then implemented with separate validation, service, and repository layers. The mobile client was developed in React Native and Expo to provide the dashboard, schedule, recurring-plan, finance, and AI-agent interfaces. Finally, the OpenAI-based orchestrator, constrained tool registry, web-search capability, calendar synchronisation, and automated-task data model were integrated. TypeScript checks, automated tests, API tests, and manual interface testing were used throughout the development process."
    )

    add("3.2 Final System Overview", "Heading 2")
    add(
        "The final prototype is a cross-platform personal-management application for university students. It combines short-term activities, recurring long-term plans, personal financial records, savings goals, AI-assisted natural-language interaction, explicit web search, and native phone-calendar integration. The system presents these capabilities through a mobile-first interface while a Node.js backend applies validation, business rules, and user-specific data access."
    )
    add(
        "The system is organised around three principal user domains. Short-term activities represent one-time tasks, appointments, and payments. Recurring plans represent repeating activities and payments, and generate individual occurrences for each due date. The finance domain records income and expenses, calculates summaries, and manages savings goals and contributions. This organisation is broader and more accurate than describing every long-term commitment as a goal."
    )

    add("3.3 System Architecture", "Heading 2")
    add(
        "The architecture follows a client-server design with a separate AI-agent layer. The React Native and Expo client provides the user interface and uses a Supabase access token when calling the backend over HTTPS. The Node.js and Express backend authenticates requests, validates inputs with Zod schemas, and delegates work to domain modules. Supabase provides authentication and PostgreSQL storage, while the AI layer uses the OpenAI Responses API for reasoning and function selection. Firecrawl is used only when the user explicitly requests current external information, and Expo Calendar provides native device-calendar access on supported mobile platforms."
    )
    add(
        "The backend keeps responsibilities separate. Schedule, recurring-plan, and finance modules each contain schemas, services, repositories, and agent tools. This structure prevents the mobile interface and AI model from directly writing database records. It also makes the modules easier to test and maintain independently."
    )

    add("3.4 Data Management and User Protection", "Heading 2")
    add(
        "Supabase PostgreSQL is the durable source of truth for application data. It stores authenticated user profiles, one-time activities, recurring plans and occurrences, financial transactions, savings goals and contributions, imported device-calendar events, short-lived agent messages, and pending agent actions. Every user-owned record is associated with a user identifier. Row Level Security policies ensure that users can access only their own data."
    )
    add(
        "Device-calendar events imported into the application are stored separately from app-managed activities. This preserves their external origin and allows the unified agenda to include them without allowing the application to silently modify external calendar records. App-managed short-term activities and eligible recurring occurrences may be synchronised to the device calendar, whereas the web version does not directly perform native calendar operations."
    )

    add("3.5 AI Agent and Tool Workflow", "Heading 2")
    add(
        "The AI agent is designed as a controlled orchestrator rather than as a direct database client. For questions about personal data, the backend first retrieves compact, user-scoped information through named tools, such as the current agenda, finance summary, recurring-plan summary, or savings-goal progress. This constrained retrieval approach grounds the response in current application data without permitting the language model to generate arbitrary SQL queries."
    )
    add(
        "For actions such as creating a short-term activity, recording a transaction, creating a recurring plan, or adding a savings goal, the agent asks a focused follow-up question when an essential detail is missing. The structured partial request is stored as a short-lived pending action. Once the required details are available, the agent calls an allow-listed backend tool and the application automatically saves the requested action. The tool input is validated with Zod, the request is authenticated, and the service layer applies domain rules before the repository writes to Supabase. The interface then returns a readable response and a visible action trace."
    )
    add(
        "Current public information is handled through an explicit web-search workflow. Firecrawl retrieves source material when the user requests a current fact, price, trend, or external event. OpenAI then summarises only the returned material. The mobile interface displays result cards with their individual source links so that users can inspect the origin of each result."
    )

    add("3.6 Implementation Refinements from the Proposal", "Heading 2")
    add(
        "The proposal established the initial direction of the project. During implementation, several design decisions were refined to better match the actual system and its intended student use cases. These refinements are not changes to the project purpose; they clarify the final implementation and improve usability, maintainability, and transparency."
    )
    table = document.add_table(rows=1, cols=3)
    cursor._p.addnext(table._tbl)
    headers = ["Proposal direction", "Final implementation", "Reason for refinement"]
    for cell, text in zip(table.rows[0].cells, headers):
        cell.text = text
        set_cell_shading(cell, "1F4E78")
        for run in cell.paragraphs[0].runs:
            run.font.color.rgb = RGBColor(255, 255, 255)
            run.font.bold = True
    rows = [
        ("Calendar events and reminders", "Short-term activities with mobile device-calendar import and synchronisation", "Reflects the actual mobile workflow and keeps imported records distinct from app-managed activities."),
        ("Goal management", "Recurring long-term plans, recurring payments, scheduled agent tasks, and separate savings goals", "A single goal concept was too narrow for routines, commitments, payments, and information tasks."),
        ("General AI assistant", "Tool-based AI agent with user-scoped retrieval, validation, pending-action state, and action traces", "Provides a clearer reliability boundary and reduces unsupported data access."),
        ("Confirmation before every AI write action", "Automatic save after essential details, authentication, and backend validation", "Reduces unnecessary interaction while retaining input and ownership checks."),
        ("Web-search concept", "Explicit Firecrawl retrieval followed by OpenAI summarisation and source-linked result cards", "Makes external information easier to verify and separates retrieval from generated explanation."),
    ]
    for values in rows:
        cells = table.add_row().cells
        for cell, value in zip(cells, values):
            cell.text = value
    cursor = insert_after(cursor, "Table 3.1 summarises the main refinements made between the proposal and the completed system.")
    cursor = insert_after(cursor, "3.7 Testing and Evaluation Approach", "Heading 2")
    cursor = insert_after(cursor, "The completed prototype will be evaluated using feature-based functional tests, AI-agent interaction tests, and usability feedback from university-student participants. Functional tests will verify expected and actual behaviour for authentication, user-specific data access, short-term activities, recurring plans, finance, savings goals, calendar synchronisation, web search, and the agent workflow. AI tests will assess whether the agent retrieves the appropriate scoped information, asks for missing details, validates actions, saves complete requests, and presents a clear action trace. The results and discussion are presented in Chapter 4.")


document = Document(SOURCE)
replace_placeholder(document)
document.save(SOURCE)
