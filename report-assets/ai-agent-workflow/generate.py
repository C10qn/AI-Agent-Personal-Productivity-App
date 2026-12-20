"""Generate the editable and report-ready AI agent workflow diagram."""

from pathlib import Path
from xml.etree import ElementTree as ET

OUT = Path(__file__).resolve().parent
W, H = 1050, 1390

COLORS = {
    "ink": "#172331", "muted": "#526274", "line": "#34465A",
    "blue": "#EAF2FF", "blue_stroke": "#4E77B7",
    "green": "#EAF5ED", "green_stroke": "#4D9569",
    "amber": "#FFF4D9", "amber_stroke": "#C78A16",
    "purple": "#F3EBFC", "purple_stroke": "#8A66B0",
    "white": "#FFFFFF", "pale": "#F7F9FC",
}

# Coordinates are shared by SVG and editable diagrams.net output.
NODES = [
    ("start", "ellipse", 325, 88, 400, 56, ["User enters natural-language request"], "white", "line"),
    ("mobile", "rect", 290, 176, 470, 67, ["Mobile sends message and access token", "to authenticated backend endpoint"], "blue", "blue_stroke"),
    ("backend", "rect", 290, 275, 470, 73, ["Backend authenticates user and loads", "relevant pending / recent context"], "blue", "blue_stroke"),
    ("route", "rect", 290, 380, 470, 73, ["Orchestrator routes request:", "direct handler or OpenAI function-call loop"], "blue", "blue_stroke"),
    ("retrieve", "rect", 290, 485, 470, 78, ["Retrieve verified, user-scoped records", "or Firecrawl web results when needed"], "green", "green_stroke"),
    ("detail", "diamond", 386, 596, 278, 112, ["Missing detail or", "schedule conflict?"], "amber", "amber_stroke"),
    ("followup", "rect", 28, 614, 255, 78, ["Ask focused question;", "save pending draft"], "purple", "purple_stroke"),
    ("delete", "diamond", 386, 752, 278, 112, ["Delete or cancel", "a record?"], "amber", "amber_stroke"),
    ("confirm", "rect", 28, 766, 255, 86, ["Identify exact target and scope;", "ask explicit confirmation"], "purple", "purple_stroke"),
    ("tool", "rect", 290, 908, 470, 85, ["Validate input, ownership and business rules", "Execute tool; save complete create/update"], "green", "green_stroke"),
    ("again", "diamond", 386, 1027, 278, 112, ["Another tool call", "needed?"], "amber", "amber_stroke"),
    ("result", "rect", 290, 1181, 470, 83, ["Return answer, source cards and safe trace;", "store short-lived chat for main Agent"], "blue", "blue_stroke"),
    ("end", "ellipse", 365, 1300, 320, 56, ["Display result in application"], "white", "line"),
]

EDGES = [
    ("start", "mobile", [(525, 144), (525, 176)], None),
    ("mobile", "backend", [(525, 243), (525, 275)], None),
    ("backend", "route", [(525, 348), (525, 380)], None),
    ("route", "retrieve", [(525, 453), (525, 485)], None),
    ("retrieve", "detail", [(525, 563), (525, 596)], None),
    ("detail", "followup", [(386, 652), (283, 652)], "Yes"),
    ("followup", "backend", [(155, 692), (155, 714), (12, 714), (12, 311), (290, 311)], "User replies"),
    ("detail", "delete", [(525, 708), (525, 752)], "No"),
    ("delete", "confirm", [(386, 808), (283, 808)], "Yes"),
    ("confirm", "backend", [(155, 852), (155, 877), (5, 877), (5, 303), (290, 303)], "Confirm / keep"),
    ("delete", "tool", [(525, 864), (525, 908)], "No"),
    ("tool", "again", [(525, 993), (525, 1027)], None),
    ("again", "route", [(664, 1083), (786, 1083), (786, 416), (760, 416)], "Yes"),
    ("again", "result", [(525, 1139), (525, 1181)], "No"),
    ("result", "end", [(525, 1264), (525, 1300)], None),
]

def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def svg():
    p = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
         '<defs><marker id="arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M1 1 L8 4.5 L1 8" fill="none" stroke="#34465A" stroke-width="1.6"/></marker></defs>',
         '<rect width="100%" height="100%" fill="#FFFFFF"/>',
         '<text x="525" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="27" fill="#172331">AI Agent Request Workflow</text>',
         '<text x="525" y="67" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#526274">Implemented request, follow-up, tool and response paths</text>']
    for src, dst, pts, label in EDGES:
        points = " ".join(f"{x},{y}" for x,y in pts)
        p.append(f'<polyline points="{points}" fill="none" stroke="#34465A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrow)"/>')
        if label:
            if src == "detail" and dst == "followup": lx, ly = 330, 641
            elif src == "delete" and dst == "confirm": lx, ly = 330, 797
            elif src == "detail": lx, ly = 545, 733
            elif src == "delete": lx, ly = 545, 889
            elif src == "again" and dst == "route": lx, ly = 728, 1069
            elif src == "again": lx, ly = 545, 1162
            elif src == "followup": lx, ly = 88, 733
            else: lx, ly = 79, 896
            p.append(f'<rect x="{lx-5}" y="{ly-17}" width="{max(24,len(label)*8+10)}" height="22" rx="4" fill="white"/>')
            p.append(f'<text x="{lx}" y="{ly}" font-family="Arial,sans-serif" font-size="14" font-weight="600" fill="#34465A">{esc(label)}</text>')
    for ident, shape, x,y,w,h,lines,fill,stroke in NODES:
        fill, stroke = COLORS[fill], COLORS[stroke]
        if shape == "diamond":
            p.append(f'<polygon points="{x+w/2},{y} {x+w},{y+h/2} {x+w/2},{y+h} {x},{y+h/2}" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
        elif shape == "ellipse":
            p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="28" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
        else:
            p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="11" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
        line_h = 21
        first_y = y+h/2 - (len(lines)-1)*line_h/2 + 5
        for i, line in enumerate(lines):
            p.append(f'<text x="{x+w/2}" y="{first_y+i*line_h}" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="{600 if i==0 else 400}" fill="#172331">{esc(line)}</text>')
    p.append('<text x="525" y="1380" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#526274">Temporary Coach requests use the same endpoint but remain read-only and do not store main Agent chat.</text>')
    p.append('</svg>')
    return "\n".join(p)

def drawio():
    root = ET.Element("mxfile", {"host":"app.diagrams.net","modified":"2026-12-19T00:00:00.000Z","agent":"Codex","version":"24.7.17","type":"device"})
    diag = ET.SubElement(root,"diagram",{"id":"agent-workflow","name":"AI Agent Workflow"})
    model = ET.SubElement(diag,"mxGraphModel",{"dx":"1100","dy":"900","grid":"1","gridSize":"10","guides":"1","tooltips":"1","connect":"1","arrows":"1","fold":"1","page":"1","pageScale":"1","pageWidth":str(W),"pageHeight":str(H),"math":"0","shadow":"0"})
    base = ET.SubElement(model,"root")
    ET.SubElement(base,"mxCell",{"id":"0"})
    ET.SubElement(base,"mxCell",{"id":"1","parent":"0"})
    title = ET.SubElement(base,"mxCell",{"id":"title","value":"AI Agent Request Workflow","style":"text;html=1;align=center;verticalAlign=middle;whiteSpace=wrap;fontSize=27;fontStyle=1;fontColor=#172331;","vertex":"1","parent":"1"})
    ET.SubElement(title,"mxGeometry",{"x":"250","y":"18","width":"550","height":"38","as":"geometry"})
    subtitle = ET.SubElement(base,"mxCell",{"id":"subtitle","value":"Implemented request, follow-up, tool and response paths","style":"text;html=1;align=center;verticalAlign=middle;whiteSpace=wrap;fontSize=15;fontColor=#526274;","vertex":"1","parent":"1"})
    ET.SubElement(subtitle,"mxGeometry",{"x":"250","y":"54","width":"550","height":"25","as":"geometry"})
    for ident, shape, x,y,w,h,lines,fill,stroke in NODES:
        style_shape = "rhombus" if shape=="diamond" else "ellipse" if shape=="ellipse" else "rounded=1;arcSize=12"
        style=f"{style_shape};whiteSpace=wrap;html=1;align=center;verticalAlign=middle;fillColor={COLORS[fill]};strokeColor={COLORS[stroke]};strokeWidth=2;fontColor=#172331;fontSize=16;spacing=8;"
        cell=ET.SubElement(base,"mxCell",{"id":ident,"value":"<br>".join(lines),"style":style,"vertex":"1","parent":"1"})
        ET.SubElement(cell,"mxGeometry",{"x":str(x),"y":str(y),"width":str(w),"height":str(h),"as":"geometry"})
    for i,(src,dst,pts,label) in enumerate(EDGES):
        cell=ET.SubElement(base,"mxCell",{"id":f"edge{i}","value":label or "","style":"edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=classic;endFill=1;strokeColor=#34465A;strokeWidth=2;fontColor=#34465A;fontSize=14;labelBackgroundColor=#FFFFFF;","edge":"1","parent":"1","source":src,"target":dst})
        geom=ET.SubElement(cell,"mxGeometry",{"relative":"1","as":"geometry"})
        if len(pts)>2:
            arr=ET.SubElement(geom,"Array",{"as":"points"})
            for x,y in pts[1:-1]: ET.SubElement(arr,"mxPoint",{"x":str(x),"y":str(y)})
    foot = ET.SubElement(base,"mxCell",{"id":"foot","value":"Temporary Coach requests use the same endpoint but remain read-only and do not store main Agent chat.","style":"text;html=1;align=center;verticalAlign=middle;whiteSpace=wrap;fontSize=13;fontColor=#526274;","vertex":"1","parent":"1"})
    ET.SubElement(foot,"mxGeometry",{"x":"120","y":"1360","width":"810","height":"25","as":"geometry"})
    return ET.tostring(root,encoding="unicode",xml_declaration=True)

OUT.mkdir(parents=True,exist_ok=True)
(OUT/"Figure_3_4_AI_Agent_Workflow_Revised.svg").write_text(svg(),encoding="utf-8")
(OUT/"Figure_3_4_AI_Agent_Workflow_Revised.drawio").write_text(drawio(),encoding="utf-8")
print(OUT)
