# Cookie banner and Google Consent Mode v2

Two halves. This repo holds the first; the GTM container holds the second, and
**the second is not done yet** — the steps are below.

## What is in the repo

| Piece | Where | What it does |
|---|---|---|
| Consent defaults | inline `<script>` in each page's `<head>`, immediately **above** the GTM snippet | sets every signal to `denied` before any tag can load, and re-applies a stored decision |
| Banner UI | `/consent/consent.js`, `/consent/consent.css` | draws the banner, sends the consent **update** |

The defaults are inline, not a file, on purpose: they have to run before GTM,
and an external script in front of GTM would add a blocking request that could
fail and leave the page with no defaults at all.

### Signals

Defaults, on every page, for every visitor:

```
ad_storage              denied
ad_user_data            denied
ad_personalization      denied
analytics_storage       denied
functionality_storage   denied
personalization_storage denied
security_storage        granted      (strictly necessary)
wait_for_update         500          (ms Google tags wait for the update)
ads_data_redaction      true         (until advertising storage is granted)
url_passthrough         true
```

The banner's two switches map onto them:

- **Analytics** → `analytics_storage`, `functionality_storage`
- **Marketing** → `ad_storage`, `ad_user_data`, `ad_personalization`, `personalization_storage`

### What the banner pushes

Every choice sends `gtag('consent', 'update', …)` **and** a dataLayer event:

```js
{
  event: 'cookie_consent_update',
  consent_source: 'banner_accept_all' | 'banner_reject_all'
                | 'banner_save_preferences' | 'stored',
  consent_analytics: 'granted' | 'denied',
  consent_marketing: 'granted' | 'denied'
}
```

The decision is kept in a first-party `omd_consent` cookie for ~6 months, then
the banner asks again. The banner shows to **all visitors**, with no
geo-targeting — nobody is tracked before they choose, wherever they are.

Visitors can change their mind from the **Cookie settings** link the script
adds to the footer. Any element with `data-cookie-settings` reopens it, and
`window.omdCookieSettings()` does the same from code.

## What still has to be done in GTM

GTM is the only place that can gate the **non-Google** pixels, because they are
fired from the container, not from this repo. Nothing in this repo can block
them on its own.

In **GTM → Tags**, open each tag below, expand **Advanced Settings → Consent
Settings**, choose **Require additional consent for tag to fire**, and add:

| Tag | Required consent |
|---|---|
| Meta / Facebook Pixel | `ad_storage`, `ad_user_data` |
| LinkedIn Insight Tag | `ad_storage` |
| AdRoll (pixel and any conversion tags) | `ad_storage` |

GTM then holds each tag and fires it by itself the moment consent is granted,
so their triggers do not need changing. Google's own tags (GA4, Google Ads,
Floodlight) read the signals natively — leave them on **No additional consent
required**.

Then **Admin → Container Settings → tick "Enable consent overview"** if it is
not already on, and publish.

## Checks

**GTM Preview / Tag Assistant**, on a page with the cookie cleared:

1. **Consent** tab, before any click → **On-page Default** shows `ad_storage`,
   `ad_user_data`, `ad_personalization` and `analytics_storage` all *denied*.
2. **Tags** tab → the Meta, LinkedIn and AdRoll tags sit under **Tags Not
   Fired**, blocked by consent.
3. Click **Accept all** → a **Consent Update** event appears, the four signals
   flip to *granted*, and those tags move to **Tags Fired**.
4. Reload with the cookie in place → the update appears *before* `Container
   Loaded`, so nothing fires denied first.
5. Click **Reject all** instead → the signals stay *denied* and the three tags
   never fire.

**GTM → Admin → Container Settings → Consent Overview**: every tag is listed
with a consent setting and there is no warning triangle. A triangle means a tag
still has no consent setting — give it one from the table above.

## Known gap

The LeadConnector chat widget and the HighLevel form embeds are loaded straight
from the page markup, not from GTM, so the banner does not gate them. If those
need gating too, they have to move behind the same consent check — worth
deciding before this is treated as fully compliant.
