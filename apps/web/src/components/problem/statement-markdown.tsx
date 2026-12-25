import 'katex/dist/katex.min.css';
import Markdown, { type Components } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

/**
 * What a statement may contain: GitHub's list without images, plus the class
 * names `remark-math` marks math with. It runs before KaTeX, whose own output
 * is trusted. Ids keep their names: the Markdown library already prefixes them.
 */
const STATEMENT_SCHEMA: typeof defaultSchema = {
  ...defaultSchema,
  clobberPrefix: '',
  tagNames: defaultSchema.tagNames?.filter((tagName) => tagName !== 'img'),
  attributes: {
    ...defaultSchema.attributes,
    code: [['className', /^language-./, 'math-inline', 'math-display']],
  },
};

/** The page's own headings are h1 and h2, so a statement's start at h3; a wide table scrolls in its own box. */
const STATEMENT_COMPONENTS: Components = {
  h1: 'h3',
  h2: 'h3',
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

/** A Problem's statement: GitHub-flavoured Markdown with KaTeX math; raw HTML and images are dropped. */
export function StatementMarkdown({ statement }: { statement: string }) {
  return (
    <div className="statement-markdown">
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeSanitize, STATEMENT_SCHEMA], rehypeKatex]}
        components={STATEMENT_COMPONENTS}
      >
        {statement}
      </Markdown>
    </div>
  );
}
