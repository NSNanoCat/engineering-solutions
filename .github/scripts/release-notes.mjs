import assert from 'node:assert/strict';

export function releaseNotes(changelog, version) {
  const sections = changelog.split(/^## /m).slice(1);
  const entry = sections.find((section) => {
    const title = section.split('\n', 1)[0].trim();
    return title === version || title.replace(/ - \d{4}-\d{2}-\d{2}$/, '') === `[${version}]`;
  });
  assert.ok(entry, `Missing package CHANGELOG entry for ${version}`);
  const body = entry
    .split('\n')
    .slice(1)
    .join('\n')
    .split(/^\[[^\]]+\]: /m, 1)[0]
    .trim();
  assert.ok(body, `Empty CHANGELOG entry for ${version}`);
  return body;
}
