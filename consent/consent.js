/* ==========================================================================
   OMD cookie banner — the UI half of Google Consent Mode v2.

   The defaults ("denied" for ad_storage, ad_user_data, ad_personalization and
   analytics_storage) are NOT set here. They are set by a small inline snippet
   that sits immediately above the Google Tag Manager snippet in every page's
   <head>, because they have to run before GTM loads. That snippet also
   re-applies a stored decision, so a returning visitor who accepted is granted
   before any tag fires. This file only draws the banner and, when the visitor
   chooses, sends the consent UPDATE.

   Signals are grouped into two switchable categories:
     analytics -> analytics_storage, functionality_storage
     marketing -> ad_storage, ad_user_data, ad_personalization,
                  personalization_storage
   security_storage is always granted (strictly necessary).

   Every choice also pushes a `cookie_consent_update` dataLayer event with
   `consent_analytics` and `consent_marketing`, so non-Google tags in GTM
   (Meta pixel, LinkedIn Insight, AdRoll) can be gated on it.
   ========================================================================== */
(function () {
  'use strict';

  var COOKIE = 'omd_consent';
  var VERSION = 1;
  var MAX_AGE = 60 * 60 * 24 * 182;     // ~6 months, then we ask again
  var PRIVACY = 'https://onlinemarketingfordoctors.com/privacy-policy/';

  var dl = (window.dataLayer = window.dataLayer || []);
  function gtag() { dl.push(arguments); }

  /* ---------------- stored decision ---------------- */
  function read() {
    var m = document.cookie.match(/(?:^|;\s*)omd_consent=([^;]*)/);
    if (!m) return null;
    try {
      var s = JSON.parse(decodeURIComponent(m[1]));
      return s && s.v === VERSION ? s : null;
    } catch (e) { return null; }
  }
  function write(state) {
    var value = encodeURIComponent(JSON.stringify(state));
    document.cookie = COOKIE + '=' + value + ';path=/;max-age=' + MAX_AGE +
      ';SameSite=Lax' + (location.protocol === 'https:' ? ';Secure' : '');
  }

  /* ---------------- apply a decision ---------------- */
  function apply(state, source) {
    var ads = state.marketing ? 'granted' : 'denied';
    var ana = state.analytics ? 'granted' : 'denied';

    gtag('consent', 'update', {
      ad_storage: ads,
      ad_user_data: ads,
      ad_personalization: ads,
      personalization_storage: ads,
      analytics_storage: ana,
      functionality_storage: ana,
      security_storage: 'granted'
    });
    // redaction stays on until advertising storage is actually allowed
    gtag('set', 'ads_data_redaction', !state.marketing);

    dl.push({
      event: 'cookie_consent_update',
      consent_source: source,
      consent_analytics: ana,
      consent_marketing: ads
    });

    window.omdConsentState = state;
    document.dispatchEvent(new CustomEvent('omd:consent', { detail: state }));
  }

  function decide(analytics, marketing, source) {
    var state = {
      v: VERSION,
      analytics: !!analytics,
      marketing: !!marketing,
      ts: new Date().toISOString()
    };
    write(state);
    apply(state, source);
    close();
  }

  /* ---------------- banner ---------------- */
  var root = null, lastFocused = null;

  var CARD =
    '<div class="omd-cc-card" role="dialog" aria-modal="false" aria-labelledby="omdCcTitle" aria-describedby="omdCcText">' +
      '<div class="omd-cc-row">' +
        '<div>' +
          '<h2 class="omd-cc-title" id="omdCcTitle">Cookies on this site</h2>' +
          '<p class="omd-cc-text" id="omdCcText">We use cookies to see how the site is used and to measure our advertising. ' +
            'Nothing but the strictly necessary cookies is set until you choose. ' +
            'Read our <a href="' + PRIVACY + '" target="_blank" rel="noopener">privacy policy</a>.</p>' +
        '</div>' +
        '<div class="omd-cc-actions">' +
          '<button type="button" class="omd-cc-btn omd-cc-manage" data-cc="manage" aria-expanded="false" aria-controls="omdCcPrefs">Manage preferences</button>' +
          '<button type="button" class="omd-cc-btn omd-cc-reject" data-cc="reject">Reject all</button>' +
          '<button type="button" class="omd-cc-btn omd-cc-accept" data-cc="accept">Accept all</button>' +
        '</div>' +
      '</div>' +
      '<div class="omd-cc-prefs" id="omdCcPrefs" hidden>' +
        '<div class="omd-cc-grid">' +
          item('necessary', 'Strictly necessary', 'Needed for the site to work, and to remember this choice. These cannot be switched off.', true, true) +
          item('analytics', 'Analytics', 'Google Analytics, so we can see which pages are read and where visitors drop off.', false, false) +
          item('marketing', 'Marketing', 'Google Ads, Meta, LinkedIn and AdRoll, so we can measure our advertising and show relevant ads.', false, false) +
        '</div>' +
        '<div class="omd-cc-prefs-actions">' +
          '<button type="button" class="omd-cc-btn omd-cc-reject" data-cc="save">Save preferences</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  function item(id, name, desc, checked, locked) {
    return '<div class="omd-cc-item">' +
      '<label class="omd-cc-switch">' +
        '<input type="checkbox" id="omdCc-' + id + '"' + (checked ? ' checked' : '') +
          (locked ? ' disabled' : '') + ' aria-label="' + name + '">' +
        '<span class="omd-cc-track"></span>' +
      '</label>' +
      '<div><h4>' + name + '</h4><p>' + desc + '</p></div>' +
    '</div>';
  }

  function build() {
    if (root) return root;
    root = document.createElement('div');
    root.className = 'omd-cc';
    root.setAttribute('aria-live', 'polite');
    root.hidden = true;
    root.innerHTML = CARD;
    document.body.appendChild(root);

    root.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cc]');
      if (!btn) return;
      var what = btn.dataset.cc;
      if (what === 'accept') decide(true, true, 'banner_accept_all');
      else if (what === 'reject') decide(false, false, 'banner_reject_all');
      else if (what === 'save') {
        decide(root.querySelector('#omdCc-analytics').checked,
               root.querySelector('#omdCc-marketing').checked,
               'banner_save_preferences');
      } else if (what === 'manage') {
        var prefs = root.querySelector('#omdCcPrefs');
        var open = prefs.hidden;
        prefs.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        if (open) root.querySelector('#omdCc-analytics').focus();
      }
    });
    return root;
  }

  function open(state) {
    build();
    lastFocused = document.activeElement;
    var prefs = root.querySelector('#omdCcPrefs');
    if (state) {                       // reopened: show what is set now
      root.querySelector('#omdCc-analytics').checked = !!state.analytics;
      root.querySelector('#omdCc-marketing').checked = !!state.marketing;
      prefs.hidden = false;
      root.querySelector('[data-cc="manage"]').setAttribute('aria-expanded', 'true');
    }
    root.hidden = false;
    // let the banner paint before focus moves, so the slide-in is not skipped
    requestAnimationFrame(function () {
      var first = root.querySelector(state ? '#omdCc-analytics' : '[data-cc="accept"]');
      if (first) first.focus({ preventScroll: true });
    });
  }

  function close() {
    if (!root) return;
    root.hidden = true;
    if (lastFocused && lastFocused.isConnected) lastFocused.focus({ preventScroll: true });
    lastFocused = null;
  }

  /* ---------------- reopening ---------------- */
  function reopen(e) {
    if (e) e.preventDefault();
    open(read() || { analytics: false, marketing: false });
  }
  window.omdCookieSettings = reopen;

  function addFooterLink() {
    if (document.querySelector('[data-cookie-settings]')) return;
    // the landing pages carry a .legal row; the hub index has a plainer footer
    var legal = document.querySelector('.footer-bottom .legal') ||
                document.querySelector('.footer-bottom') ||
                document.querySelector('footer .wrap') ||
                document.querySelector('footer');
    if (!legal) return;
    var link = document.createElement('a');
    link.href = '#';
    link.className = 'omd-cc-reopen';
    link.setAttribute('data-cookie-settings', '');
    link.textContent = 'Cookie settings';
    legal.appendChild(link);
  }

  /* ---------------- go ---------------- */
  function start() {
    addFooterLink();
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-cookie-settings]');
      if (t) reopen(e);
    });
    // Shown to every visitor who has not chosen yet, wherever they are.
    if (!read()) open(null);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
