# Homebridge HTTP Webhooks Matter

Give an HTTP device a place in your smart home. This Homebridge plugin turns a lamp, relay or sensor into an Apple Home accessory. Enable Matter on the bridge to share supported accessories with Google Home from the same configuration.

“Hey Google, turn on the desk lamp” becomes an HTTP request to your relay. When someone flips the physical switch, the relay can send a webhook back so the app shows the new state. The plugin has no monthly fee and requires no Google Cloud application deployment. Google Home needs a compatible Matter hub. Use Homebridge 2.5.1 for the Matter setup described here.

## What can you build?

- **A desk lamp with voice control.** Give Homebridge the relay’s on and off URLs. Add a brightness URL for a dimmer.
- **A greenhouse monitor.** Have a sensor send temperature and humidity readings to Homebridge and see them in your home app.
- **A workshop door indicator.** Report each time the contact opens or closes and use that change in a home automation.

## Installation

1. From this checkout, run `npm pack`. Copy the resulting archive to the machine running Homebridge.
2. In the npm environment that manages Homebridge plugins, install the archive with `npm install -g ./homebridge-http-webhooks-matter-0.2.1-matter.2.tgz`.
3. Add an `HttpWebHooks` entry to the `platforms` array in your Homebridge configuration, add your accessory and restart. The setup guide includes a complete desk lamp example.

**Upgrading an existing installation?** Back up Homebridge and the plugin cache first. Keep your bridge identity, accessory IDs, names and cache directory. The fork and upstream package register the same aliases. If you have an old `HttpWebHooksMatter` companion entry, keep it for the first restart. [Migration and rollback guide](www/migration.html)

## Project website

Open `www/index.html` in a browser from this checkout. The desk lamp demo, setup walkthroughs and accessory configurations all work offline. [Project homepage](www/index.html)

<a id="accessory-behavior-on-a-matter-bridge"></a>

[First accessory](www/getting-started.html) · [Accessory guides](www/accessories.html) · [Webhook reference](www/webhooks.html) · [Pair with Google Home](www/matter.html)

## Origin and license

`homebridge-http-webhooks-matter` is an independent fork of `homebridge-http-webhooks` 0.2.0 by benzman81 and contributors, who retain copyright in their work. [Original project](https://github.com/benzman81/homebridge-http-webhooks) · [Source at the fork point](https://github.com/benzman81/homebridge-http-webhooks/tree/45b13fb1af213d960ee3d0f6259d2ff824a53787)

**Modification notice (2026-12-06).** Erfan Reed and contributors renamed the package and added automatic Matter bridging. The plugin is distributed under the GNU General Public License version 3 only, without warranty. [License](LICENSE) · [Changelog](CHANGELOG.md)
