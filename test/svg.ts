import assert from 'node:assert/strict';

/** Throws unless every tag is closed in order and no text has a bare & or <. */
export function assertWellFormed(svg: string) {
  const open: string[] = [];
  const attrs = String.raw`(?:\s+[\w:-]+="[^"<]*")*`;
  const tag = new RegExp(String.raw`<(/?)([a-zA-Z]+)${attrs}\s*(/?)>`, 'g');
  for (const [, closing, name, selfClosing] of svg.matchAll(tag)) {
    if (closing) assert.equal(open.pop(), name);
    else if (!selfClosing) open.push(name!);
  }
  assert.deepEqual(open, []);
  assert.doesNotMatch(svg.replace(tag, ''), /[<>]/);
  assert.doesNotMatch(svg, /&(?!(amp|lt|gt|quot|apos);)/);
}

/** The text a reader sees, in document order. */
export const textOf = (svg: string) =>
  [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([, text]) => text);
