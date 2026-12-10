/*
 * Limited Edition - minimal progressive enhancement.
 * 0. Swatch overlay videos play only while the overlay state is visible.
 * 1. Re-sync the variant picker when the default variant was a Limited Edition
 *    one (standard page falls back to a regular colour).
 * 2. Swatch circles: clicking one shows its target - the Limited Edition banner
 *    ('both' mode) or the "Colour: <name> ->" legend link ('swatch' mode) - and
 *    hides any other; clicking it again (or choosing a regular colour) hides it.
 *    The open swatch gets a thicker ring.
 * 3. Opening a circle also selects its Limited Edition variant (gallery image,
 *    variant id in the form + URL, price, button); closing it, or choosing a
 *    regular colour, goes back to the regular variant.
 */


(function () {
  'use strict';

  // 1. Picker re-sync (price, form input, media, URL) via the theme's own handlers.
  ['variant-radios', 'variant-selects'].forEach(function (tag) {
    if (!window.customElements) return;
    customElements.whenDefined(tag).then(function () {
      document.querySelectorAll(tag + '[data-le-resync]').forEach(function (picker) {
        picker.removeAttribute('data-le-resync');
        picker.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
  });

  // 2. Swatch -> banner.
  function playVideos(root, play) {
    root.querySelectorAll('video').forEach(function (video) {
      if (play) {
        var promise = video.play();
        if (promise && promise.catch) promise.catch(function () {});
      } else {
        video.pause();
      }
    });
  }

  // Overlay state visibility per trigger: always | hover | active
  function syncOverlay(swatch, hovering) {
    var trigger = swatch.getAttribute('data-le-overlay');
    if (!trigger) return;
    var active = swatch.classList.contains('is-active');
    var visible = trigger === 'always' || active || (trigger === 'hover' && hovering);
    playVideos(swatch, visible);
  }

  function initOverlays() {
    document.querySelectorAll('[data-le-overlay]').forEach(function (swatch) {
      if (swatch.dataset.leReady) return;
      swatch.dataset.leReady = 'true';
      swatch.addEventListener('mouseenter', function () { syncOverlay(swatch, true); });
      swatch.addEventListener('mouseleave', function () { syncOverlay(swatch, false); });
      syncOverlay(swatch, false);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOverlays);
  } else {
    initOverlays();
  }
  document.addEventListener('shopify:section:load', initOverlays);

  function setActive(swatch, active) {
    var banner = document.getElementById(swatch.getAttribute('data-le-swatch'));
    swatch.classList.toggle('is-active', active);
    swatch.setAttribute('aria-expanded', active ? 'true' : 'false');
    // Hide the checked regular colour's ring while this circle is open
    var fieldset = swatch.closest('fieldset');
    if (fieldset) fieldset.classList.toggle('le-has-active', active);
    syncOverlay(swatch, swatch.matches(':hover'));
    if (!banner) return;
    banner.hidden = !active;
  }

  function closeAll(scope, except) {
    scope.querySelectorAll('[data-le-swatch].is-active').forEach(function (swatch) {
      if (swatch !== except) setActive(swatch, false);
    });
  }

  // 3. Opening a circle selects its Limited Edition variant through the theme's own
  //    picker methods: gallery image, variant id (form + URL), price, button.
  function selectVariant(picker, variant) {
    if (!picker || !variant || typeof picker.updateMedia !== 'function') return;
    picker.currentVariant = variant;
    picker.toggleAddButton(true, '', false);
    picker.updatePickupAvailability();
    picker.removeErrorMessage();
    picker.updateMedia();
    picker.updateURL();
    picker.updateVariantInput();
    picker.renderProductInfo();
    picker.updateShareUrl();
  }

  function selectLeVariant(swatch) {
    var picker = swatch.closest('variant-radios, variant-selects');
    var id = Number(swatch.getAttribute('data-le-variant-id'));
    if (!picker || !id || typeof picker.getVariantData !== 'function') return;
    var variant = picker.getVariantData().find(function (v) { return v.id === id; });
    selectVariant(picker, variant);
  }

  // Back to the regular colour that is checked in the picker.
  function restoreRegular(swatch) {
    var picker = swatch.closest('variant-radios, variant-selects');
    if (picker && swatch.hasAttribute('data-le-variant-id')) picker.onVariantChange();
  }

  document.addEventListener('click', function (event) {
    var swatch = event.target.closest('[data-le-swatch]');
    if (!swatch) return;
    event.preventDefault();
    var scope = swatch.closest('variant-radios, variant-selects') || document;
    var open = !swatch.classList.contains('is-active');
    closeAll(scope, swatch);
    setActive(swatch, open);
    if (open) {
      selectLeVariant(swatch);
    } else {
      restoreRegular(swatch);
    }
  });

  // Choosing a regular colour hides the Limited Edition banner.
  document.addEventListener('change', function (event) {
    if (!event.target.matches || !event.target.matches('input[type="radio"], select')) return;
    var scope = event.target.closest('variant-radios, variant-selects');
    if (scope) closeAll(scope);
  });
})();
