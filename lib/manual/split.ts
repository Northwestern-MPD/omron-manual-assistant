export interface ManualFile {
  filename: string;
  content: string;
}

const FRONT_MATTER_TITLE = 'Introduction and Safety';
const NUMBERED_HEADING = /^#\s+[*_]*\s*\d+\.\s/;

/** Remove markup left over from the PDF-to-markdown conversion. */
function stripArtifacts(text: string): string {
  return text.replace(/~~/g, '').replace(/<\/?mark>/g, '');
}

/** "# **12. Change or Delete Your Personal <u>Data**</u>" → "Change or Delete Your Personal Data" */
function cleanTitle(headingLine: string): string {
  return headingLine
    .replace(/^#+\s*/, '')
    .replace(/<\/?u>/g, '')
    .replace(/\|.*$/, '')
    .replace(/[*_]/g, '')
    .replace(/^\s*\d+\.\s*/, '')
    .trim();
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Drop sub-sections that repeat an earlier one word for word; keep same-named ones with different text. */
function dropRepeatedBlocks(lines: string[]): string[] {
  const blocks: string[][] = [];
  for (const line of lines) {
    if (/^#{2,}\s/.test(line) || blocks.length === 0) blocks.push([line]);
    else blocks[blocks.length - 1].push(line);
  }
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const block of blocks) {
    const key = block.join('\n').trim();
    const isHeadedBlock = /^#{2,}\s/.test(block[0]);
    if (isHeadedBlock && key && seen.has(key)) continue;
    seen.add(key);
    kept.push(...block);
  }
  return kept;
}

export function splitManual(markdown: string): ManualFile[] {
  const lines = stripArtifacts(markdown).split('\n');

  const sections: { title: string; body: string[]; frontMatter: boolean }[] = [];
  let seenNumbered = false;
  for (const line of lines) {
    if (/^#\s/.test(line)) {
      if (NUMBERED_HEADING.test(line)) seenNumbered = true;
      if (!seenNumbered) {
        if (sections.length === 0) sections.push({ title: FRONT_MATTER_TITLE, body: [], frontMatter: true });
        sections[0].body.push(line);
        continue;
      }
      sections.push({ title: cleanTitle(line), body: [], frontMatter: false });
      continue;
    }
    if (sections.length === 0) sections.push({ title: FRONT_MATTER_TITLE, body: [], frontMatter: true });
    sections[sections.length - 1].body.push(line);
  }

  return sections.map((section, index) => {
    const body = dropRepeatedBlocks(section.body).join('\n').trim();
    return {
      filename: `${String(index).padStart(2, '0')}-${slugify(section.title)}.md`,
      content: `# ${section.title}\n\n${body}\n`,
    };
  });
}
