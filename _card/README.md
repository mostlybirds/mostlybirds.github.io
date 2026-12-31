# Wallet card

The source for the card at [mostlybirds.dev/card](https://mostlybirds.dev/card/). GitHub Pages doesn't publish folders that start with `_`.

## First-time setup

1. Run `node _card/build.mjs csr`. It writes a private key and a certificate request to `~/.mostlybirds-pass`.
2. In the [Apple Developer portal](https://developer.apple.com/account/resources/identifiers/list/passTypeId), create a Pass Type ID, such as `pass.dev.mostlybirds.card`.
3. Create a certificate for that ID, upload `pass.csr` and save the download as `~/.mostlybirds-pass/pass.cer`.
4. Download the [WWDR G4 certificate](https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer) into the same folder.

5. Get the "Add to Apple Wallet" badge from [Apple's Wallet guidelines](https://developer.apple.com/wallet/add-to-apple-wallet-guidelines/), accepting Apple's terms, and save the SVG as `card/add-to-apple-wallet.svg`. The page doesn't offer the pass without it.

The key never goes in this repo. Back it up somewhere private.

## Build

```
node _card/build.mjs
```

This signs `card/mostlybirds.pkpass`. Commit that file to publish it.

Edit the text in `pass.json`. iOS 27 shows the `posterGeneric` style and `artwork.png`. Older versions show the store card.

After changing the artwork, run `node _card/render.mjs` to redraw the images. That includes `card/business-card.png`, the picture that the page shares. `node _card/render.mjs picture` redraws only that one. The certificate expires, so renew it before signing a new version.
