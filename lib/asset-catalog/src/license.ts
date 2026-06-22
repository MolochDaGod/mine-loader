/* =====================================================
   PUBLIC ASSET LICENSE (placeholder)
   The license terms that govern third-party use of Grudge
   Studio's distributable game assets. This is a PLACEHOLDER the
   Grudge Studio team must review/replace with final legal terms
   before any public launch — see PUBLIC_ASSETS.md / LICENSE-ASSETS.md.
===================================================== */

export const ASSET_CATALOG_VERSION = "1.0.0";

export interface AssetLicense {
  /** stable license identifier returned in the API + on each asset */
  id: string;
  /** human-readable license name */
  name: string;
  /** SPDX identifier when the license maps to a standard one (null = custom) */
  spdxId: string | null;
  /** canonical URL where the full terms are published */
  url: string;
  /** one-line plain-language summary */
  summary: string;
  /** the attribution string third parties should display */
  attribution: string;
  /** the key terms, in plain language */
  terms: string[];
}

export const GRUDGE_ASSET_LICENSE: AssetLicense = {
  id: "grudge-assets-1.0",
  name: "Grudge Studio Asset License 1.0 (Placeholder)",
  spdxId: null,
  url: "https://grudge-studio.com/legal/asset-license",
  summary:
    "Grudge Studio game assets are free to use in your own games and projects with attribution. Do not resell or redistribute the raw asset files as an asset pack.",
  attribution: "Assets by Grudge Studio — https://grudge-studio.com",
  terms: [
    "You MAY use these assets (textures, icons, 3D models, tool/weapon assets) in your own games, prototypes, and projects, commercial or non-commercial.",
    "You MUST credit \"Grudge Studio\" with a link to https://grudge-studio.com in your project's credits or documentation.",
    "You MAY modify, recolor, remix, and combine the assets with your own work.",
    "You MAY NOT resell or redistribute the assets on their own (e.g. as an asset pack, NFT, or template) where the assets are the primary value.",
    "You MAY NOT use Grudge Studio's name, logo, or branding to imply endorsement of your project.",
    "The assets are provided \"as is\", without warranty of any kind.",
    "PLACEHOLDER: these terms are not final. Grudge Studio will publish the binding license at the URL above; confirm the current terms before relying on them.",
  ],
};
