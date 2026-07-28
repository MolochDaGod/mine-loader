# Console errors — what is real vs extension noise

## `inpage.js` · `Channel secret not available yet`

**Not a Mine-Loader bug.** Stack frames mention:

- `ExtendedBroadcastMessage` / `ProvidersManager`
- `EthereumAdapter` · `SolanaAdapter` · `CosmosAdapter` · `BinanceWeb3Provider` · `TonAdapter` · `TronAdapter` · `BitcoinAdapter`

That is a **browser crypto wallet extension** injecting `inpage.js` into every page. The extension races its own internal channel before the secret is ready.

### What we do in product

1. **Filter** known extension spam in `consoleNoiseFilter.ts` (boot in `main.tsx`).
2. **Probe** real fleet connections and log `[Mine-Loader] fleet connections OK` (or failures).

### What you can do as a player/dev

| Action | Effect |
|--------|--------|
| Incognito / disable extensions | Confirms noise is local |
| Disable Phantom / MetaMask / Binance / OKX / Keplr | Stops inject |
| Look for `[Mine-Loader]` logs | Real product status |

### Not the same as `/api/wallet`

`/api/wallet` on Mine-Loader rewrites to **Builder Railway** (account gold / inventory). It is **not** MetaMask / Solana.

## Real fleet connections (production)

| Path | Host | Expect |
|------|------|--------|
| `/api/healthz` | Realms Railway | `200 {"status":"ok"}` |
| `/api/ssot` | Realms | Codex contract JSON |
| `/api/blocks` | Realms | Codex catalog |
| `/api/me` | Realms | `401` if logged out, `200` if session |
| `/api/characters` | Builder Railway | Auth required |
| `/api/wallet` | Builder Railway | Grudge gold, not crypto |
| `/api/auth/*` | id.grudge-studio.com | Grudge ID |

If `[Mine-Loader] fleet connection failures` appears, that is the signal to fix rewrites / Railway / CORS — **not** `inpage.js`.
