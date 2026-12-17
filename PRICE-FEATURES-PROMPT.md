# Prompt: Price Color + Pricing Policy ("Comp value") + Price style & Sale badge for a Shopify theme

Copy everything below the line into Claude Code, opened in the root folder of the new theme.
It is written for Dawn-based themes (Dawn, Refresh, Sense, Craft, Studio, etc.). For other themes, Claude should find the equivalent files first.

---

You are working in a Shopify theme. Implement the four features below fully, end to end. First inspect the theme so you follow its real structure (file names, class names, how prices are rendered, how popups work). Do not change anything not needed for these features. When done, validate every JSON file you touched and run `shopify theme check` if available, then give me a short summary of what changed.

## Before you start: inspect

1. Find the price snippet (Dawn: `snippets/price.liquid`) and every place it is rendered (`grep -rn "render 'price'" sections snippets`).
2. Find the CSS for prices (`assets/component-price.css`) and any custom CSS that overrides price colors (e.g. `assets/custom.css`, `assets/base.css`). Note hardcoded price colors such as `color: red`.
3. Find where theme color CSS variables are output in `:root` (Dawn: `{% style %}` block in `layout/theme.liquid`).
4. Find the existing popup system (Dawn: `<modal-dialog>` / `<modal-opener>` in `assets/global.js`, styles `.product-popup-modal*` in `assets/section-main-product.css`, used by the "popup" block in `sections/main-product.liquid`).
5. Find how variant changes refresh the price (Dawn: `global.js` replaces the innerHTML of `#price-{{ section.id }}` with the freshly rendered section). The Comp value trigger must live inside that container so it updates per variant.
6. Check the line-ending style of each file and keep it.

## Feature 1: Price color

Add a new group of settings at the end of **Theme settings → Colors** (`config/settings_schema.json`, the colors section), with a header called **Price color** and three color pickers:

| id | Label | Info | Default |
|---|---|---|---|
| `colors_price_regular` | Regular price | Used when a product is not on sale. | match the theme's current regular price color |
| `colors_price_sale` | Sale price | Used for the discounted price when a product is on sale. | match the current sale price color |
| `colors_price_compare` | Compare-at price | Used for the crossed-out original price. | `#686868` (grey, per design; also used for the "Comp value" link) |

Requirements:
- Use translation keys (`t:settings_schema.colors.settings.header__price.content`, `t:settings_schema.colors.settings.colors_price_regular.label`, etc.) like the rest of the schema, and add the English text to `locales/en.default.schema.json`.
- Choose the defaults so the store looks exactly the same as before until the merchant changes them.
- Output CSS variables in `:root` in `layout/theme.liquid`:
  ```liquid
  --color-price-regular: {{ settings.colors_price_regular | default: '#FF0000' }};
  --color-price-sale: {{ settings.colors_price_sale | default: '#FF0000' }};
  --color-price-compare: {{ settings.colors_price_compare | default: '#686868' }};
  ```
- Apply them with selectors specific enough to beat `component-price.css` (which loads later in the page):
  ```css
  .price .price__regular .price-item--regular { color: var(--color-price-regular); }
  .price .price__sale .price-item--sale { color: var(--color-price-sale); }
  .price.price--on-sale .price__sale .price-item--regular { color: var(--color-price-compare); }
  ```
- Remove any old hardcoded price colors (e.g. `color: red` on `.price .price-item`) so the settings actually work. Keep other existing price styling (font size, weight).

## Feature 2: Pricing Policy ("Comp value" link + popup)

Design: on the product page, **directly under the crossed-out compare-at price** (the compare-at price and the link form a small two-line column to the right of the big sale price, see Feature 3), show a small link `Comp value ⓘ` (text + circle "i" icon) in the same color as the compare-at price. Clicking it opens a popup with a heading "Pricing Policy", a close (×) button, and rich text content (bold "Comparable Value" line followed by a paragraph in grey).

### Theme settings

Add a new group **Pricing Policy** in `config/settings_schema.json` (with translation keys and English text in `locales/en.default.schema.json`):

| type | id | Label | Notes |
|---|---|---|---|
| checkbox | `enable_pricing_policy` | Enable Pricing Policy | default `true` (on by default). Info: Shows a "Comp value" link with a popup under the price on product pages. Only appears when the product has a compare-at price. |
| text | `pricing_policy_title` | Popup heading | **no default**. Info: Leave blank to use the translated "Pricing Policy" text for each language. `"visible_if": "{{ settings.enable_pricing_policy }}"` |
| text | `pricing_policy_subheading` | Popup subheading | default `Comparable Value`. Info: Shown under the heading. Leave blank to hide. `visible_if` as above. Placed right after Popup heading. |
| richtext | `pricing_policy_content` | Popup content | default (no "Comparable Value" line — that is now the subheading default): `<p>Comp value represents the price that we, or other retailers, have offered for the product or the estimated market price for comparable products elsewhere. As prices often fluctuate, we cannot guarantee that the comp value price reflects the prevailing market price at any given time.</p>` and `visible_if` as above |
| select | `pricing_policy_alignment` | Content alignment | 4 options: `left` Left, `center` Center, `right` Right, `justify` Justify; default `justify`. Use `select`, **not** `text_alignment`: Shopify's `text_alignment` type only supports left / center / right. Option labels: `options__1.label` to `options__4.label` in `locales/en.default.schema.json`. Info: Aligns the popup content only. The heading and subheading stay left aligned. Aligns **only the popup content** (rich text); heading and subheading are always left. `visible_if` as above. Placed right after Popup content. |

### Rules
- Show the trigger and popup only when the feature is enabled **and** the product has a compare-at price greater than the price.
- Check this per variant: if the selected variant has no compare-at price, the trigger must not show. It must reappear when switching to a variant that has one (it does automatically if the trigger is inside the price container that gets re-rendered).
- When disabled, output nothing at all (no trigger, no popup markup).
- Only on the main product page (`sections/main-product.liquid`). Product cards, search results, etc. must not show it.
- Reuse the existing popup system (`modal-dialog` + `modal-opener`, `.product-popup-modal` classes): same overlay, close button, Esc key, click-outside to close, focus trap. Do not write new popup JavaScript.

### Implementation

**`sections/main-product.liquid`** — at the top of the file (before `<section>`):
```liquid
{%- liquid
  assign show_pricing_policy = false
  assign pricing_policy_modal_id = ''
  if settings.enable_pricing_policy
    for variant in product.variants
      if variant.compare_at_price > variant.price
        assign show_pricing_policy = true
        break
      endif
    endfor
  endif
  if show_pricing_policy
    assign pricing_policy_modal_id = 'PricingPolicyModal-' | append: section.id
    assign pricing_policy_title = settings.pricing_policy_title
    if pricing_policy_title == blank
      assign pricing_policy_title = 'products.product.price.pricing_policy' | t
    endif
  endif
-%}
```
In the `price` block, pass the modal id to the snippet:
```liquid
{%- render 'price', product: product, use_variant: true, show_badges: true, price_class: 'price--large', pricing_policy_modal: pricing_policy_modal_id -%}
```
Next to the other popups (outside the main layout), render the popup:
```liquid
{%- if show_pricing_policy -%}
  <modal-dialog id="{{ pricing_policy_modal_id }}" class="product-popup-modal pricing-policy-modal">
    <div role="dialog" aria-label="{{ pricing_policy_title | escape }}" aria-modal="true" class="product-popup-modal__content" tabindex="-1">
      <button id="ModalClose-PricingPolicy-{{ section.id }}" type="button" class="product-popup-modal__toggle" aria-label="{{ 'accessibility.close' | t }}">{% render 'icon-close' %}</button>
      <div class="product-popup-modal__content-info">
        <h2 class="h2">{{ pricing_policy_title }}</h2>
        {%- if settings.pricing_policy_subheading != blank -%}
          <p class="pricing-policy-modal__subheading">{{ settings.pricing_policy_subheading }}</p>
        {%- endif -%}
        <div class="rte pricing-policy-modal__content--{{ settings.pricing_policy_alignment | default: 'justify' }}">{{ settings.pricing_policy_content }}</div>
      </div>
    </div>
  </modal-dialog>
{%- endif -%}
```
(The close button id must start with `ModalClose-` because Dawn's `ModalDialog` looks for `[id^="ModalClose-"]`.)

**`snippets/price.liquid`** — document the new optional parameter `pricing_policy_modal` in the header comment. Inside `.price__sale`, wrap the compare-at `<s>` in a new `<div class="price__compare">` and put the trigger inside that wrapper, right after the `<s>` (it stays inside `.price__container`, so it is re-rendered on variant change). The wrapper is a vertical column (see Feature 3 CSS), so the link sits directly under the compare-at price:
```liquid
<div class="price__compare">
  <s class="price-item price-item--regular">
    {% if settings.currency_code_enabled %}
      {{ compare_at_price | money_with_currency }}
    {% else %}
      {{ compare_at_price | money }}
    {% endif %}
  </s>
  {%- if pricing_policy_modal != blank and settings.enable_pricing_policy and compare_at_price > price -%}
    <modal-opener class="pricing-policy__opener no-js-hidden" data-modal="#{{ pricing_policy_modal }}">
      <button type="button" class="pricing-policy__button" aria-haspopup="dialog">
        {{- 'products.product.price.comp_value' | t -}}
        <svg class="pricing-policy__icon" aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="7.25" stroke="currentColor" stroke-width="1.5"/>
          <path d="M8 7v4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          <circle cx="8" cy="4.75" r="0.9" fill="currentColor"/>
        </svg>
      </button>
    </modal-opener>
  {%- endif -%}
</div>
```
Product cards render the same snippet without `pricing_policy_modal`, so on cards the wrapper only holds the compare-at price.

**`assets/component-price.css`** — append:
```css
/* Pricing Policy: "Comp value" trigger (base styles; Feature 3 places it under the compare-at price and sets its color/size) */
.pricing-policy__opener { display: block; }
.pricing-policy__button {
  display: inline-flex; align-items: center; gap: 0.5rem;
  padding: 0; margin: 0.2rem 0 0; background: none; border: 0; cursor: pointer;
  font-family: inherit; font-size: 1.4rem; font-weight: normal; line-height: 1.4; letter-spacing: 0;
  color: rgba(var(--color-foreground), 0.65);
}
.pricing-policy__button:hover { color: rgb(var(--color-foreground)); }
.pricing-policy__icon { flex-shrink: 0; }

/* Pricing Policy popup (design: Pop-up.svg): 25% black overlay, white 732px card with 25px corners,
   centered on screen (both axes), navy #0E1B4D text, 16px/25px type, bold X top right */
.pricing-policy-modal { background: rgba(0, 0, 0, 0.25); }
.pricing-policy-modal .product-popup-modal__content {
  position: absolute; top: 50%; left: 50%; margin: 0;
  width: calc(100% - 3rem); max-width: 732px; height: auto; min-height: 0;
  max-height: calc(100vh - 4rem); max-height: calc(100dvh - 4rem); overflow: auto;
  padding: 56px 24px 40px; border: 0; border-radius: 25px;
  background-color: #ffffff; color: #0e1b4d; font-family: var(--font-body-family);
}
@media screen and (min-width: 750px) {
  .pricing-policy-modal .product-popup-modal__content { width: calc(100% - 6rem); min-height: 377px; padding: 67px 63px 63px; }
}
.pricing-policy-modal .product-popup-modal__toggle {
  position: absolute; top: 10px; right: 18px; margin: 0; padding: 0; width: 44px; height: 44px;
  display: flex; align-items: center; justify-content: center;
  border: 0; background: none; color: #0e1b4d; cursor: pointer;
}
.pricing-policy-modal .product-popup-modal__toggle .icon { width: 18px; height: 18px; }
.pricing-policy-modal .product-popup-modal__toggle .icon path { stroke: currentColor; stroke-width: 0.8px; } /* bolder X */
.pricing-policy-modal .product-popup-modal__toggle:hover { color: #0e1b4d; opacity: 0.7; }
.pricing-policy-modal .product-popup-modal__content-info { padding-right: 0; }
.pricing-policy-modal .product-popup-modal__content-info > .h2 {
  margin: 0 0 32px; font-family: var(--font-body-family); font-size: 16px; font-weight: 700;
  line-height: 25px; letter-spacing: 0; color: #0e1b4d;
}
.pricing-policy-modal .rte,
.pricing-policy-modal .rte p { font-size: 16px; line-height: 25px; letter-spacing: 0; color: #0e1b4d; }
.pricing-policy-modal .rte p { margin: 0 0 25px; }
.pricing-policy-modal .rte > :last-child { margin-bottom: 0; }
.pricing-policy-modal .rte strong { font-weight: 700; color: #0e1b4d; }

/* Popup subheading: under the heading, before the content (only rendered when filled in).
   Same 16px bold as the heading; 32px space below heading and below subheading */
.pricing-policy-modal .pricing-policy-modal__subheading {
  margin: 0 0 32px; font-family: var(--font-body-family); font-size: 16px; font-weight: 700;
  line-height: 25px; letter-spacing: 0; color: #0e1b4d;
}

/* Heading + subheading always stay left aligned */
.pricing-policy-modal .product-popup-modal__content-info,
.pricing-policy-modal .product-popup-modal__content-info > .h2,
.pricing-policy-modal .pricing-policy-modal__subheading { text-align: left; }

/* Popup content alignment only (Theme settings > Pricing Policy > Content alignment) */
.pricing-policy-modal .pricing-policy-modal__content--left,
.pricing-policy-modal .pricing-policy-modal__content--left * { text-align: left; }
.pricing-policy-modal .pricing-policy-modal__content--center,
.pricing-policy-modal .pricing-policy-modal__content--center * { text-align: center; }
.pricing-policy-modal .pricing-policy-modal__content--right,
.pricing-policy-modal .pricing-policy-modal__content--right * { text-align: right; }
.pricing-policy-modal .pricing-policy-modal__content--justify,
.pricing-policy-modal .pricing-policy-modal__content--justify * { text-align: justify; }

/* Smooth open/close (no jump) */
.pricing-policy-modal { transition: opacity 0.3s ease, visibility 0s linear 0.3s, z-index 0s linear 0.3s; }
.pricing-policy-modal[open] { transition: opacity 0.3s ease, visibility 0s linear 0s, z-index 0s linear 0s; }
.pricing-policy-modal .product-popup-modal__content {
  transform: translate(-50%, calc(-50% + 2rem)) scale(0.97);
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.pricing-policy-modal[open] .product-popup-modal__content { transform: translate(-50%, -50%) scale(1); }

/* Stop the page shifting sideways when the scrollbar is hidden */
html { scrollbar-gutter: stable; }

@media (prefers-reduced-motion: reduce) {
  .pricing-policy-modal,
  .pricing-policy-modal[open],
  .pricing-policy-modal .product-popup-modal__content { transition: none; }
}
```
The popup is centered with `top/left: 50%` + `translate(-50%, -50%)`; these rules must beat the theme's own `.product-popup-modal*` rules (Dawn: `section-main-product.css`), which they do by specificity.

### Translations (storefront)

Add two keys under `products.product.price` in **every** storefront locale file (`locales/*.json`, not the `*.schema.json` files), next to `unit_price`. Insert them as text so the files keep their formatting and line endings, then check each file still parses as JSON.

| Locale | `comp_value` | `pricing_policy` |
|---|---|---|
| en.default | Comp value | Pricing Policy |
| bg-BG | Сравнителна стойност | Ценова политика |
| cs | Srovnávací hodnota | Cenová politika |
| da | Sammenligningsværdi | Prispolitik |
| de | Vergleichswert | Preisrichtlinie |
| el | Συγκριτική αξία | Πολιτική τιμών |
| es | Valor comparativo | Política de precios |
| fi | Vertailuarvo | Hinnoittelukäytäntö |
| fr | Valeur comparative | Politique tarifaire |
| hr-HR | Usporedna vrijednost | Politika cijena |
| hu | Összehasonlító érték | Árazási szabályzat |
| id | Nilai pembanding | Kebijakan harga |
| it | Valore comparativo | Politica dei prezzi |
| ja | 比較価格 | 価格ポリシー |
| ko | 비교 가격 | 가격 정책 |
| lt-LT | Palyginamoji vertė | Kainodaros politika |
| nb | Sammenligningsverdi | Prispolicy |
| nl | Vergelijkingswaarde | Prijsbeleid |
| pl | Wartość porównawcza | Polityka cenowa |
| pt-BR | Valor comparativo | Política de preços |
| pt-PT | Valor comparativo | Política de preços |
| ro-RO | Valoare comparativă | Politica de prețuri |
| ru | Сравнительная стоимость | Ценовая политика |
| sk-SK | Porovnávacia hodnota | Cenová politika |
| sl-SI | Primerjalna vrednost | Cenovna politika |
| sv | Jämförelsevärde | Prispolicy |
| th | มูลค่าเปรียบเทียบ | นโยบายราคา |
| tr | Karşılaştırma değeri | Fiyatlandırma politikası |
| vi | Giá trị so sánh | Chính sách giá |
| zh-CN | 参考价值 | 定价政策 |
| zh-TW | 參考價值 | 定價政策 |

If the theme has locale files not in this list, translate the two strings for them too.

## Feature 3: Price style + Sale badge (product page and product cards)

Design:
- **Product page**: the price is bold (30px on desktop and mobile, weight 700) in the price color. When on sale, the crossed-out compare-at price (24px) sits to its right on the same line, normal weight (400), 2px line-through, in the compare-at price color, baselines aligned. The Sale badge sits to the right of the two prices, vertically centered. `Comp value ⓘ` (12px, compare-at color) goes on its own line below the prices; when the link shows, it sits right under the compare-at price, which shrinks to 18px (Feature 4).
- **Product cards**: same idea, smaller: sale price 22px bold, compare-at price 15px normal weight to its right, vertically centered. No "Comp value" on cards.
- **Sale badge**: solid red rectangle `#EB001B` with white "Sale" text, small corner radius (design: 53×31px, radius 5px, text ~16px semibold). Used on the product page and on product cards (both badge spots in `card-product.liquid`).

### Theme settings (Theme settings → Badges)
Replace the **Sale badge color scheme** select (`sale_badge_color_scheme`) with two color pickers, placed in the same spot (after Corner radius, before Sold out badge color scheme):

| type | id | Label | Default |
|---|---|---|---|
| color | `sale_badge_background` | Sale badge background | `#EB001B` |
| color | `sale_badge_text` | Sale badge text | `#FFFFFF` |

- Add English labels in `locales/en.default.schema.json` under `settings_schema.badges.settings` (`sale_badge_background.label`, `sale_badge_text.label`). Keep the old `sale_badge_color_scheme` translation key (harmless).
- Change the `badge_corner_radius` range `step` from `2` to `1` and its `default` to `5` (keep min/max), so badges get the 5px design radius. If this is the dev theme and `config/settings_data.json` has a saved `badge_corner_radius` under `current`, set it to `5` too (never push settings_data to a live store).
- Remove every use of `settings.sale_badge_color_scheme` (Dawn: `snippets/price.liquid` and two places in `snippets/card-product.liquid`): replace `color-{{ settings.sale_badge_color_scheme }}` with the class `badge--sale`. Leave the Sold out badge as it is.
- Output CSS variables next to `--badge-corner-radius` in `:root`, in `layout/theme.liquid` **and every other layout file that has `--badge-corner-radius`** (password, GemPages/PageFly layouts, etc.):
  ```liquid
  --sale-badge-background: {{ settings.sale_badge_background | default: '#EB001B' }};
  --sale-badge-text: {{ settings.sale_badge_text | default: '#FFFFFF' }};
  ```

### CSS
Add to the theme's custom stylesheet that loads after `base.css` (e.g. `assets/custom.css`; create/load one if missing). Keep existing price colors from Feature 1. If the theme already sets `.price .price-item { font-size; font-weight }` for cards, keep it (cards use 22px bold).
```css
/* Price layout: bold price, compare-at price (and "Comp value") stacked on its right */
.price.price--on-sale .price__sale { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 1rem; }
.price .price__sale .price-item { margin: 0; }
.price .price__compare { display: inline-flex; flex-direction: column; align-items: flex-start; gap: 0.2rem; line-height: 1; }
.price.price--on-sale .price__compare .price-item--regular { font-size: 15px; font-weight: 400; letter-spacing: 0; line-height: 1; margin: 0; text-decoration-thickness: 1px; }
.price .price__compare .pricing-policy__button { margin: 0; padding: 0; min-height: 0; font-size: 14px; line-height: 1; gap: 0.4rem; color: var(--color-price-compare); }
.price .price__compare .pricing-policy__button:hover { color: var(--color-price-compare); opacity: 0.75; }

/* Product page price */
.product__info-wrapper .price { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1.2rem; }
.product__info-wrapper .price .price-item--sale,
.product__info-wrapper .price .price__regular .price-item--regular { font-size: 30px; font-weight: 700; letter-spacing: 0; line-height: 1.1; }
.product__info-wrapper .price.price--on-sale .price__sale { gap: 0.4rem 1rem; }
.product__info-wrapper .price.price--on-sale .price__compare .price-item--regular { font-size: 24px; }
.product__info-wrapper .price .price__compare .pricing-policy__button { font-size: 12px; }
@media screen and (min-width: 750px) {
  .product__info-wrapper .price .price-item--sale,
  .product__info-wrapper .price .price__regular .price-item--regular { font-size: 30px; }
  .product__info-wrapper .price.price--on-sale .price__compare .price-item--regular { font-size: 24px; }
  .product__info-wrapper .price .price__compare .pricing-policy__button { font-size: 12px; }
}

/* Product page, on sale: price + compare-at side by side (same size), Sale badge on the right,
   "Comp value" on its own line below (placed under the compare-at price by the Feature 4 rules).
   The wrappers become display: contents so the prices, badges and Comp value link share one grid. */
.product__info-wrapper .price.price--on-sale {
  display: grid; grid-template-columns: auto auto; grid-auto-columns: auto;
  justify-content: start; align-items: baseline; gap: 0 10px;
}
.product__info-wrapper .price.price--on-sale .price__container,
.product__info-wrapper .price.price--on-sale .price__sale,
.product__info-wrapper .price.price--on-sale .price__compare { display: contents; }
.product__info-wrapper .price.price--on-sale .price-item--sale { grid-column: 1; grid-row: 1; line-height: 1; }
.product__info-wrapper .price.price--on-sale .price__compare .price-item--regular {
  grid-column: 2; grid-row: 1; font-weight: 400; line-height: 1; text-decoration-thickness: 2px;
}
.product__info-wrapper .price.price--on-sale .price__badge-sale,
.product__info-wrapper .price.price--on-sale .price__badge-sold-out { grid-row: 1; align-self: center; justify-self: start; margin-block: -1rem; margin-left: 2px; /* badge never makes the price row taller; 10px + 2px = 12px gap from the compare-at price */ }
.product__info-wrapper .price.price--on-sale .pricing-policy__opener { grid-row: 2; grid-column: 1; justify-self: start; margin-top: -0.4rem; width: 0; white-space: nowrap; /* must not widen the price column */ }
.product__info-wrapper .price.price--on-sale .unit-price { grid-row: 3; grid-column: 1 / -1; }
```
(The rules that put "Comp value" under the compare-at price are in Feature 4.)
```css

/* Sale badge (Theme settings > Badges: background + text color) */
.badge.badge--sale {
  background-color: var(--sale-badge-background, #EB001B);
  border-color: var(--sale-badge-background, #EB001B);
  color: var(--sale-badge-text, #FFFFFF);
  font-size: 1.6rem; font-weight: 600; letter-spacing: 0; line-height: 1;
  padding: 0.65rem 1rem;
}
.price .badge.badge--sale { vertical-align: middle; }
@media screen and (max-width: 749px) {
  .card .badge.badge--sale { font-size: 1.4rem; padding: 0.55rem 0.9rem; }
}

/* Product page: "Sold out" as a real badge (same size/shape as Sale; colors from
   Theme settings > Badges > Sold out badge color scheme), centered with the prices.
   Dawn's section-main-product.css makes it transparent plain text otherwise. */
.product__info-wrapper .price.price--sold-out .price__badge-sold-out {
  background-color: rgb(var(--color-badge-background));
  border-color: rgba(var(--color-badge-border), var(--alpha-badge-border));
  color: rgb(var(--color-foreground));
  font-size: 1.6rem; font-weight: 600; letter-spacing: 0; line-height: 1;
  padding: 0.65rem 1rem; align-self: center; white-space: nowrap;
}
```
If the theme's product info wrapper isn't `.product__info-wrapper`, use its own class. Check that no other CSS (e.g. `section-main-product.css`, `component-price.css`) beats these selectors.

After setup, tell me to check **Theme settings → Badges → Corner radius** is `5px` (a store that already saved another value keeps it until changed in the Theme Editor).

## Feature 4: "Comp value" position (product page, fixed — no setting)

The `Comp value ⓘ` link always sits **right under the compare-at price** (design `comp-value-right.svg`). There is **no** alignment option: the product page **Price** block keeps no settings. If the theme already has a "Comp value alignment" (`alignment`) setting on the Price block from an earlier version, remove it (schema setting, its `locales/en.default.schema.json` text under `sections.main-product.blocks.price.settings`, any `price-block--left/center/right` class and CSS, and on the dev theme only any saved `"alignment"` value on `price` blocks in `templates/*.json`).
- Layout when the link shows: main price **30px**; to its right the compare-at price at **18px** with `Comp value ⓘ` right under it (no gap, a two-line stack); then the badge. All vertically centered. The tax note doesn't move.
- With no "Comp value" link (feature off / not on sale): one line, main price 30px + compare-at 24px.

**`snippets/price.liquid`**: add a class to the outer `.price` div when the link is rendered (same condition as the link), right after the `price--show-badge` line:
```liquid
  {%- if pricing_policy_modal != blank and settings.enable_pricing_policy and compare_at_price > price %} price--has-comp-value{% endif -%}">
```

**`sections/main-product.liquid`**: the `price` block schema stays without settings:
```json
{
  "type": "price",
  "name": "t:sections.main-product.blocks.price.name",
  "limit": 1
}
```
In the `when 'price'` render code, add the `price-block` class to the price wrapper only (the `#price-{{ section.id }}` div; its classes survive variant changes because only its innerHTML is replaced). Do **not** add it to the tax/shipping note:
```liquid
<div class="no-js-hidden price-block" id="price-{{ section.id }}" role="status" {{ block.shopify_attributes }}>
```

CSS (custom stylesheet, after the Feature 3 rules):
```css
/* "Comp value" link shown: big price | 18px compare-at with "Comp value" right under it (no gap) | badge.
   Price, stack and badge are vertically centered. */
.product__info-wrapper .price-block .price.price--has-comp-value { align-items: center; }
.product__info-wrapper .price-block .price.price--has-comp-value .price-item--sale { grid-row: 1 / span 2; }
.product__info-wrapper .price-block .price.price--has-comp-value .price__compare .price-item--regular { font-size: 18px; text-decoration-thickness: 1px; align-self: end; }
.product__info-wrapper .price-block .price.price--has-comp-value .pricing-policy__opener { grid-column: 2; width: auto; margin-top: -2px; align-self: start; }
.product__info-wrapper .price-block .price.price--has-comp-value .price__badge-sale,
.product__info-wrapper .price-block .price.price--has-comp-value .price__badge-sold-out { grid-column: 3; grid-row: 1 / span 2; margin-block: 0; }

/* Product page: 15px space below the Price block (Dawn gives every info block margin: 10px 0),
   so the button/app content under it (e.g. a "Notify me when available" button) never overlaps the prices. */
.product__info-container > .price-block { margin-bottom: 15px; }
.product__info-container > .price-block + *:not(.product__tax) { margin-top: 15px; }
/* Dawn pulls the tax note up with -1.4rem, which also pulls everything after it over the price;
   keep it just under the price instead. */
.product__info-container > .price-block + .product__tax { margin-top: -10px; }
```
If the theme's product info container isn't `.product__info-container`, use its own class.

## Final checks
- All touched JSON files parse.
- `shopify theme check` shows no new errors (missing-translation warnings for the `*.schema.json` files are acceptable).
- Feature off → no "Comp value" link or popup markup on the product page.
- Theme settings → Pricing Policy → Popup subheading (after Popup heading): plain text shown under the heading, default "Comparable Value"; hidden when blank. Heading and subheading are both 16px bold navy with 32px space below each. The "Comparable Value" line was removed from the Popup content default so it doesn't show twice.
- Theme settings → Pricing Policy → Content alignment (after Popup content: Left / Center / Right / Justify) aligns **only the popup content**; the heading and subheading always stay left. Default Justify. "Enable Pricing Policy" is on by default.
- Feature on + variant with compare-at price → link shows on the line under the two prices, icon after the text, same color as the compare-at price, popup opens/closes smoothly, page doesn't shift.
- Product page: price big and bold; compare-at price on the same line to its right at the same size, normal weight, struck through; Sale badge to the right, red with white text, vertically centered; "Comp value" on the line below.
- Product cards: bold sale price + smaller compare-at price on its right, red Sale badge.
- Product page "Comp value" position: 30px price + 18px compare-at with "Comp value" right under the compare-at price; badge vertically centered. No link → one line, 30px price + 24px compare-at. Layout stays after switching variants. The Price block has no "Comp value alignment" setting in the Theme Editor.
- Theme settings → Badges: "Sale badge background" and "Sale badge text" change the badge on the product page and cards; no `sale_badge_color_scheme` left in Liquid files.
- Switching to a variant without a compare-at price hides the link.
- Price colors change when the three color settings are changed, and the store looks unchanged with the defaults.
- Do not commit; tell me what changed.
