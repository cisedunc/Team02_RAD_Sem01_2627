# Package diagram for the SaigonBite subsystem (report 4.2), rendered with Graphviz.
OWN = {'TH': '522I0003', 'TI': '522K0015', 'DA': '522K0041'}

def pkg(nid, name, classes, tab='#DCE6F2', note=None, italic=False):
    rows = '<BR/>'.join(f'<I>{c}</I>' if italic else c for c in classes)
    sub = f'<TR><TD COLSPAN="2" BGCOLOR="white" ALIGN="LEFT" BALIGN="LEFT"><FONT POINT-SIZE="9" COLOR="#555555">{note}</FONT></TD></TR>' if note else ''
    return (f'  {nid} [label=<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="5">'
            f'<TR><TD BGCOLOR="{tab}" SIDES="LTR" ALIGN="LEFT"><B>{name}</B></TD><TD BORDER="0"></TD></TR>'
            f'<TR><TD COLSPAN="2" BGCOLOR="white" ALIGN="LEFT" BALIGN="LEFT">{rows}</TD></TR>{sub}</TABLE>>];')

L = []
L.append('digraph packages {')
L.append('  graph [rankdir=TB, fontname="Arial", fontsize=12, nodesep=0.45, ranksep=0.55, newrank=true, compound=true,'
         ' label=<<B>SaigonBite OFDH: package diagram of the subsystem</B> (author 522K0041)<BR/>'
         '<FONT POINT-SIZE="10">Dashed arrows are dependencies (uses). <I>Italic</I> class names are proposed for integration; the owners confirm or rename them.</FONT>>, labelloc=t];')
L.append('  node [shape=plain, fontname="Arial", fontsize=10];')
L.append('  edge [style=dashed, arrowhead=vee, color="#444444", fontname="Arial", fontsize=9];')

def cluster(cid, label, fill, body):
    L.append(f'  subgraph cluster_{cid} {{ label=<<B>{label}</B>>; labeljust=l; style="filled"; fillcolor="{fill}"; color="#7F7F7F"; fontsize=11;')
    L.extend('  ' + b for b in body)
    L.append('  }')

cluster('view', '«layer» View', '#F7F9FC', [
    pkg('v_ord', 'ordering.view', ['CustomerOrderView', 'OrderTrackingView'], note=f'UC-03, UC-04 · {OWN["TH"]}', italic=True),
    pkg('v_ops', 'operations.view', ['KitchenQueueView', 'ShipperView'], note=f'UC-08, UC-10 · {OWN["TI"]}', italic=True),
    pkg('v_mgt', 'management.view', ['MenuManagementView', 'ReportView'], note=f'UC-14, UC-16 · {OWN["DA"]}'),
])
cluster('app', '«layer» Application (use case controllers and services)', '#F7F9FC', [
    pkg('c_ord', 'ordering.control', ['OrderController', 'PaymentService «simulated, A-06»'], note=f'UC-03, UC-04 · {OWN["TH"]}', italic=True),
    pkg('c_ops', 'operations.control', ['KitchenController', 'DeliveryController'], note=f'UC-08, UC-10 · {OWN["TI"]}', italic=True),
    pkg('c_mgt', 'management.control', ['MenuController', 'ReportController', 'ReportExporter'], note=f'UC-14, UC-16 · {OWN["DA"]}'),
])
cluster('dom', '«layer» Domain (from the domain model, 2.1.7)', '#F7F9FC', [
    pkg('d_cus', 'customers', ['Customer {abstract}', 'LocalCustomer', 'ForeignTourist', 'DeliveryAddress'], tab='#E2F0D9'),
    pkg('d_ord', 'orders', ['Order', 'OrderLine', 'Voucher', 'Payment {abstract}', 'CashPayment', 'OnlinePayment'], tab='#E2F0D9'),
    pkg('d_del', 'delivery', ['Delivery', 'Shipper'], tab='#E2F0D9'),
    pkg('d_men', 'hubs_menus', ['Hub', 'KitchenStaff', 'Brand', 'MenuItem', 'HubItemAvailability'], tab='#E2F0D9'),
    pkg('d_rep', 'reports', ['SalesReport', 'SalesReportLine', '(built in memory, not stored)'], tab='#E2F0D9'),
])
cluster('da', '«layer» Data access', '#F7F9FC', [
    pkg('dao', 'dataaccess', ['CustomerDAO', 'OrderDAO', 'PaymentDAO', 'DeliveryDAO', 'HubDAO', 'BrandDAO', 'MenuItemDAO'], tab='#FCE4D6'),
])
L.append('  db [shape=cylinder, style=filled, fillcolor="#FFF2CC", fontsize=10, label=<<B>«database»</B><BR/>saigonbite (MySQL 8)<BR/><FONT POINT-SIZE="9">18 tables, 2 views (4.3.1)</FONT>>];')

edges = [
    ('v_ord', 'c_ord', ''), ('v_ops', 'c_ops', ''), ('v_mgt', 'c_mgt', ''),
    ('c_ord', 'd_cus', ''), ('c_ord', 'd_ord', ''), ('c_ord', 'd_men', ''),
    ('c_ops', 'd_ord', ''), ('c_ops', 'd_del', ''), ('c_ops', 'd_men', ''),
    ('c_mgt', 'd_men', ''), ('c_mgt', 'd_rep', ''),
    # dependencies inside the domain layer
    ('d_ord', 'd_cus', 'constraint=false'), ('d_ord', 'd_men', 'constraint=false'),
    ('d_del', 'd_ord', 'constraint=false'), ('d_rep', 'd_ord', 'constraint=false'),
    # layer-level dependencies, drawn once between the layer boxes
    ('c_mgt', 'dao', 'ltail=cluster_app, lhead=cluster_da, color="#C55A11", fontcolor="#C55A11", label=" load and save "'),
    ('dao', 'd_rep', 'ltail=cluster_da, lhead=cluster_dom, constraint=false, color="#C55A11", fontcolor="#C55A11", label=" builds domain objects "'),
    ('dao', 'db', 'label=" SQL "'),
]
for a, b, extra in edges:
    L.append(f'  {a} -> {b}' + (f' [{extra}]' if extra else '') + ';')
L.append('  { rank=same; v_ord; v_ops; v_mgt; }')
L.append('  { rank=same; c_ord; c_ops; c_mgt; }')
L.append('  { rank=same; d_cus; d_ord; d_del; d_men; d_rep; dao; }')
L.append('  v_ord -> v_ops -> v_mgt [style=invis];')
L.append('  c_ord -> c_ops -> c_mgt [style=invis];')
L.append('  d_cus -> d_ord -> d_del -> d_men -> d_rep -> dao [style=invis];')
L.append('}')
open('package_diagram.dot', 'w').write('\n'.join(L) + '\n')
