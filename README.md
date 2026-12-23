# Exino CAD Studio

Turn one straight-wall CAD plan into an editable 3D study and a Blender-ready GLB. This local prototype uses React, Three.js, Express and dxf-parser. You can run the bundled HTML without an account or server.

## First model in two minutes

1. In the download, open `frontend/build/index.html` in Edge or Chrome. When working from source, follow [Windows and Codex setup](docs/Windows-Codex.md) to build that file.
2. The Courtyard example has ten walls, six doors and nine windows. Drag to orbit, right-drag to pan, scroll to zoom and use Fit view to reset. The direction marker assumes drawing +Y is north.
3. Choose **2D Plan**, select the front wall and change its height to 3300 mm. Click **Apply changes**. Select an opening row to change its offset, width, height or window sill. Return to **3D Model** to inspect.
4. Save editable JSON with the disk button or Ctrl+S. Use **Import DXF** to reopen JSON, try a sample or choose a drawing. Save first because switching projects or reloading clears in-memory edits.
5. Choose **Export GLB**. In Blender use **File → Import → glTF 2.0** and select the GLB at scale 1. Inspect a wall in the Outliner and measure a known distance before using the model.

## Preparing a client drawing

Use a working copy. Isolate one storey in model space. For DWG see the [separate conversion assessment](docs/DWG.md).

| Layer example | Import as | CAD convention |
| --- | --- | --- |
| A-WALL, A-PARTITION | Walls | One continuous straight centreline per wall, including through door and window locations |
| A-DOOR | Doors | One line along the host centreline from jamb to jamb |
| A-WINDOW | Windows | One line along the host centreline across the opening width |
| Dimensions, furniture, annotations | Ignore | Exclude unrelated lines even if they resemble walls |

Use ASCII DXF and simple LINE, LWPOLYLINE or 2D POLYLINE entities. Closed paths include the final edge. Explode nested blocks in the working copy and bind or remove external references as appropriate. Trace a centreline if you have parallel wall faces. Mapping both faces to Walls creates two walls. A door symbol, swing arc or an empty break in a wall does not identify an opening.

Choose **Import DXF** or drop a file. Confirm source units and layer roles. The tool reads `$INSUNITS` for mm, cm, metres, inches or feet. Unknown units require a choice. Start with multiplier 1 for full-size CAD coordinates. A plot scale of 1 to 100 normally needs no adjustment in a full-size model. For a scaled sketch, assign layers first, then calibrate from the *longest single wall segment* in mm. Verify a second independent dimension. Review skipped geometry and unmatched markers before accepting.

## Corrections and output

- Default height is 3000 mm and thickness is 200 mm. Edit either field and press Enter or leave it. A wall edited to another value keeps that override until reset. Set a different thickness for individual partitions as needed.
- Select a wall on the canvas or expand **Walls**. Edit start and end coordinates in local mm. The initial plan origin is the minimum wall X and Y. A white dot marks the selected start in plan. Adjacent walls stay independent, so check both ends after moving a junction.
- **Draw wall** switches to plan. Pick two points. The pen snaps to nearby endpoints or a 10 mm grid. Use numerical coordinates for exact placement. Delete a selected wall and its openings, or undo with Ctrl+Z and redo with Ctrl+Y. History retains up to 40 changes.
- **Add opening** uses offset from the start to the nearest jamb. Defaults are a 2100 mm high door or a 1300 mm high window on a 900 mm sill. Edit or remove a cut from the wall panel. Overlaps and cuts outside the wall are rejected. Door swing arcs in plan are schematic.
- Markers must run along a single wall, within 50 mm of it, with projections inside the wall. The nearest matching line wins. Projection length can differ by up to 1 mm. Check warnings when markers overlap or span joints. Use the reported local coordinates to locate missed markers.
- **Frames & glass** adds schematic frame profiles inside the openings. Disable to export bare cut-outs. Marked widths are rough openings. **Rectangular floor** adds an optional bounding slab with an oak finish, not a traced footprint. It is off for new imports and for the L-shaped sample. Keep it off for irregular plans.
- Export uses metres. DXF (x,y) maps to Three.js (x, elevation, −y), centred on plan extents. Blender restores a Z-up model. Wall groups include source layer and opening metadata. Selection colour, grid, lights, camera and dimension helpers stay out of the GLB. Absolute survey coordinates are discarded.
- Use JSON to keep editing. GLB is a mesh export. The tool does not write DWG, IFC or a revised DXF.

## Reference checks

| Sample | Original extents along centrelines | Exterior wall extents at 200 mm | Walls | Doors | Windows |
| --- | --- | --- | ---: | ---: | ---: |
| [Courtyard](samples/Courtyard.dxf) | 12000 × 9000 mm | 12.2 × 9.2 m | 10 | 6 | 9 |
| [Garden Studio](samples/Garden-Studio.dxf) | 24 × 18 ft | 7.5152 × 5.6864 m | 7 | 2 | 3 |

## Limits and operations

Single-storey concept geometry only. Curves, bulges, meshes, blocks, annotation objects and paper space are outside this importer. Elevations are flattened. The underlying parser may omit unsupported entities without reporting each one. Wall joins use simple mitres where two compatible endpoints meet. Junctions and crossing volumes can overlap. No automatic room inference, multi-floor alignment, structural analysis or construction certification. Compare every client model with the source before relying on it.

Limits are 5 MiB per file, 10,000 source segments, 250 layers, 1,000 walls, 500 markers, 50 openings per wall and 1 km extent. A wall must be at least 50 mm long. Wall height is 100–30,000 mm and thickness 25–2,000 mm. Openings must be at least 100 mm wide and high. Simplify large drawings before import.

## Local architecture

Run `npm ci`, `npm run build`, `npm test` and `npm start` at the repository root with Node 24. Open [the local app](http://127.0.0.1:5000). Build output is one self-contained HTML file. Rebuild after source changes. Only the two named samples are embedded.

Opening the HTML directly parses DXF in a browser worker. When served at the default localhost URL, the UI posts one in-memory multipart field named `file` to `POST /api/dxf`. The server returns raw segments, units and notes. JSON stays in the browser. `GET /api/health` provides a basic check. There is no upload storage, database, login or background sync. Use trusted drawings on a local workstation. The optional server has upload and worker limits but is not intended for public exposure.

The optional Docker build uses the repository root as its context. Run `docker build -f backend/Dockerfile -t exino-cad .` followed by `docker run --rm -p 127.0.0.1:5000:5000 exino-cad`. No deployment or external service is needed. See [test and setup instructions](docs/Windows-Codex.md) for the browser suite and Blender verification.
