# Prompt: Move Price Color + Pricing Policy + Price style & Sale badge to the LIVE theme (safely)

Use this when the features are already built and tested in a development theme / this repo, and you now want the same changes on the store's **live (published) theme**.

Keep `PRICE-FEATURES-PROMPT.md` next to this file. It has the full implementation details and code.

Copy everything below the line into Claude Code, opened in an **empty new folder** (not inside the development theme folder).

---

I want to move four finished features (Price color + Pricing Policy "Comp value" popup + new Price style & red Sale badge with color settings + "Comp value" fixed under the compare-at price) to my store's **live theme** without breaking anything. The full spec and code are in `PRICE-FEATURES-PROMPT.md` (I'll give you its path). Follow these steps exactly and ask me before any step that changes the store.

## Safety rules (must follow)
- **Never push to the live theme directly.** Work on a copy, I preview it, then I publish.
- **Never push the whole theme folder**, and never push `config/settings_data.json` or `templates/*.json`. Those hold the merchant's current settings and page content, and apps (GemPages, Judge.me, pre-order apps, etc.) change them on the live store. Overwriting them loses data.
- **Do not overwrite files with the development versions.** The live theme's files may be different (edited in the admin or by apps). Apply only the needed edits on top of the live files.
- Push only the specific files you changed, using `--only`.
- Do not commit or publish anything without asking me.

## Step 1: Back up and get the live theme
1. Run `shopify theme list` (log in with `shopify auth login` / `--store <store>.myshopify.com` if needed) and show me the live theme name and ID.
2. Tell me to make a backup: **Online Store → Themes → live theme → ⋯ → Duplicate**. Wait for me to confirm. This duplicate is also the safe copy we will work on.
3. After I confirm, run `shopify theme list` again, find the new duplicate (unpublished) and confirm its ID with me.
4. Pull it into this folder: `shopify theme pull --theme <DUPLICATE_ID>`.
5. Run `git init`, then commit everything as "Live theme before price features", so every change can be reviewed with `git diff`.

## Step 2: Check what already exists
- Search the pulled theme for `colors_price_regular`, `enable_pricing_policy`, `comp_value`, `pricing-policy`, `sale_badge_background`, `badge--sale`, `price__compare`. If anything is already there, tell me and only add what is missing. Never add duplicate settings: Shopify rejects `settings_schema.json` with duplicate ids.
- Inspect the theme's structure as described in the "Before you start" section of `PRICE-FEATURES-PROMPT.md`.

## Step 3: Apply the features
Implement all four features exactly as described in `PRICE-FEATURES-PROMPT.md`, editing the live files in place. Expected files:

| File | Change |
|---|---|
| `config/settings_schema.json` | "Price color" header + 3 color settings in Colors; new "Pricing Policy" group (enable: on by default, heading, subheading, content, content alignment: `select` with left / center / right / justify, default justify); Badges: replace `sale_badge_color_scheme` with `sale_badge_background` + `sale_badge_text` colors, corner radius step 1 |
| `locales/en.default.schema.json` | English labels for the new settings |
| `layout/theme.liquid` (+ every other layout with `--badge-corner-radius`) | 3 price color variables (theme.liquid) + 2 sale badge variables (all layouts) in `:root` |
| `assets/custom.css` (or wherever price colors are hardcoded) | remove hardcoded price colors, add the 3 color rules, price layout/size + Sale badge styles (Feature 3) |
| `assets/component-price.css` | Comp value link, popup (centered 732px card, 25% black overlay, navy text — design Pop-up.svg), and smooth animation styles |
| `snippets/price.liquid` | `pricing_policy_modal` parameter; `price--has-comp-value` class on `.price` when the link shows; `.price__compare` wrapper around the compare-at price with the "Comp value" trigger under it; Sale badge uses `badge--sale` |
| `snippets/card-product.liquid` | both Sale badges use `badge--sale` instead of `color-{{ settings.sale_badge_color_scheme }}` |
| `sections/main-product.liquid` | show/hide logic at top, pass modal id to price snippet, popup markup; `price-block` class on the price wrapper, Price block has **no** settings (Feature 4; remove any old "Comp value alignment" setting) |
| `locales/*.json` (storefront, all languages) | `comp_value` and `pricing_policy` under `products.product.price` |

Important for the live store:
- The price style and red Sale badge are an intentional design change, so those will look different. Everything else must stay the same.
- Choose the price color defaults so the live store's price colors stay **exactly the same** as now. Look at the live CSS to find the current regular, sale, and compare-at colors.
- Keep each file's existing formatting and line endings.
- Validate all touched JSON files, run `shopify theme check`, and report new errors only.
- Show me `git diff --stat` and a short summary.

## Step 4: Push to the duplicate only
After I approve, push only the changed files to the **duplicate** theme (not live):
```
shopify theme push --theme <DUPLICATE_ID> --only config/settings_schema.json --only locales/en.default.schema.json --only layout/theme.liquid --only assets/custom.css --only assets/component-price.css --only snippets/price.liquid --only snippets/card-product.liquid --only sections/main-product.liquid --only "layout/*.liquid" --only "locales/*.json"
```
(Adjust the list to the files actually changed. Make sure `config/settings_data.json` and `templates/` are NOT included.)

Then give me the preview link (`shopify theme list` or the share URL from the push output).

## Step 5: I test the preview
Give me this checklist:
1. In the duplicate's Theme Editor → Theme settings → **Colors** → "Price color": change each color and check the product page / collection prices.
2. Theme settings → **Pricing Policy**: "Enable Pricing Policy" is on by default (turn it on if an older saved value has it off), check the heading, subheading, content and "Content alignment" (Left / Center / Right / Justify, default Justify) fields appear, save. The subheading shows "Comparable Value" by default under the heading (heading and subheading both 16px bold, 32px space below each), and the content no longer repeats it; clear the subheading: it disappears. Click each alignment and open the popup: only the content follows it, the heading and subheading stay left.
3. Product with a compare-at price: "Comp value ⓘ" shows on its own line under the two prices; popup opens and closes smoothly; Esc and clicking outside close it; the page doesn't shift.
4. Variant without a compare-at price: the link disappears. Switch back: it reappears.
4b. Product page: big bold price and the crossed-out compare-at price side by side at the same size (compare-at in normal weight, compare-at color); red Sale badge with white text to their right; "Comp value ⓘ" on the line below.
4c. Theme settings → **Badges**: "Sale badge background" and "Sale badge text" pickers replace "Sale badge color scheme"; change them and check product page + collection cards. Set Corner radius to 5px to match the design.
4e. Product page with "Comp value" showing: main price 30px, compare-at 18px with "Comp value" right under it, badge vertically centered. Switch variants; the layout must stay. The **Price** block in the Theme Editor has no "Comp value alignment" option.
4d. Collection / home product cards: bold sale price, smaller compare-at price on its right, red Sale badge.
4f. Sold-out product (or variant) on the product page: "Sold out" shows as a solid badge (Sold out badge color scheme) next to the prices, vertically centered, same size as the Sale badge.
4g. Click "Comp value": a dark see-through overlay (25% black) covers the page and the popup opens in the **middle of the screen** (desktop and mobile): white card, rounded corners, navy "Pricing Policy" title, content below, bold X top right. X, Esc and clicking the overlay close it.
4h. Sold-out product with a "Notify me when available" button (or any app block under the price): there is about 15px of space between the prices / "Comp value" and the next element; nothing overlaps the price. The tax note (if shown) sits just under the price.
5. Product with no compare-at price: no link.
6. Turn the setting off: no link anywhere.
7. Change the store language / market: "Comp value" and "Pricing Policy" are translated.
8. Check mobile.

## Step 6: Go live
When I confirm everything works, explain the two options and let me choose:
- **A (recommended): Publish the duplicate.** Online Store → Themes → duplicate → **Publish**. Before that, compare the live theme's last-modified time with when we duplicated it. If the live theme was edited after the duplicate was made (settings, apps, content), re-sync those changes first or use option B.
- **B: Push the same files to the live theme.** Only if I explicitly say so: run the same `shopify theme push --only ...` command with `--theme <LIVE_ID>`, which applies only these files and keeps live settings and templates. Then re-check the live product page.

After going live, remind me to:
- Set Theme settings → Badges → **Corner radius to 5px** (the live store keeps its saved value, e.g. 30px, because settings_data is not pushed) and check the Sale badge colors.
- Set Theme settings → Colors → Price color → **Compare-at price** to `#686868` (grey, per design; it also colors the "Comp value" link). The new default only applies if the live store has never saved this color.
- "Comp value" is always under the compare-at price (no alignment option). If a live product template still has an old saved `"alignment"` value on its Price block, it is ignored; it disappears the next time that template is saved in the Theme Editor.
- **Enable Pricing Policy** is on by default, so the "Comp value" link goes live as soon as the theme is published. Defaults only apply when nothing is saved yet: if the live theme already has a saved value (Enable off, or Content alignment Left), change it in the Theme Editor. Set the price colors in the live Theme Editor if they were set only on the duplicate (settings live in `settings_data.json`, which we did not push). With option A they come along automatically.
- If the live store has already saved its own Popup content that starts with a bold "Comparable Value" line, delete that line in the Theme Editor (the subheading now shows it), or "Comparable Value" appears twice.
- Translate the popup's rich text content with Shopify **Translate & Adapt** if needed (locale files only cover "Comp value" and the heading).
- Keep the backup theme for a few days before deleting it.
