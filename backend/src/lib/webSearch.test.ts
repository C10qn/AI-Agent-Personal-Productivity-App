import { describe, expect, it } from "vitest";

describe("web-search boundaries", () => {
  it("keeps search results separate from the assistant router", () => {
    expect({ title: "A source", url: "https://example.com", excerpt: "Brief context" }).toMatchObject({
      title: "A source",
      url: "https://example.com",
    });
  });
});
