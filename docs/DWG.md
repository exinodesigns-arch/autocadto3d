# DWG conversion assessment

**Recommendation for a design practice** — Start with a local export from a properly licensed CAD workstation. Accept ASCII DXF in the prototype. Keep native DWG automation as a separate project until licensing, conversion fidelity and confidentiality have been checked.

| Route | Intended use | Decision |
| --- | --- | --- |
| AutoCAD Save As | Open a working copy, choose a DXF file type and ASCII output, then import the result | Preferred for a small number of client drawings with an existing licence |
| ODA File Converter | Desktop or batch DWG/DXF conversion | ODA says non-members may use its example applications only for non-commercial purposes. Confirm commercial rights with ODA before any business use. No converter is bundled or invoked. |
| Commercial SDK integration | Repeated conversion at volume | Request current terms covering internal processing, deployment and any redistribution. Evaluate on representative files before estimating implementation cost. |

## Pilot procedure

1. Keep the source DWG untouched. Work on a local copy. Resolve missing Xrefs, proxy objects and fonts. Isolate a single storey in model space.
2. Prepare straight wall centrelines and opening markers as described in the [drawing guide](../README.md). Converting formats alone does not turn wall outlines or door blocks into semantic walls.
3. Use Save As → Other Formats, select a DXF version such as AutoCAD 2010 DXF, choose ASCII in the options, preserve adequate precision and save. Reopen the DXF in CAD to check known lengths, layer names and rotation.
4. In Exino, map layers and confirm the source unit. Check two independent control dimensions, opening counts, sill heights and corner connections. Record discrepancies before approving the model for presentation.
5. Repeat on real projects with millimetres, imperial units, rotated segments, Xrefs and blocks. Compare the number of manual edits, time per sheet and import failures against the existing workflow.

If conversion is later automated, use a separate isolated process with approved software, private per-job directories, bounded execution time and cleanup. Pass fixed arguments directly to a process API, without building a shell command from filenames. Avoid uploading client files to unknown conversion sites.

The original backend contained an incomplete converter command. The proposal removes that fragment. DWG uploads currently return guidance to convert first. No DWG engine or live DWG round-trip was tested.

## Vendor references

- [Autodesk — Export a drawing to DXF](https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-5EA0F1DC-EA92-4ADB-9BDF-C352DF3AFC5F)
- [Autodesk — DXF save options and precision](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-Core/files/GUID-1FF801F9-7FEE-4494-854D-4704A7784232-htm.html)
- [ODA — Converter use by non-members](https://www.opendesign.com/faq/question/what-are-oda-viewer-and-oda-file-converter)
- [ODA — File Converter product page](https://www.opendesign.com/guestfiles/oda_file_converter)
