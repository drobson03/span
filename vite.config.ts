import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin, type Rolldown } from "vite";

type OutputChunk = Rolldown.OutputChunk;

const CLIENT_ENTRY = "src/entry.client.ts";
const VIRTUAL_ID = "virtual:client-assets";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

interface Chunks {
  readonly scripts: ReadonlyArray<string>;
  readonly styles: ReadonlyArray<string>;
}

interface ClientAssets extends Chunks {
  readonly preload: ReadonlyArray<string>;
  readonly pages: Readonly<Record<string, Chunks>>;
}

const empty: ClientAssets = { scripts: [], styles: [], preload: [], pages: {} };

/**
 * Hands the Worker the URLs of the client bundle, so the pages it renders can
 * load it, and preload the chunks of the page they show. In dev they are the
 * source modules Vite serves; in a build they are the hashed files of the
 * client build, which runs before the Worker's.
 */
function clientAssets(): Plugin {
  let built: ClientAssets | undefined;

  return {
    name: "span:client-assets",
    sharedDuringBuild: true,
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ID) return;
      const assets: ClientAssets =
        this.environment.mode === "dev"
          ? {
              ...empty,
              scripts: ["/@vite/client", `/${CLIENT_ENTRY}`],
              styles: ["/src/app.css"],
            }
          : (built ?? empty);
      return `export default ${JSON.stringify(assets)};`;
    },
    generateBundle(_, bundle) {
      if (this.environment.name !== "client") return;
      const root = this.environment.config.root;
      const chunks = new Map<string, OutputChunk>();
      for (const output of Object.values(bundle)) {
        if (output.type === "chunk") chunks.set(output.fileName, output);
      }

      // A chunk and every chunk it imports statically, itself first
      const closure = (chunk: OutputChunk): Chunks => {
        const seen = new Set<string>();
        const styles = new Set<string>();
        const visit = (fileName: string) => {
          const current = chunks.get(fileName);
          if (current === undefined || seen.has(fileName)) return;
          seen.add(fileName);
          for (const css of current.viteMetadata?.importedCss ?? []) styles.add(`/${css}`);
          for (const imported of current.imports) visit(imported);
        };
        visit(chunk.fileName);
        return { scripts: [...seen].map((file) => `/${file}`), styles: [...styles] };
      };

      const entry = [...chunks.values()].find((chunk) => chunk.isEntry);
      if (entry === undefined) return;
      const { scripts, styles } = closure(entry);
      const pages: Record<string, Chunks> = {};
      for (const chunk of chunks.values()) {
        if (chunk.isDynamicEntry && chunk.facadeModuleId !== null) {
          pages[path.relative(root, chunk.facadeModuleId)] = closure(chunk);
        }
      }
      built = { scripts: scripts.slice(0, 1), styles, preload: scripts.slice(1), pages };
    },
  };
}

export default defineConfig({
  server: {
    port: 3000,
  },
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    minify: "oxc",
  },
  environments: {
    client: {
      build: {
        rollupOptions: { input: CLIENT_ENTRY },
      },
    },
  },
  builder: {
    // The client first, so the Worker's build can name its files.
    async buildApp(builder) {
      const { client, ...servers } = builder.environments;
      if (client) await builder.build(client);
      for (const environment of Object.values(servers)) {
        await builder.build(environment);
      }
    },
  },
  plugins: [tailwindcss(), clientAssets()],
});
