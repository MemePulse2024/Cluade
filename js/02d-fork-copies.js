// PulseChain began as a copy of Ethereum, so the big Ethereum coins exist here too, at the same address, under the same name
// and with nothing behind them. On 27 Dec 2026 the copy called "WETH" was worth $0.000005 (Ether: $1,593) and "WBTC" $132
// (Bitcoin: $49,900). They are never shown under the original's name, and never as a $1 coin (owner rule: pDAI is not a
// stablecoin). Each address below was checked on both chains that day. HEX and HDRN are left out: they are coins in their
// own right on PulseChain. Shared by the app, the Telegram bot and the whale report (tools/build.py copies it).
const FORK_COPIES = {
  '0x6b175474e89094c44da98b954eedeac495271d0f': 'pDAI', '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 'pUSDC', '0xdac17f958d2ee523a2206206994597c13d831ec7': 'pUSDT',
  '0x853d955acef822db058eb8505911ed77f175b99e': 'pFRAX', '0x0000000000085d4780b73119b644ae5ecd22b376': 'pTUSD', '0x4fabb145d64652a948d72533023f6e7a623c7c53': 'pBUSD',
  '0x5f98805a4e8be255a32880fdec7f6728c6568ba0': 'pLUSD', '0x056fd409e1d7a124bd7017459dfea2f387b6d5cd': 'pGUSD', '0x8e870d67f660d95d5be530380d0ec0bd388289e1': 'pUSDP',
  '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599': 'pWBTC', '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': 'pWETH', '0xae7ab96520de3a18e5e111b5eaab095312d7fe84': 'pstETH',
  '0x514910771af9ca656af840dff83e8264ecf986ca': 'pLINK', '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984': 'pUNI', '0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9': 'pAAVE',
  '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2': 'pMKR', '0x7d1afa7b718fb893db30a3abc0cfc608aacfebb0': 'pMATIC', '0x5a98fcbea516cf06857215779fd812ca3bef1b32': 'pLDO',
  '0xd533a949740bb3306d119cc777fa900ba034cd52': 'pCRV', '0x6b3595068778dd592e39a122f4f5a5cf09c90fe2': 'pSUSHI', '0xc00e94cb662c3520282e6f5717214004a7f26888': 'pCOMP',
  '0x0bc529c00c6401aef6d220be8c6ea1667f6ad93e': 'pYFI', '0x4d224452801aced8b2f0aebe155379bb5d594381': 'pAPE', '0xa0b73e1ff0b80914ab6fe0444e65848c4c34450b': 'pCRO',
  '0x0d8775f648430679a709e98d2b0cb6250d2887ef': 'pBAT', '0x0f5d2fb29fb7d3cfee444a200298f468908cc942': 'pMANA', '0xc944e90c64b2c07662a292be6244bdf05cda44a7': 'pGRT',
  '0x4a220e6096b25eadb88358cb44068a3248254675': 'pQNT', '0x4e15361fd6b4bb609fa63c81a2be19d873717870': 'pFTM', '0x68749665ff8d2d112fa859aa293f07a622782f38': 'pXAUt',
  '0x45804880de22913dafe09f4980848ece6ecbaf78': 'pPAXG', '0x95ad61b0a150d79219dcf64e1e6cc01f0b64c4ce': 'pSHIB', '0x6982508145454ce325ddbe47a25d4ec3d2311933': 'pPEPE',
};
const forkLabel = (addr, sym) => { const a = String(addr || '').toLowerCase(); return FORK_COPIES[a] || (a === '0x57fde0a71132198bbec939b98976993d8d89d225' ? 'eHEX' : sym); };   // eHEX (HEX from Ethereum) calls itself "HEX" on the chain too, at a third of the price
// What such a coin isn't worth: '$1' for a copied stablecoin, 'the same' for the rest. (pure)
const forkWorth = (addr) => (/USD|DAI|FRAX/.test(forkLabel(addr, '')) ? '$1' : 'the same');
const forkName = (addr, name) => (FORK_COPIES[String(addr || '').toLowerCase()] ? `${forkLabel(addr)}: PulseChain's copy, not worth ${forkWorth(addr)}` : name);
if (typeof module !== 'undefined') module.exports = { FORK_COPIES, forkLabel, forkWorth, forkName };
