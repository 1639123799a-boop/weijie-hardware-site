/*
 * Publish this static site to a public GitHub repository and enable GitHub Pages.
 * Authentication: run `gh auth login` first (or provide GH_TOKEN in the environment).
 *
 * Usage:
 *   node tools/publish_github.js [--repo weijie-hardware-site] [--dry-run]
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const ARGS = process.argv.slice(2);
const DRY_RUN = ARGS.includes("--dry-run");
const REPO_ARG = ARGS.indexOf("--repo");
const REPO_NAME = REPO_ARG >= 0 ? ARGS[REPO_ARG + 1] : "weijie-hardware-site";
const OWNER_HINT = process.env.GITHUB_OWNER || "";
const GH_CLI = path.join(ROOT, "..", ".tools", "gh", "bin", "gh.exe");
const EXCLUDE_DIRS = new Set(["_review", "_deps", "_fontpkg", "_fonts", "__pycache__", ".git", "node_modules"]);
const EXCLUDE_NAMES = new Set([".DS_Store", "Thumbs.db"]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getToken() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  try {
    const token = execFileSync(GH_CLI, ["auth", "token"], { encoding: "utf8" }).trim();
    if (token) return token;
  } catch (_) {}
  return "";
}

function collectFiles(dir, result = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (EXCLUDE_DIRS.has(entry.name)) continue;
      collectFiles(path.join(dir, entry.name), result);
    } else if (entry.isFile()) {
      if (EXCLUDE_NAMES.has(entry.name) || entry.name.endsWith(".pyc") || entry.name.endsWith(".log")) continue;
      const absolute = path.join(dir, entry.name);
      const relative = path.relative(ROOT, absolute).split(path.sep).join("/");
      result.push({ absolute, relative, size: fs.statSync(absolute).size });
    }
  }
  return result;
}

const files = collectFiles(ROOT).sort((a, b) => a.relative.localeCompare(b.relative));
const totalBytes = files.reduce((sum, item) => sum + item.size, 0);

async function main() {
  console.log(`Files: ${files.length} (${(totalBytes / 1024 / 1024).toFixed(2)} MB), repo target: ${OWNER_HINT || "<authenticated user>"}/${REPO_NAME}`);
  if (DRY_RUN) {
    console.log("Dry run only. Key files:", files.filter((f) => ["index.html", ".nojekyll", ".gitignore", "assets/js/config.js", "README.md"].includes(f.relative)).map((f) => f.relative).join(", "));
    return;
  }
  const token = getToken();
  if (!token) {
    console.error("Not authenticated. Complete `gh auth login` first, then re-run this script.");
    process.exit(2);
  }
  const headers = {
    "Authorization": `Bearer ${token}`,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "weijie-hardware-site-publisher",
    "Content-Type": "application/json"
  };

  async function api(method, route, body) {
    const response = await fetch("https://api.github.com" + route, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!response.ok) {
      const message = data && data.message ? data.message : String(text).slice(0, 300);
      const error = new Error(`${method} ${route} -> ${response.status}: ${message}`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  const user = await api("GET", "/user");
  const owner = user.login;
  const repoPath = `/repos/${owner}/${REPO_NAME}`;
  let repo = null;
  let createdRepo = false;
  try {
    repo = await api("GET", repoPath);
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  if (!repo) {
    repo = await api("POST", "/user/repos", {
      name: REPO_NAME,
      description: "东莞市伟杰五金配件厂官网｜非标定制化五金制品制造",
      private: false,
      has_issues: false,
      has_projects: false,
      has_wiki: false,
      auto_init: false
    });
    createdRepo = true;
  } else if (repo.size > 0 && !String(repo.description || "").includes("伟杰五金")) {
    throw new Error(`Repository ${owner}/${REPO_NAME} already exists and does not look like this website. Use --repo with another name.`);
  }
  console.log(`Repository: ${repo.html_url} (${createdRepo ? "created" : "existing"})`);

  let headSha = null;
  let pagesUrl = null;
  try { headSha = (await api("GET", repoPath + "/git/ref/heads/main")).object.sha; } catch (error) { if (error.status !== 404 && error.status !== 409) throw error; }
  if (!headSha) {
    // GitHub's Git Data API refuses blob creation in a completely empty repo.
    // Seed one small README through the Contents API, then replace the tree
    // with the complete website in the deployment commit below.
    await api("PUT", repoPath + "/contents/README.md", {
      message: "Initialize website repository",
      content: Buffer.from("# Weijie Hardware Site\n\nInitializing website deployment.\n").toString("base64")
    });
    await sleep(1200);
    headSha = (await api("GET", repoPath + "/git/ref/heads/main")).object.sha;
  }

  console.log("Uploading files as Git blobs...");
  const treeEntries = new Array(files.length);
  let nextIndex = 0;
  let done = 0;
  async function worker() {
    while (true) {
      const index = nextIndex++;
      if (index >= files.length) break;
      const file = files[index];
      const content = fs.readFileSync(file.absolute).toString("base64");
      const blob = await api("POST", repoPath + "/git/blobs", { content, encoding: "base64" });
      treeEntries[index] = { path: file.relative, mode: "100644", type: "blob", sha: blob.sha };
      done += 1;
      if (done % 20 === 0 || done === files.length) console.log(`  ${done}/${files.length}`);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));

  const tree = await api("POST", repoPath + "/git/trees", { tree: treeEntries });
  const commit = await api("POST", repoPath + "/git/commits", {
    message: "Deploy Weijie Hardware website",
    tree: tree.sha,
    parents: headSha ? [headSha] : []
  });
  if (headSha) {
    await api("PATCH", repoPath + "/git/refs/heads/main", { sha: commit.sha, force: false });
  } else {
    await api("POST", repoPath + "/git/refs", { ref: "refs/heads/main", sha: commit.sha });
    try { await api("PATCH", repoPath, { default_branch: "main" }); } catch (_) {}
  }
  console.log("Committed:", commit.sha.slice(0, 12));

  let pages = null;
  try { pages = await api("GET", repoPath + "/pages"); } catch (error) { if (error.status !== 404) throw error; }
  if (!pages) {
    try {
      pages = await api("POST", repoPath + "/pages", { source: { branch: "main", path: "/" } });
    } catch (error) {
      if (error.data && /already exists/i.test(String(error.data.message))) pages = await api("GET", repoPath + "/pages");
      else throw error;
    }
  }
  pagesUrl = pages.html_url || `https://${owner.toLowerCase()}.github.io/${REPO_NAME}/`;
  console.log("Pages URL:", pagesUrl);

  try { await api("PATCH", repoPath, { homepage: pagesUrl, description: "东莞市伟杰五金配件厂官网｜非标定制化五金制品制造" }); } catch (_) {}

  console.log("Waiting for GitHub Pages to finish building...");
  let live = false;
  for (let attempt = 0; attempt < 45; attempt++) {
    await sleep(4000);
    try {
      const state = await api("GET", repoPath + "/pages");
      if (state.status === "errored") throw new Error("GitHub Pages build reported: errored");
      if (state.status) console.log(`  pages status: ${state.status}`);
    } catch (error) {
      if (!/errored/.test(String(error.message))) console.log("  status check:", error.message.slice(0, 140));
    }
    try {
      const response = await fetch(pagesUrl + "?v=" + Date.now(), { redirect: "follow" });
      if (response.ok) {
        const body = await response.text();
        if (body.includes("东莞市伟杰五金配件厂") || body.includes("伟杰五金")) {
          live = true;
          console.log("Site is live:", pagesUrl, "HTTP", response.status);
          break;
        }
      }
    } catch (_) {}
  }
  const summary = { repository: repo.html_url, pagesUrl, commit: commit.sha, files: files.length, live };
  console.log("PUBLISH_RESULT " + JSON.stringify(summary));
  if (!live) console.log("Pages accepted the deployment, but the first build was not live yet. Check the repository's Pages tab in a minute.");
}

main().catch((error) => {
  console.error("PUBLISH_FAILED:", error.message);
  if (error.data && error.data.errors) console.error(JSON.stringify(error.data.errors));
  process.exit(1);
});
