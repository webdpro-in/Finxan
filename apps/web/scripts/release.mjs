// Finds the latest published release and its installers, so the website offers only files that exist.
// GitHub Actions runs it before the build. Usage: node release.mjs owner/repo, which prints NEXT_PUBLIC_RELEASE=…
const token = process.env.GITHUB_TOKEN;
const KIND = [[/\.dmg$/i, "dmg"], [/-setup\.exe$/i, "exe"], [/\.msi$/i, "msi"], [/\.deb$/i, "deb"], [/\.rpm$/i, "rpm"], [/\.AppImage$/i, "appimage"]];
export function installers(release, repo) {
  const from = `https://github.com/${repo}/releases/download/`, files = [];
  for (const a of release?.assets ?? []) {
    const kind = KIND.find(([r]) => r.test(a.name))?.[1];
    if (!kind || a.state !== "uploaded" || !a.browser_download_url.toLowerCase().startsWith(from.toLowerCase()) || files.some((f) => f.kind === kind)) continue;
    files.push({ kind, url: a.browser_download_url, size: a.size, ...(/^sha256:[0-9a-f]{64}$/.test(a.digest ?? "") && { sha256: a.digest.slice(7) }) });
  }
  return { version: files.length ? release.tag_name.replace(/^v/, "") : null, files };
}
const main = async (repo) => {
  const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { accept: "application/vnd.github+json", "user-agent": "finxan-site-build", ...(token && { authorization: `Bearer ${token}` }) } });
  if (!r.ok && r.status !== 404) throw new Error(`GitHub answered ${r.status}`); // 404 means nothing is published yet.
  console.log(`NEXT_PUBLIC_RELEASE=${JSON.stringify(installers(r.ok ? await r.json() : null, repo))}`);
};
if (process.argv[1]?.endsWith("release.mjs")) main(process.argv[2]).catch((e) => { console.error(e.message); process.exit(1); });
