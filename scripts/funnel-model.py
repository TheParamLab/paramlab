"""Run with python scripts/funnel-model.py ../smart-funnel/DF24F (trimesh, numpy, fast-simplification)."""
import json
import sys
from pathlib import Path
from collections import defaultdict
import trimesh as tm
import numpy as np

source = Path(sys.argv[1])
meta = json.loads((source / 'meta.json').read_text())
scene = tm.load_scene(source / 'assembly/Tool.glb')
groups = defaultdict(list)
for n in scene.graph.nodes_geometry:
    matrix, key = scene.graph[n]
    part = scene.geometry[key].copy().apply_transform(matrix).apply_scale(1000)
    material = part.visual.material.name.split('.')[0]
    group = meta.get(n, ['', '', 'handle'])[2]
    if n.startswith(('SMD_', 'D_', 'Insert_', 'Tact_', 'E_Tether', 'PanelScrew', 'RF_', 'G11_', 'G14_', 'G15_', 'G16_', 'E08_', 'E01_', 'E06_')) or 'loom' in n:
        continue
    if n.startswith(('Mesh','B04_')): group = 'filter'
    elif n.startswith(('Scale','Mark 2','Mark 5','Piping')): group = 'base'
    elif n.startswith('F_Cam'): group = 'cam'
    elif n.startswith(('F_Shoe','F_Collar','F_Bar')): group = 'clamp'
    elif n.startswith('F_Window'): group = 'window'
    elif n.startswith('F_Seal'): group = 'seal'
    elif n == 'F_Gear1': group = 'engineLeft'
    elif n.startswith(('F_Gear','F_Plug')): group = 'engine'
    elif n.startswith('F_Magnet'): group = 'magnet'
    elif n.startswith('C02_'): group = 'code'
    elif group not in ('base','lock'): group = 'handle'
    part.visual = tm.visual.ColorVisuals()
    part.merge_vertices()
    limit = 9500 if n in ('F_Body','H01_Rear','H02_Front') else 3500 if n.startswith(('F_Gear','F_Cam')) else 1150
    if len(part.faces)>limit:
        part = part.simplify_quadric_decimation(face_count=limit)
    if material != 'IPS active' and len(part.faces)>32:
        part = tm.graph.smooth_shade(part, angle=np.radians(42),facet_minarea=None)
    groups[group,material].append(part)
for path in sorted((source/'mesh').glob('G01_*.stl')):
    part = tm.load_mesh(path)
    part.apply_transform(tm.transformations.rotation_matrix(-np.pi/2,[1,0,0]))
    groups['gearboxLeft' if path.stem == 'G01_Gear1' else 'gearbox','Rotors'].append(tm.graph.smooth_shade(part,angle=np.radians(42),facet_minarea=None))
out = tm.Scene()
for (group, material), parts in groups.items():
    geom = tm.util.concatenate(parts)
    name = group+'_'+material.replace(' ','')
    out.add_geometry(geom,node_name=name,geom_name=name)
    print(name,len(geom.faces),geom.bounds.round().astype(int).flatten())
dest = Path('apps/web/public/devices/funnel.glb')
dest.parent.mkdir(exist_ok=True,parents=True)
dest.write_bytes(tm.exchange.gltf.export_glb(out,include_normals=False))
print(dest.stat().st_size)
