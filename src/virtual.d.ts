declare module "virtual:client-assets" {
  interface Chunks {
    readonly scripts: ReadonlyArray<string>;
    readonly styles: ReadonlyArray<string>;
  }
  const assets: Chunks & {
    /** What the entry script imports, for `modulepreload`. */
    readonly preload: ReadonlyArray<string>;
    /**
     * By source module (`src/app/pages/X.ts`): the chunks a lazily loaded
     * page needs, itself first. Empty in dev.
     */
    readonly pages: Readonly<Record<string, Chunks>>;
  };
  export default assets;
}
