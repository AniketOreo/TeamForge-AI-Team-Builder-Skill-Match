// Embeds every user and project that has no embedding yet.  npm run embed:backfill
// After switching AI provider, re-embed everything (old and new vectors can't be compared):
//   npm run embed:backfill -- --reset
import { updateProjectEmbedding, updateUserEmbedding } from '../src/lib/embeddings.js';
import { admin, must } from '../src/lib/supabase.js';

export async function backfill({ reset = false } = {}) {
  const usersQ = admin.from('users').select('id');
  const projectsQ = admin.from('projects').select('id');
  const users = must(await (reset ? usersQ : usersQ.is('embedding', null)), 'list users');
  const projects = must(await (reset ? projectsQ : projectsQ.is('embedding', null)), 'list projects');
  console.log(`[embed] ${users.length} users, ${projects.length} projects to embed`);

  for (const [i, u] of users.entries()) {
    await updateUserEmbedding(u.id);
    if ((i + 1) % 10 === 0) console.log(`[embed] users ${i + 1}/${users.length}`);
  }
  for (const p of projects) await updateProjectEmbedding(p.id);
  console.log('[embed] done');
}

if (/backfill-embeddings\.(ts|js)$/.test(process.argv[1] ?? '')) {
  backfill({ reset: process.argv.includes('--reset') }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
