# Download a Node.js CSV worker for VS Code

[Download the two assets](https://github.com/primitivesystemsdev/node-background-worker/releases/tag/first-worker-v1.0.0) named `first-worker-v1.0.0.zip` and `SHA256SUMS`. Keep them in the same folder. If you already requested a report, reopen that workspace and check its status first. A fresh download has a separate queue.

## Check and open the project

On macOS run these commands from the download folder. On Linux replace `shasum -a 256` with `sha256sum`. Stop on any error.

```sh
shasum -a 256 -c SHA256SUMS &&
mkdir -m 700 csv-trial &&
unzip -q first-worker-v1.0.0.zip -d csv-trial &&
cd csv-trial/first-worker
```

Open the inner `first-worker` folder in VS Code. Review `.devcontainer/devcontainer.json`, `.vscode/tasks.json` and the source before trusting the workspace.

- **Local Node.** Use Node 24.24+ on 24.x or 26.15.1+ on 26.x. No Docker, npm install or account needed.
- **Dev Container.** With Docker and the Dev Containers extension, choose [Dev Containers: Reopen in Container](https://code.visualstudio.com/docs/devcontainers/containers). The first image pull needs a connection. Opening the project starts no worker.

Choose **Tasks: Run Task** → **CSV 0 · Try a restart in a temporary queue**. In a terminal the same test is `node --test first-export/demo.test.mjs`. Expect one passing test and no saved workspace queue. To keep a report, follow [FIRST-WORKER.md](FIRST-WORKER.md) in the extracted folder on private local disk with SQLite locking and hard links.

## Rebuild the release assets

From the root of a clean, reviewed checkout, use Python 3 with its standard library. Choose an unused output directory.

```sh
python3 -ISB devcontainer-download/build.py ../csv-release
```

The builder copies selected source files and the MIT license, points Codespaces at the walkthrough and supplies the six [manual tasks](tasks.json). It fixes file order, permissions and timestamps, and stores the contents without compression. To check reproducibility, build again with a different output directory and compare the ZIPs with `cmp`. Keep the generated files outside the repository.
