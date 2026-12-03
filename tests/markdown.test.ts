import { describe, expect, it } from "vitest";
import { renderMarkdown } from "@/lib/markdown";

describe("renderMarkdown", () => {
  it("renders basic formatting", () => {
    const html = renderMarkdown("## Title\n\nSome **bold** and *italic* text.\n\n- one\n- two");
    expect(html).toContain("<h2>Title</h2>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<li>one</li>");
  });

  it.each([
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    "[click](javascript:alert(1))",
    "[click](JaVaScRiPt:alert(1))",
    "[x](data:text/html;base64,PHNjcmlwdD4=)",
    '[x](https://ok.com" onmouseover="alert(1))',
    "<a href='javascript:alert(1)'>x</a>",
  ])("neutralises %s", (input) => {
    const html = renderMarkdown(input);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img[^>]*onerror/i);
    expect(html).not.toMatch(/href="\s*(javascript|data):/i);
    expect(html).not.toMatch(/"\s+onmouseover=/i);
  });

  it("keeps safe links", () => {
    expect(renderMarkdown("[home](/discover)")).toContain('href="/discover"');
    expect(renderMarkdown("[site](https://example.com)")).toContain('href="https://example.com"');
  });
});
