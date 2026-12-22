/**
 * Publish a previously reviewed, sanitized Git snapshot through GitHub's REST
 * Git database API. No git push/SSH and no token in command-line arguments.
 * Existing branches/history and unrelated files are preserved.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const [directory, repository] = process.argv.slice(2);
if (!directory || !["GleencExpo", "Gleenc-Backend"].includes(repository)) {
  throw new Error("Specify the prepared Git snapshot and a Gleenc repository.");
}

const git = (...args) => execFileSync("git", ["-C", directory, ...args], {
  maxBuffer: 20 * 1024 * 1024,
});
const entries = git("ls-tree", "-r", "-z", "HEAD").toString("utf8")
  .split("\0").filter(Boolean).map(line => {
    const split = line.indexOf("\t");
    const [mode, type, sha] = line.slice(0, split).split(" ");
    const path = line.slice(split + 1);
    if (type !== "blob" || !["100644", "100755"].includes(mode) ||
        /(^|\/)(\.git|\.env(?:\..*)?|node_modules|uploads|uploads-mobile-test)(\/|$)|\.(jks|keystore|p8|p12|pem|key|mobileprovision|sqlite\d*|db|apk|aab|ipa|zip)$/i.test(path)) {
      throw new Error("Unexpected file in sanitized snapshot: " + path);
    }
    return { path, mode, type, sha };
  });

if (entries.length === 0) throw new Error("Empty local source snapshot.");
if (process.env.GLEENC_API_DRY_RUN === "1") {
  console.log("Validated source snapshot:", repository, entries.length, "files.");
  process.exit(0);
}

const token = readFileSync(0, "utf8").trim();
if (!token) throw new Error("No GitHub authentication token supplied.");
const root = "https://api.github.com/repos/Uge-dev/" + repository;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function api(path, method = "GET", body, allowed = [], retry = true) {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  let lastError;
  for (let attempt = 0; attempt < (retry ? 3 : 1); attempt++) {
    try {
      const response = await fetch(root + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "Gleenc-release-publisher",
          ...(payload ? { "Content-Type": "application/json" } : {}),
        },
        body: payload,
        signal: AbortSignal.timeout(90000),
      });
      const raw = await response.text();
      let data = {};
      try { data = JSON.parse(raw); } catch {}
      if (response.ok || allowed.includes(response.status)) {
        return { status: response.status, data };
      }
      const reason = typeof data.message === "string" ? data.message.slice(0, 250) : "Request failed";
      const err = new Error("GitHub " + response.status + " " + reason + " (" + method + " " + path + ")");
      if (![408, 429, 500, 502, 503, 504].includes(response.status)) {
        err.permanent = true;
        throw err;
      }
      lastError = err;
    } catch (error) {
      if (error.permanent) throw error;
      lastError = error;
    }
    if (attempt < (retry ? 2 : 0)) await sleep(3000 * (attempt + 1));
  }
  throw lastError ?? new Error("GitHub API request failed.");
}

async function publish() {
  console.log("Connecting to GitHub file API:", repository);
  const { data: info } = await api("");
  const branch = info.default_branch || "main";
  const branchPath = "heads/" + encodeURIComponent(branch);
  const refPath = "/git/ref/" + branchPath;
  const ref = () => api(refPath, "GET", undefined, [404, 409]);
  let current = await ref();
  if (current.status !== 200) {
    // GitHub doesn't allow creating a Git ref through the Git database API if
    // the repository has never had a commit. Initialize with a real source file.
    const { status: branchesStatus, data: branches } = await api("/branches?per_page=1", "GET", undefined, [409]);
    if (branchesStatus !== 409 && (!Array.isArray(branches) || branches.length)) {
      throw new Error("The default branch is unavailable; refusing to overwrite other branches.");
    }
    const seed = entries.find(e => e.path === "README.md") ??
      entries.find(e => e.path === "README-SHARED-START-HERE.md") ??
      entries.find(e => e.path === "package.json");
    if (!seed) throw new Error("No suitable initial source file.");
    console.log("Initializing empty repository with", seed.path);
    try {
      await api("/contents/" + encodeURIComponent(seed.path), "PUT", {
        message: "Initialize Gleenc source repository",
        content: git("cat-file", "blob", seed.sha).toString("base64"),
      }, [], false);
    } catch (error) {
      // The server may have committed before the response was interrupted.
      current = await ref();
      if (current.status !== 200) throw error;
    }
    current = await ref();
  }
  if (current.status !== 200 || !current.data?.object?.sha) {
    throw new Error("Cannot determine the remote branch head.");
  }
  const parent = current.data.object.sha;
  const { data: baseCommit } = await api("/git/commits/" + parent);
  let tree = baseCommit.tree.sha;
  const { data: initialTree } = await api("/git/trees/" + tree + "?recursive=1");
  if (initialTree.truncated || !Array.isArray(initialTree.tree)) {
    throw new Error("Remote source tree is incomplete; no files changed.");
  }
  const existing = new Map(initialTree.tree.map(e => [e.path, e]));
  const changes = entries.filter(e => existing.get(e.path)?.sha !== e.sha ||
    existing.get(e.path)?.mode !== e.mode);
  if (!changes.length) {
    console.log("Already verified on GitHub:", repository, branch, parent);
    return;
  }
  let batch = [], bytes = 0, count = 0;
  const flush = async () => {
    if (!batch.length) return;
    const { data } = await api("/git/trees", "POST", { base_tree: tree, tree: batch });
    tree = data.sha;
    count += batch.length;
    console.log("Prepared", count + "/" + changes.length, "changed files.");
    batch = [];
    bytes = 0;
  };
  for (const entry of changes) {
    const content = git("cat-file", "blob", entry.sha);
    let value;
    try {
      value = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content);
      if (!Buffer.from(value, "utf8").equals(content) || content.includes(0)) value = undefined;
    } catch {}
    const { path, mode, type, sha } = entry;
    let item;
    if (value !== undefined && content.length <= 100 * 1024) {
      item = { path, mode, type, content: value };
    } else {
      // Separate binary and bigger text blobs keep API tree requests small.
      const { data: blob } = await api("/git/blobs", "POST", {
        content: content.toString("base64"),
        encoding: "base64",
      });
      if (blob.sha !== sha) throw new Error("GitHub blob integrity mismatch: " + path);
      item = { path, mode, type, sha };
    }
    const size = Buffer.byteLength(JSON.stringify(item));
    if (batch.length && (bytes + size > 150 * 1024 || batch.length >= 24)) await flush();
    batch.push(item);
    bytes += size;
  }
  await flush();
  const { data: finalTree } = await api("/git/trees/" + tree + "?recursive=1");
  if (finalTree.truncated || !Array.isArray(finalTree.tree)) throw new Error("Cannot verify uploaded tree.");
  const verified = new Map(finalTree.tree.map(e => [e.path, e]));
  for (const entry of entries) {
    if (verified.get(entry.path)?.sha !== entry.sha || verified.get(entry.path)?.mode !== entry.mode) {
      throw new Error("Remote file integrity mismatch: " + entry.path);
    }
  }
  const { data: commit } = await api("/git/commits", "POST", {
    message: "Publish updated Gleenc test release",
    tree,
    parents: [parent],
  });
  // Never force-update a branch or overwrite concurrent changes.
  try {
    await api("/git/refs/" + branchPath, "PATCH", { sha: commit.sha, force: false }, [], false);
  } catch (error) {
    const actual = await ref();
    if (actual.data?.object?.sha !== commit.sha) throw error;
  }
  const actual = await ref();
  if (actual.data?.object?.sha !== commit.sha) throw new Error("Remote branch commit could not be confirmed.");
  console.log("Verified", repository, "on GitHub:", commit.sha);
}

try { await publish(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
