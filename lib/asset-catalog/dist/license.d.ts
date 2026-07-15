export declare const ASSET_CATALOG_VERSION = "1.0.0";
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
export declare const GRUDGE_ASSET_LICENSE: AssetLicense;
//# sourceMappingURL=license.d.ts.map