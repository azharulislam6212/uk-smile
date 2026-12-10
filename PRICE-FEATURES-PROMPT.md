# Prompt: Price Color + Pricing Policy ("Comp value") for a Shopify theme

Copy everything below the line into Claude Code, opened in the root folder of the new theme.
It is written for Dawn-based themes (Dawn, Refresh, Sense, Craft, Studio, etc.). For other themes, Claude should find the equivalent files first.

---

You are working in a Shopify theme. Implement the two features below fully, end to end. First inspect the theme so you follow its real structure (file names, class names, how prices are rendered, how popups work). Do not change anything not needed for these features. When done, validate every JSON file you touched and run `shopify theme check` if available, then give me a short summary of what changed.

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
| `colors_price_compare` | Compare-at price | Used for the crossed-out original price. | match the current compare-at color (e.g. `#4D4D4D`) |

Requirements:
- Use translation keys (`t:settings_schema.colors.settings.header__price.content`, `t:settings_schema.colors.settings.colors_price_regular.label`, etc.) like the rest of the schema, and add the English text to `locales/en.default.schema.json`.
- Choose the defaults so the store looks exactly the same as before until the merchant changes them.
- Output CSS variables in `:root` in `layout/theme.liquid`:
  ```liquid
  --color-price-regular: {{ settings.colors_price_regular | default: '#FF0000' }};
  --color-price-sale: {{ settings.colors_price_sale | default: '#FF0000' }};
  --color-price-compare: {{ settings.colors_price_compare | default: '#4D4D4D' }};
  ```
- Apply them with selectors specific enough to beat `component-price.css` (which loads later in the page):
  ```css
  .price .price__regular .price-item--regular { color: var(--color-price-regular); }
  .price .price__sale .price-item--sale { color: var(--color-price-sale); }
  .price.price--on-sale .price__sale .price-item--regular { color: var(--color-price-compare); }
  ```
- Remove any old hardcoded price colors (e.g. `color: red` on `.price .price-item`) so the settings actually work. Keep other existing price styling (font size, weight).

## Feature 2: Pricing Policy ("Comp value" link + popup)

Design: on the product page, on its own line **directly under the price row, left-aligned with the sale price** (it starts at the same left edge as the price, not under the crossed-out price), show a small grey link `Comp value ⓘ` (text + circle "i" icon). Clicking it opens a popup with a heading "Pricing Policy", a close (×) button, and rich text content (bold "Comparable Value" line followed by a paragraph in grey).

### Theme settings

Add a new group **Pricing Policy** in `config/settings_schema.json` (with translation keys and English text in `locales/en.default.schema.json`):

| type | id | Label | Notes |
|---|---|---|---|
| checkbox | `enable_pricing_policy` | Enable Pricing Policy | default `false`. Info: Shows a "Comp value" link with a popup under the price on product pages. Only appears when the product has a compare-at price. |
| text | `pricing_policy_title` | Popup heading | **no default**. Info: Leave blank to use the translated "Pricing Policy" text for each language. `"visible_if": "{{ settings.enable_pricing_policy }}"` |
| richtext | `pricing_policy_content` | Popup content | default: `<p><strong>Comparable Value</strong></p><p>Comp value represents the price that we, or other retailers, have offered for the product or the estimated market price for comparable products elsewhere. As prices often fluctuate, we cannot guarantee that the comp value price reflects the prevailing market price at any given time.</p>` and `visible_if` as above |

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
        <div class="rte">{{ settings.pricing_policy_content }}</div>
      </div>
    </div>
  </modal-dialog>
{%- endif -%}
```
(The close button id must start with `ModalClose-` because Dawn's `ModalDialog` looks for `[id^="ModalClose-"]`.)

**`snippets/price.liquid`** — document the new optional parameter `pricing_policy_modal` in the header comment. Add the trigger right **after the closing `</div>` of `.price__sale`**, still inside `.price__container` (so it is re-rendered on variant change). Do not put it inside `.price__sale` or wrap the compare-at `<s>`: as a block-level sibling it sits on its own line, left-aligned with the price, and the Sale badge stays next to the price row:
```liquid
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
```

**`assets/component-price.css`** — append:
```css
/* Pricing Policy: "Comp value" trigger on its own line, left-aligned under the price */
.pricing-policy__opener { display: block; }
.pricing-policy__button {
  display: inline-flex; align-items: center; gap: 0.5rem;
  padding: 0; margin: 0.2rem 0 0; background: none; border: 0; cursor: pointer;
  font-family: inherit; font-size: 1.4rem; font-weight: normal; line-height: 1.4; letter-spacing: 0;
  color: rgba(var(--color-foreground), 0.65);
}
.pricing-policy__button:hover { color: rgb(var(--color-foreground)); }
.pricing-policy__icon { flex-shrink: 0; }

/* Pricing Policy popup: compact version of the product popup */
.pricing-policy-modal .product-popup-modal__content { height: auto; max-height: 80vh; max-width: 70rem; padding: 1rem 3rem 3rem; }
.pricing-policy-modal .product-popup-modal__toggle { margin: 1.5rem 0 -4rem auto; }
.pricing-policy-modal .product-popup-modal__content-info > .h2 { margin: 2.2rem 5rem 2rem 0; }
.pricing-policy-modal .rte p { color: rgba(var(--color-foreground), 0.75); }
.pricing-policy-modal .rte strong { color: rgb(var(--color-foreground)); }

/* Smooth open/close (no jump) */
.pricing-policy-modal { transition: opacity 0.3s ease, visibility 0s linear 0.3s, z-index 0s linear 0.3s; }
.pricing-policy-modal[open] { transition: opacity 0.3s ease, visibility 0s linear 0s, z-index 0s linear 0s; }
.pricing-policy-modal .product-popup-modal__content {
  transform: translateX(-50%) translateY(2rem) scale(0.97);
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.pricing-policy-modal[open] .product-popup-modal__content { transform: translateX(-50%) translateY(0) scale(1); }

/* Stop the page shifting sideways when the scrollbar is hidden */
html { scrollbar-gutter: stable; }

@media (prefers-reduced-motion: reduce) {
  .pricing-policy-modal,
  .pricing-policy-modal[open],
  .pricing-policy-modal .product-popup-modal__content { transition: none; }
}
```
If the theme's popup content isn't centered with `translateX(-50%)`, adapt the transforms to its own positioning.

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

## Final checks
- All touched JSON files parse.
- `shopify theme check` shows no new errors (missing-translation warnings for the `*.schema.json` files are acceptable).
- Feature off → no "Comp value" link or popup markup on the product page.
- Feature on + variant with compare-at price → link shows on its own line under the price, left-aligned with the sale price, icon after the text, popup opens/closes smoothly, page doesn't shift.
- Switching to a variant without a compare-at price hides the link.
- Price colors change when the three color settings are changed, and the store looks unchanged with the defaults.
- Do not commit; tell me what changed.
