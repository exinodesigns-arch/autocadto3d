# Windows setup for Exino CAD Studio

## Run the prototype without installing anything

Right-click the downloaded ZIP and choose **Extract All**. Inside the extracted `Exino-CAD` folder, double-click `frontend\build\index.html` and open it in an up-to-date Microsoft Edge or Chrome browser. If you downloaded only the standalone HTML, open it directly. Enable graphics acceleration for WebGL 2. Plan editing and export can still work without the 3D canvas.

Open **Import DXF** to try `samples\Garden-Studio.dxf`. Check that feet are selected, then create the model. Its longest wall should be 7.3152 m before wall thickness. The preview rounds to 7.315 m. Click **Export GLB** and import the result in Blender using the glTF 2.0 importer. Use Ctrl+S in the app to save an editable project separately.

## Build from the downloaded code

Install [Node.js 24](https://nodejs.org/en/download) including npm. [Git for Windows](https://git-scm.com/download/win) is optional for local version control. Use the extracted folder containing the top-level `package.json`. The public main branch still needs the reviewed patch to contain this implementation.

In File Explorer open that folder, type `powershell` into the address bar and press Enter. Run each line after the previous one succeeds.

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd start
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). Leave the terminal running. Ctrl+C stops it. If that port is taken, run `$env:PORT = "5050"` before starting and use [http://127.0.0.1:5050](http://127.0.0.1:5050).

The first install needs network access to npm. The offline build does not. Use the `.cmd` forms in PowerShell to avoid execution-policy issues with script launchers. If Node is unrecognised, reopen PowerShell after installing. If the server starts but the root page is missing, run the build at the project root first.

## Continue development in Codex

In a second PowerShell window opened in the same root folder, install the OpenAI CLI for Codex and start a local session.

```powershell
npm.cmd install -g @openai/codex
codex.cmd --version
codex.cmd
```

Choose **Sign in with ChatGPT** and follow the prompts. Use the native Windows sandbox when prompted. Alternatively open the extracted folder as a local project in the ChatGPT desktop app with Codex. The CAD application itself needs no API key. Keep confidential client drawings outside the coding workspace unless you have permission to share them with the coding tool.

A suggested first task for Codex follows.

> Read README.md, run npm.cmd test and npm.cmd run build, and explain how to update wall defaults and opening rules. Keep all edits local. Show the diff and wait for my explicit approval before publishing anything to GitHub.

For official setup guidance see [OpenAI Codex CLI](https://github.com/openai/codex#installing-and-running-codex-cli) and [Windows support](https://developers.openai.com/codex/windows/).

## Repeat the browser and Blender checks

After building, install the Playwright test browser once. The tests launch a temporary server themselves. You can stop any separate development server.

```powershell
npx.cmd playwright install chromium
npm.cmd run check:browser
```

The browser suite exports GLBs and project JSON under `test-output`. Run the next command from the project root after installing [Blender](https://www.blender.org/download/). Substitute your Blender installation directory if different.

```powershell
& "C:\Program Files\Blender Foundation\Blender 4.3\blender.exe" --background --factory-startup --python-exit-code 1 --python .\tests\blender_check.py
```

This starts a separate background Blender process with a blank scene. It checks wall groups, outside dimensions, a doorway and the edited height. Look for `Blender checks passed`.

## Review a local patch

The extracted source already contains all changes. To inspect the patch separately, use a clean checkout of commit `2fd9a19aa4093d5c327283455431d275c84b5c40`. From that checkout, give Git the full path to the patch in the downloaded package. These commands only inspect it.

```powershell
git apply --stat "C:\path\to\Exino-CAD\review\Proposed-changes.patch"
git apply --check "C:\path\to\Exino-CAD\review\Proposed-changes.patch"
```

No push, branch creation on GitHub, deployment or pull request is involved.
