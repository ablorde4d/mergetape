const BY_EXT: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript',
  js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', pyi: 'Python', ipynb: 'Jupyter',
  rb: 'Ruby', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', kts: 'Kotlin', scala: 'Scala',
  swift: 'Swift', m: 'Objective-C', mm: 'Objective-C',
  c: 'C', h: 'C', cc: 'C++', cpp: 'C++', cxx: 'C++', hpp: 'C++', cs: 'C#', fs: 'F#',
  php: 'PHP', ex: 'Elixir', exs: 'Elixir', erl: 'Erlang', clj: 'Clojure', hs: 'Haskell',
  ml: 'OCaml', lua: 'Lua', dart: 'Dart', r: 'R', jl: 'Julia', zig: 'Zig', nim: 'Nim',
  sh: 'Shell', bash: 'Shell', zsh: 'Shell', fish: 'Shell', ps1: 'PowerShell',
  sql: 'SQL', html: 'HTML', htm: 'HTML', jinja: 'HTML', jinja2: 'HTML', j2: 'HTML',
  css: 'CSS', scss: 'CSS', sass: 'CSS', less: 'CSS',
  vue: 'Vue', svelte: 'Svelte', astro: 'Astro',
  md: 'Markdown', mdx: 'Markdown', tf: 'Terraform', hcl: 'Terraform', nix: 'Nix',
  proto: 'Protocol Buffers', graphql: 'GraphQL', gql: 'GraphQL', sol: 'Solidity',
};
const BY_NAME: Record<string, string> = { dockerfile: 'Dockerfile', makefile: 'Makefile', justfile: 'Just' };

/** Language of a file path by its extension (or well-known file name); null when unknown. */
export function languageOf(path: string): string | null {
  const name = path.split('/').pop() ?? path;
  const lower = name.toLowerCase();
  if (BY_NAME[lower]) return BY_NAME[lower]!;
  if (lower.startsWith('dockerfile')) return 'Dockerfile';
  const dot = lower.lastIndexOf('.');
  if (dot <= 0) return null;
  return BY_EXT[lower.slice(dot + 1)] ?? null;
}
