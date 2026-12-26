import { describe, expect, it } from "vitest";
import { installers } from "../scripts/release.mjs";
import { readDevice } from "../app/device";

const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
describe("which file a visitor gets", () => {
  it.each([
    [mac, 0, "mac", undefined], ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0", 0, "windows", undefined], ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0", 10, "windows", undefined],
    ["Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0", 0, "linux", undefined], ["Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:140.0) Firefox/140.0", 0, "linux", "deb"], ["Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:140.0) Firefox/140.0", 0, "linux", "rpm"],
    [mac, 5, "iphone", undefined], ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5, "iphone", undefined], ["Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140.0 Mobile", 5, "android", undefined], ["Mozilla/5.0 (X11; CrOS x86_64 1) Chrome/140.0", 0, null, undefined],
  ])("%s, %i touch points", (ua, touch, os, linux) => { expect(readDevice(ua, touch)).toEqual(linux ? { os, linux } : { os }); });
});
describe("which files the site offers", () => {
  const at = "https://github.com/webdpro-in/Finxan/releases/download/v0.1.0/", asset = (name: string, more = {}) => ({ name, state: "uploaded", size: 5, browser_download_url: at + name, ...more });
  it("sorts the real file names into systems and skips the rest", () => {
    const r = installers({ tag_name: "v0.1.0", assets: ["finxan_0.1.0_aarch64.dmg", "finxan_0.1.0_x64-setup.exe", "finxan_0.1.0_x64_en-US.msi", "finxan_0.1.0_amd64.deb", "finxan-0.1.0-1.x86_64.rpm", "finxan_0.1.0_amd64.AppImage", "finxan_aarch64.app.tar.gz", "latest.json", "finxan_0.1.0_x64-setup.exe.sig"].map((n) => asset(n)) }, "webdpro-in/Finxan");
    expect(r.version).toBe("0.1.0"); expect(r.files.map((f) => f.kind)).toEqual(["dmg", "exe", "msi", "deb", "rpm", "appimage"]);
  });
  it("offers nothing when nothing is published, half uploaded or hosted elsewhere", () => {
    expect(installers(null, "a/b")).toEqual({ version: null, files: [] });
    expect(installers({ tag_name: "v1", assets: [asset("x.dmg", { state: "starter" }), asset("y.dmg", { browser_download_url: "https://example.com/y.dmg" })] }, "webdpro-in/Finxan").files).toEqual([]);
  });
});
