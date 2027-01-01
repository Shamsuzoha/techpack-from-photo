// A small well-formedness check for the XML this app writes: tags must nest and
// close, attribute values must be quoted, and text may hold no bare & or <.

const ENTITY = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/;

/** Returns '' when the XML is well formed, otherwise what is wrong with it. */
export function xmlProblem(xml: string): string {
  let rest = xml.replace(/^<\?xml[^?]*\?>\s*/, '');
  const open: string[] = [];
  let roots = 0;
  while (rest.length) {
    const lt = rest.indexOf('<');
    const text = lt < 0 ? rest : rest.slice(0, lt);
    if (ENTITY.test(text)) return `bare & in text: ${text.slice(0, 40)}`;
    if (text.trim() && !open.length) return `text outside the root: ${text.slice(0, 40)}`;
    if (lt < 0) break;
    const gt = rest.indexOf('>', lt);
    if (gt < 0) return 'a tag that never closes';
    const tag = rest.slice(lt + 1, gt);
    rest = rest.slice(gt + 1);
    if (tag.startsWith('/')) {
      const name = tag.slice(1).trim();
      const last = open.pop();
      if (last !== name) return `</${name}> closes <${last}>`;
      continue;
    }
    const selfClosing = tag.endsWith('/');
    const body = selfClosing ? tag.slice(0, -1) : tag;
    const match = /^([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*="[^"<]*")*)\s*$/.exec(body);
    if (!match) return `a malformed tag: <${tag.slice(0, 60)}>`;
    if (ENTITY.test(match[2])) return `bare & in an attribute of <${match[1]}>`;
    const names = [...match[2].matchAll(/\s+([A-Za-z_][\w:.-]*)=/g)].map((m) => m[1]);
    if (new Set(names).size !== names.length) return `a repeated attribute in <${match[1]}>`;
    if (!open.length) roots++;
    if (roots > 1) return 'more than one root element';
    if (!selfClosing) open.push(match[1]);
  }
  return open.length ? `<${open[open.length - 1]}> is never closed` : roots === 1 ? '' : 'no root element';
}
