import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "parse5";
import { BOOTSTRAP, composePage, defaultTheme, frameHeight, heightFollower, readFrameMessage } from "./shared.js";

test("the first height comes from the nearest measured width", () => {
  const page = { height: 900, heights: [[360, 8000], [768, 400], [1200, 600]] as const };
  assert.equal(frameHeight(page, 400), 8000);
  assert.equal(frameHeight(page, 728), 400);
  assert.equal(frameHeight({ height: 500 }, 728), 500);
});

test("a page that chases its frame is held at the taller height", () => {
  const follow = heightFollower();
  const heights = [300, 320, 300, 320, 300, 320, 300].map((height, index) => follow(height, index * 10));
  assert.deepEqual(heights.slice(-2), [320, 320]);
  const slow = heightFollower();
  assert.equal([300, 320, 300, 320, 300, 320, 300].map((height, index) => slow(height, index * 2000)).at(-1), 300);
});

test("link parser rejects browser commands, local files, and malformed messages", () => {
  for (const url of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,test", "/relative", "https://", "blob:https://example.com/id"]) {
    assert.equal(readFrameMessage({ type: "t3-html/link", url }), undefined);
  }
  assert.deepEqual(readFrameMessage({ type: "t3-html/link", url: "https://example.com/test" }), { type: "t3-html/link", url: "https://example.com/test" });
  assert.equal(readFrameMessage({ type: "t3-html/size", width: 728, height: NaN }), undefined);
  assert.equal(readFrameMessage({ type: "t3-html/size", width: 728, height: Infinity }), undefined);
});

function headOf(html: string) {
  const root = parse(html).childNodes.find((node) => node.nodeName === "html");
  assert.ok(root && "childNodes" in root);
  const head = root.childNodes.find((node) => node.nodeName === "head");
  assert.ok(head && "childNodes" in head);
  return head.childNodes;
}

test("theme, styles and bridge enter the real head before anything from the page", () => {
  for (const html of [
    "<!-- <head> --><main>Chart</main>",
    "<template><head><script>inert()</script></head></template><main>Chart</main>",
    "<script>const sample = '<head>';</script><main>Chart</main>",
    "<!doctype html><html><head><script>page()</script></head><body>Chart</body></html>",
    "<textarea><head></textarea><main>Chart</main>",
  ]) {
    const nodes = headOf(composePage(html, defaultTheme("dark")));
    assert.deepEqual(nodes.slice(0, 4).map((node) => node.nodeName), ["meta", "meta", "style", "script"]);
    const script = nodes[3]!;
    assert.ok("childNodes" in script && script.childNodes[0] && "value" in script.childNodes[0]);
    assert.ok(script.childNodes[0].value.startsWith("{const settings={\"theme\":{\"appearance\":\"dark\""));
    assert.ok(script.childNodes[0].value.includes(BOOTSTRAP));
  }
});

test("theme values cannot close the initialization script", () => {
  const theme = defaultTheme("light");
  theme.variables["--font-sans"] = "</script><script>attack()</script>\u2028\u2029";
  const html = composePage("<main>Safe page</main>", theme);
  assert.ok(!html.includes("<script>attack()"));
  assert.ok(html.includes("\\u003c/script>"));
  assert.ok(html.includes("\\u2028\\u2029"));
});
