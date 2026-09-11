/** A language as it is drawn: one name, and the one colour every chart draws it in. */
export interface Language {
  name: string;
  color: string;
}

interface KnownLanguage extends Language {
  /** Spelled as `extensionOf` returns them: a leading dot, lower case. */
  extensions: readonly string[];
}

/**
 * Every extension this report recognises, one row per language. Keyed the other way round — an
 * extension to a name and a colour, as the two tables this replaced both were — a language drifts
 * into two colours, and five of them had. A second colour now costs a second row, which the suite
 * refuses.
 *
 * Most colours are GitHub Linguist's, and where the two tables disagreed Linguist settled it.
 */
export const LANGUAGES: readonly KnownLanguage[] = [
  { name: 'JavaScript', color: '#f1e05a', extensions: ['.js', '.jsx', '.mjs', '.cjs'] },
  { name: 'TypeScript', color: '#3178c6', extensions: ['.ts', '.tsx'] },
  { name: 'Vue', color: '#41b883', extensions: ['.vue'] },
  { name: 'Svelte', color: '#ff3e00', extensions: ['.svelte'] },
  { name: 'HTML', color: '#e34c26', extensions: ['.html'] },
  { name: 'CSS', color: '#563d7c', extensions: ['.css'] },
  { name: 'SCSS', color: '#c6538c', extensions: ['.scss'] },
  { name: 'Sass', color: '#a53b70', extensions: ['.sass'] },
  { name: 'Less', color: '#1d365d', extensions: ['.less'] },
  { name: 'Python', color: '#3572a5', extensions: ['.py'] },
  { name: 'Ruby', color: '#701516', extensions: ['.rb'] },
  { name: 'PHP', color: '#4f5d95', extensions: ['.php'] },
  { name: 'Java', color: '#b07219', extensions: ['.java'] },
  { name: 'Kotlin', color: '#a97bff', extensions: ['.kt'] },
  { name: 'Scala', color: '#c22d40', extensions: ['.scala'] },
  { name: 'Go', color: '#00add8', extensions: ['.go'] },
  { name: 'Rust', color: '#dea584', extensions: ['.rs'] },
  // `.h` is Linguist's default for C, and the table this came from read it as a "C/C++" it then
  // had no colour for.
  { name: 'C', color: '#555555', extensions: ['.c', '.h'] },
  { name: 'C++', color: '#f34b7d', extensions: ['.cpp', '.cc', '.hpp'] },
  { name: 'C#', color: '#178600', extensions: ['.cs'] },
  { name: 'Swift', color: '#f05138', extensions: ['.swift'] },
  { name: 'Objective-C', color: '#438eff', extensions: ['.m'] },
  { name: 'Zig', color: '#ff0000', extensions: ['.zig'] },
  { name: 'Elixir', color: '#6e4a7e', extensions: ['.ex', '.exs'] },
  { name: 'Erlang', color: '#b83998', extensions: ['.erl'] },
  { name: 'Haskell', color: '#5e5086', extensions: ['.hs'] },
  { name: 'Clojure', color: '#db5855', extensions: ['.clj'] },
  { name: 'Lua', color: '#000080', extensions: ['.lua'] },
  { name: 'Dart', color: '#00b4ab', extensions: ['.dart'] },
  { name: 'R', color: '#198ce7', extensions: ['.r'] },
  { name: 'JSON', color: '#292929', extensions: ['.json'] },
  { name: 'YAML', color: '#cb171e', extensions: ['.yml', '.yaml'] },
  { name: 'TOML', color: '#9c4221', extensions: ['.toml'] },
  { name: 'XML', color: '#0060ac', extensions: ['.xml'] },
  { name: 'SQL', color: '#e38c00', extensions: ['.sql'] },
  { name: 'GraphQL', color: '#e10098', extensions: ['.graphql', '.gql'] },
  { name: 'Shell', color: '#89e051', extensions: ['.sh', '.bash', '.zsh', '.fish'] },
  { name: 'PowerShell', color: '#012456', extensions: ['.ps1'] },
  { name: 'Markdown', color: '#083fa1', extensions: ['.md'] },
  { name: 'MDX', color: '#fcb32c', extensions: ['.mdx'] },
  { name: 'reStructuredText', color: '#141414', extensions: ['.rst'] },
  { name: 'Docker', color: '#384d54', extensions: ['.dockerfile'] },
  { name: 'Terraform', color: '#5c4ee5', extensions: ['.tf'] },
  { name: 'Node.js', color: '#689d6a', extensions: ['.node'] },
  { name: 'WebAssembly', color: '#689d6a', extensions: ['.wasm'] },
];

const BY_EXTENSION = new Map<string, Language>(
  LANGUAGES.flatMap(({ name, color, extensions }) =>
    extensions.map((extension) => [extension, { name, color }] as const),
  ),
);

// An unmapped extension becomes the label, so a string out of a diff path is drawn verbatim. The
// sinks it reaches escape today — Vue interpolation, and the `html` tag every tooltip is built
// with — and this is what keeps the label safe for the next sink written. The ETL has already
// removed every `<`, so this is the second of two guards: it drops what an attempt leaves behind,
// since `x.img src=a onerror=alert(1)>` still retains `=`, `(` and `)`. Escaping here would be
// wrong, because the same string is drawn as an SVG text node on the axis, where an entity
// renders literally.
const safeLabel = /^[\w +#-]+$/;

/** Grey, so an extension no row above claims reads as the unnamed thing it is. */
const UNNAMED = '#808080';

/**
 * What an extension is drawn as. An extension the table does not name keeps itself as its label
 * rather than being dropped: `.astro` is a real share of a real diff, and a chart that omits it
 * reports a smaller year than the one beside it.
 */
export const languageOf = (extension: string): Language =>
  BY_EXTENSION.get(extension) ?? {
    name: safeLabel.test(extension.slice(1)) ? extension.slice(1) : 'Other',
    color: UNNAMED,
  };

export const languageName = (extension: string): string => languageOf(extension).name;
