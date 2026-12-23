function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function exportJSON(problems, patterns) {
  download('algovault-export.json', JSON.stringify({ problems, patterns }, null, 2), 'application/json');
}

export function exportMarkdown(problems, patterns) {
  const patternById = (id) => patterns.find((p) => p._id === id);
  let md = `# DSA Practice Export\n\nGenerated ${new Date().toLocaleString()}\n\n`;
  problems.forEach((p) => {
    md += `## ${p.title || 'Untitled'}\n\n`;
    md += `- Difficulty: ${p.difficulty}${p.personalDifficulty ? ` (felt like ${p.personalDifficulty})` : ''}\n`;
    md += `- Status: ${p.status}\n`;
    if (p.sourceLink) md += `- Link: ${p.sourceLink}\n`;
    if (p.topics?.length) md += `- Topics: ${p.topics.join(', ')}\n`;
    if (p.patterns?.length) md += `- Patterns: ${p.patterns.map((id) => patternById(id)?.name).filter(Boolean).join(', ')}\n`;
    md += `- Time complexity: ${p.timeComplexity || '—'} · Space complexity: ${p.spaceComplexity || '—'}\n\n`;
    if (p.description) md += `### Description\n${p.description}\n\n`;
    if (p.approach) md += `### Approach\n${p.approach}\n\n`;
    (p.codeVersions || []).forEach((v) => {
      md += `### Code — ${v.label} (${v.language})\n\`\`\`${v.language}\n${v.code}\n\`\`\`\n\n`;
    });
    (p.evaluations || []).forEach((e) => {
      md += `### Evaluation — ${new Date(e.createdAt).toLocaleString()} (${e.report?.rating}, ${e.report?.overallScore}/10)\n`;
      md += `**Transcript:** ${e.transcript}\n\n`;
      if (e.report?.shortcomings) md += `**Shortcomings:** ${e.report.shortcomings.join('; ')}\n\n`;
      if (e.report?.suggestions) md += `**Suggestions:** ${e.report.suggestions.join('; ')}\n\n`;
    });
    md += `\n---\n\n`;
  });
  download('algovault-export.md', md, 'text/markdown');
}
